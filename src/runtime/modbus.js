'use strict';
const Modbus = require('modbus-serial');
const { performance } = require('node:perf_hooks');
const { decode, sizeOf } = require('../../decode');
const { buildReadPlan, nextDue } = require('../../modbus-plan');
const PollScheduler = require('../../poll-scheduler');
function start(engine, byDevice) {
  const gen = engine.generation;
  engine.modbusAccess = new Map();
  engine.scheduler = new PollScheduler(32, (e) => {
    if (gen === engine.generation) engine.log('Abfrage: ' + e.message);
  });
  const scheduler = engine.scheduler,
    active = engine.config.devices.filter(
      (d) => d.enabled && (byDevice.has(d.id) || engine.statusPoints.has(d.id)),
    );
  const epoch = performance.now();
  let index = 0;
  for (const d of engine.config.devices) {
    engine.state.devices[d.id] = { status: d.enabled ? 'warte' : 'deaktiviert' };
    if (!d.enabled) {
      engine.publishConnection(d, false, 'Gerät deaktiviert');
      continue;
    }
    const points = byDevice.get(d.id) || [];
    if (!points.length && !engine.statusPoints.has(d.id)) {
      engine.state.devices[d.id] = { status: 'keine Datenpunkte' };
      continue;
    }
    let blocks = buildReadPlan(points, d.batchReads !== false),
      fallback = false;
    // Warm-up immediately; retain the normal staggered phase for later polls.
    let due = epoch + (index++ / Math.max(1, active.length)) * d.interval,
      firstPoll = true;
    const client = new Modbus();
    client.setTimeout(d.timeout);
    client.setID(d.unitId);
    engine.modbus.push(client);
    const run = require('../device-queue')(() => gen === engine.generation);
    engine.modbusAccess.set(d.id, { client, run, device: d });
    const poll = async () => {
      if (gen !== engine.generation) return;
      const started = performance.now();
      let requests = 0,
        failed = 0;
      if (engine.state.devices[d.id]?.status === 'warte')
        engine.state.devices[d.id] = { status: 'frage ab' };
      const methods = {
        1: 'readCoils',
        2: 'readDiscreteInputs',
        3: 'readHoldingRegisters',
        4: 'readInputRegisters',
      };
      const read = async (block) => {
        if (gen !== engine.generation) return;
        try {
          requests++;
          engine.traffic?.add('modbusRequests');
          const result = await client[methods[block.fc]](block.address, block.length);
          if (gen !== engine.generation) return;
          for (const p of block.points) {
            try {
              engine.publish(
                p,
                decode(
                  result.data.slice(
                    p.address - block.address,
                    p.address - block.address + sizeOf(p),
                  ),
                  p.dataType,
                  p.order,
                  p.scale,
                  p.offset,
                  sizeOf(p),
                ),
              );
            } catch (e) {
              failed++;
              engine.publish(p, null, 'invalid', e.message);
            }
          }
        } catch (e) {
          if (gen !== engine.generation) return;
          if (block.points.length > 1 && [2, 3].includes(e.modbusCode)) {
            if (!fallback)
              engine.log('Blockabfrage abgelehnt; verwende Einzelabfragen', 'warn', 'Modbus', {
                deviceId: d.id,
                device: d.name,
                host: d.host,
                register: block.address,
              });
            fallback = true;
            for (const single of buildReadPlan(block.points, false)) await read(single);
          } else {
            if (
              !client.isOpen ||
              ['ETIMEDOUT', 'ECONNRESET', 'EHOSTUNREACH', 'EPIPE', 'ECONNREFUSED'].includes(
                e.code || e.errno,
              )
            )
              throw e;
            for (const p of block.points) {
              failed++;
              engine.publish(p, null, 'invalid', e.message);
            }
          }
        }
      };
      try {
        if (!client.isOpen) {
          await client.connectTCP(d.host, {
            port: d.port,
            timeout: d.timeout,
            localAddress: engine.config.network?.clientAddress || undefined,
          });
          if (gen === engine.generation) engine.traffic?.add('connections');
        }
        if (gen !== engine.generation) {
          client.destroy(() => {});
          return;
        }
        if (!points.length) {
          requests++;
          engine.traffic?.add('modbusRequests');
          try {
            await client.readHoldingRegisters(0, 1);
          } catch (e) {
            if (!e.modbusCode) throw e;
          }
        }
        for (const block of blocks) {
          if (gen !== engine.generation) return;
          await read(block);
        }
        if (gen !== engine.generation) return;
        if (fallback) {
          blocks = buildReadPlan(points, false);
          fallback = false;
        }
        engine.deviceState(d, {
          status: failed ? 'Registerfehler' : 'verbunden',
          time: new Date().toISOString(),
          durationMs: Math.round(performance.now() - started),
          requests,
          points: points.length,
        });
        engine.publishConnection(d, true);
        if (points.length && failed === points.length)
          try {
            client.destroy(() => {});
          } catch {}
      } catch (e) {
        if (gen !== engine.generation) return;
        engine.deviceState(d, {
          status: 'Fehler',
          detail: e.message,
          time: new Date().toISOString(),
          durationMs: Math.round(performance.now() - started),
          requests,
        });
        for (const p of points)
          engine.publish(p, null, 'invalid', e.message, { suppressLog: true });
        engine.publishConnection(d, false, e.message);
        try {
          client.destroy(() => {});
        } catch {}
      }
      if (gen === engine.generation) {
        const now = performance.now();
        if (!firstPoll || due <= now) due = nextDue(due, d.interval, now);
        firstPoll = false;
        scheduler.schedule(() => run(poll), due - now);
      }
    };
    scheduler.schedule(() => run(poll), 0);
  }
}
module.exports = { start };
