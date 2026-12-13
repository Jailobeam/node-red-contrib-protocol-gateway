(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./formula'));
  else root.GatewayIecWrite = factory(root.GatewayFormula);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Formula) {
  const types = {
    C_SC_NA_1: { id: 45, kind: 'single', label: 'Einzelbefehl' },
    C_DC_NA_1: { id: 46, kind: 'double', label: 'Doppelbefehl: 1 = AUS, 2 = EIN' },
    C_SE_NA_1: { id: 48, kind: 'normalized', label: 'Sollwert normalisiert (−1 bis 1)' },
    C_SE_NB_1: { id: 49, kind: 'scaled', label: 'Sollwert skaliert (−32768 bis 32767)' },
    C_SE_NC_1: { id: 50, kind: 'float', label: 'Sollwert als Float' },
    C_SC_TA_1: { id: 58, kind: 'single', label: 'Einzelbefehl mit Zeitstempel' },
    C_DC_TA_1: { id: 59, kind: 'double', label: 'Doppelbefehl mit Zeitstempel' },
    C_SE_TA_1: { id: 61, kind: 'normalized', label: 'Normalisierter Sollwert mit Zeitstempel' },
    C_SE_TB_1: { id: 62, kind: 'scaled', label: 'Skalierter Sollwert mit Zeitstempel' },
    C_SE_TC_1: { id: 63, kind: 'float', label: 'Float-Sollwert mit Zeitstempel' },
  };
  const dataTypes = [
    'bool',
    'uint8',
    'int8',
    'int8extended',
    'uint16',
    'int16',
    'uint32',
    'int32',
    'float32',
    'float64',
    'uint64',
    'int64',
  ];
  function validate(point, connections) {
    const w = point.write;
    if (
      w !== undefined &&
      (!w || typeof w !== 'object' || Array.isArray(w) || typeof w.enabled !== 'boolean')
    )
      throw Error('Ungültige Schreibeinstellungen.');
    if (!w?.enabled) return;
    if (point.source !== 'modbus' || ![1, 3].includes(point.fc))
      throw Error('Schreiben benötigt Coils (FC 1) oder Holding-Register (FC 3).');
    if (!dataTypes.includes(point.dataType))
      throw Error('Dieser Modbus-Datentyp kann nicht über IEC beschrieben werden.');
    if (!connections.some((c) => c.id === w.connection))
      throw Error('IEC-Server für Schreibbefehle fehlt.');
    if (!Number.isInteger(w.ca) || w.ca < 1 || w.ca > 65534)
      throw Error('Befehls-ASDU: 1 bis 65534.');
    if (!Number.isInteger(w.ioa) || w.ioa < 0 || w.ioa > 16777215)
      throw Error('Befehls-IOA: 0 bis 16777215.');
    if (!types[w.type] || !['direct', 'select'].includes(w.mode))
      throw Error('Ungültiger IEC-Befehlstyp oder Befehlsmodus.');
    if (!(point.fc === 1 ? w.fc === 5 : [6, 16].includes(w.fc)))
      throw Error('Schreibfunktion: FC 5 für Coils, FC 6/16 für Holding-Register.');
    if (
      w.fc === 6 &&
      !['bool', 'uint8', 'int8', 'int8extended', 'uint16', 'int16'].includes(point.dataType)
    )
      throw Error('Mehrere Register benötigen FC 16.');
    for (const key of ['min', 'max'])
      if (w[key] !== '' && w[key] != null && !Number.isFinite(w[key]))
        throw Error('Ungültige Sollwertgrenze.');
    if (w.min !== '' && w.min != null && w.max !== '' && w.max != null && w.min > w.max)
      throw Error('Minimum ist größer als Maximum.');
    if (!Number.isInteger(w.readbackDelayMs) || w.readbackDelayMs < 0 || w.readbackDelayMs > 5000)
      throw Error('Rückleseverzögerung: 0 bis 5000 ms.');
    if (!Number.isFinite(w.tolerance) || w.tolerance < 0)
      throw Error('Rücklesetoleranz muss mindestens 0 sein.');
    Formula.compile(w.formula);
  }
  return { types, dataTypes, validate };
});
