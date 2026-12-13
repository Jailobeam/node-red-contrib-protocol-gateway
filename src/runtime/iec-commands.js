'use strict';
const Formula = require('../../public/formula'),
  { types } = require('../../public/iec-write'),
  { encode } = require('../modbus-encode'),
  { decode, sizeOf } = require('../../decode');
module.exports = class Commands {
  constructor(engine, generation) {
    this.engine = engine;
    this.generation = generation;
    this.routes = new Map(
      engine.config.points
        .filter((p) => p.write?.enabled)
        .map((p) => [[p.write.connection, p.write.ca, p.write.ioa].join(':'), p]),
    );
    this.selections = new Map();
    this.pending = new Set();
  }
  valid() {
    return this.generation === this.engine.generation;
  }
  disconnect(connectionId, clientId) {
    for (const [key, selection] of this.selections)
      if (selection.connectionId === connectionId && selection.clientId === clientId)
        this.selections.delete(key);
  }
  async handle(event) {
    if (!this.valid()) return;
    const { engine } = this,
      { command: c } = event;
    const reply = (cot, negative = false) => {
      if (this.valid()) engine.iec.reply(event.connectionId, event.requestId, { cot, negative });
    };
    const p = this.routes.get([event.connectionId, c.asduAddress, c.ioa].join(':'));
    let accepted = false,
      busy = false;
    const context = p
      ? engine.pointContext(p)
      : { connectionId: event.connectionId, asdu: c.asduAddress, ioa: c.ioa };
    try {
      if (!p || !p.enabled || !engine.config.devices.find((d) => d.id === p.device)?.enabled)
        throw Error('Befehlsziel ist unbekannt oder deaktiviert.');
      const w = p.write,
        kind = types[w.type];
      if (
        c.typeId !== kind.id ||
        c.elements !== 1 ||
        c.test ||
        c.negative ||
        ![6, 8].includes(c.cot)
      )
        throw Error('Befehlstyp, Übertragungsursache oder ASDU-Flags sind nicht zulässig.');
      if (c.ql !== 0) throw Error('Nur Befehlsqualifizierer 0 wird unterstützt.');
      if (
        kind.id >= 58 &&
        (!Number.isFinite(c.timestamp) || Math.abs(Date.now() - c.timestamp) > 60000)
      )
        throw Error('Befehlszeitstempel fehlt oder liegt mehr als 60 Sekunden zurück/voraus.');
      if (!Number.isFinite(c.val)) throw Error('Ungültiger Sollwert.');
      if (kind.kind === 'single' && ![0, 1].includes(c.val))
        throw Error('Einzelbefehl benötigt 0 oder 1.');
      if (kind.kind === 'double' && ![1, 2].includes(c.val))
        throw Error('Doppelbefehl benötigt AUS (1) oder EIN (2).');
      if (kind.kind === 'normalized' && (c.val < -1 || c.val > 1))
        throw Error('Normalisierter Sollwert außerhalb −1 bis 1.');
      if (kind.kind === 'scaled' && (!Number.isInteger(c.val) || c.val < -32768 || c.val > 32767))
        throw Error('Skalierter Sollwert außerhalb des Wertebereichs.');
      const value = kind.kind === 'double' ? c.val - 1 : c.val;
      if (
        (w.min !== '' && w.min != null && value < w.min) ||
        (w.max !== '' && w.max != null && value > w.max)
      )
        throw Error('Sollwert außerhalb der eingestellten Grenzen.');
      const raw = Formula.compile(w.formula)(value);
      encode(p, raw); // Validate type/range before acknowledging or touching Modbus.
      for (const [key, s] of this.selections)
        if (s.expires <= Date.now()) this.selections.delete(key);
      const key = [event.connectionId, c.clientId, c.originator, c.asduAddress, c.ioa].join(':');
      if (c.cot === 8) {
        const selected = this.selections.get(key);
        if (!selected || selected.typeId !== c.typeId || selected.value !== c.val)
          throw Error('Keine passende Auswahl zum Abbrechen.');
        this.selections.delete(key);
        reply(9);
        return;
      }
      if (c.bselCmd) {
        if (w.mode !== 'select' || this.selections.size >= 128 || this.pending.has(p.id))
          throw Error('Auswahl ist nicht möglich.');
        this.selections.set(key, {
          connectionId: event.connectionId,
          clientId: c.clientId,
          typeId: c.typeId,
          value: c.val,
          expires: Date.now() + 30000,
        });
        reply(7);
        engine.log('IEC-Schreibbefehl ausgewählt (30 s gültig)', 'info', 'IEC Schreiben', context);
        return;
      }
      if (w.mode === 'select') {
        const selected = this.selections.get(key);
        this.selections.delete(key);
        if (!selected || selected.typeId !== c.typeId || selected.value !== c.val)
          throw Error('Passende Auswahl fehlt oder ist abgelaufen.');
      }
      if (this.pending.size >= 128 || this.pending.has(p.id))
        throw Error('Schreibauftrag ist bereits aktiv oder die Warteschlange ist voll.');
      const access = engine.modbusAccess?.get(p.device);
      if (!access) throw Error('Modbus-Gerät ist nicht bereit.');
      this.pending.add(p.id);
      busy = true;
      const deadline = Date.now() + 30000;
      const update = (status, extra = {}) => {
        if (this.valid())
          (engine.state.points[p.id] ||= {}).write = {
            status,
            requested: value,
            raw,
            time: new Date().toISOString(),
            ...extra,
          };
      };
      update('angenommen');
      // Queue with the polling connection; writes are never automatically repeated.
      const operation = access.run(async () => {
        const ensure = () => {
          if (!this.valid() || Date.now() > deadline)
            throw Error('Schreibauftrag abgebrochen oder in der Warteschlange abgelaufen.');
        };
        ensure();
        const client = access.client,
          d = access.device;
        if (!client.isOpen)
          await client.connectTCP(d.host, {
            port: d.port,
            timeout: d.timeout,
            localAddress: engine.config.network?.clientAddress || undefined,
          });
        ensure();
        let previous = 0;
        if (['uint8', 'int8'].includes(p.dataType))
          previous = (await client.readHoldingRegisters(p.address, 1)).data[0];
        ensure();
        const words = encode(p, raw, previous);
        update('schreibt');
        engine.traffic?.add('modbusRequests');
        if (w.fc === 5) await client.writeCoil(p.address, Boolean(words[0]));
        else if (w.fc === 6) await client.writeRegister(p.address, words[0]);
        else await client.writeRegisters(p.address, words);
        ensure();
        update('geschrieben');
        if (w.readbackDelayMs)
          await new Promise((resolve) => setTimeout(resolve, w.readbackDelayMs));
        ensure();
        engine.traffic?.add('modbusRequests');
        const result = await client[p.fc === 1 ? 'readCoils' : 'readHoldingRegisters'](
          p.address,
          sizeOf(p),
        );
        ensure();
        const actual = decode(result.data, p.dataType, p.order, 1, 0),
          expected = decode(words, p.dataType, p.order, 1, 0);
        engine.publish(p, decode(result.data, p.dataType, p.order, p.scale, p.offset));
        if (Math.abs(Number(actual) - Number(expected)) > w.tolerance) {
          update('Rücklesen abweichend', { readback: actual });
          throw Error(`Rücklesen abweichend: erwartet ${expected}, erhalten ${actual}.`);
        }
        update('bestätigt', { readback: actual });
        engine.resolved('write:' + p.id, 'IEC-Schreibauftrag wieder erfolgreich');
        engine.log(
          'IEC-Schreibauftrag geschrieben und durch Rücklesen bestätigt',
          'info',
          'IEC Schreiben',
          { ...context, requested: value, written: expected, readback: actual },
        );
      });
      reply(7);
      accepted = true;
      engine.log('IEC-Schreibauftrag angenommen', 'info', 'IEC Schreiben', {
        ...context,
        requested: value,
        raw,
      });
      await operation;
      reply(10);
    } catch (e) {
      reply(accepted ? 10 : c.cot === 8 ? 9 : 7, true);
      if (!this.valid()) return;
      if (p) {
        const state = (engine.state.points[p.id] ||= {});
        state.write = {
          ...state.write,
          status: 'Fehler',
          detail: e.message,
          time: new Date().toISOString(),
        };
        engine.issue('write:' + p.id, 'error', 'IEC Schreiben', e.message, context);
      } else
        engine.issue(
          'write:unknown:' + event.connectionId,
          'warn',
          'IEC Schreiben',
          e.message,
          context,
        );
    } finally {
      if (busy) this.pending.delete(p.id);
    }
  }
};
