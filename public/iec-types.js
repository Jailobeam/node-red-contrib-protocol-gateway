(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayIecTypes = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
    M_SP_NA_1: { id: 1, kind: 'single', label: 'Einzelmeldung' },
    M_DP_NA_1: { id: 3, kind: 'double', label: 'Doppelmeldung' },
    M_ST_NA_1: { id: 5, kind: 'step', label: 'Stufenstellung (−64 bis 63)' },
    M_ME_NA_1: { id: 9, kind: 'normalized', label: 'Normierter Messwert (−1 bis +1)' },
    M_ME_NB_1: { id: 11, kind: 'scaled', label: 'Skalierter Messwert (Int16)' },
    M_ME_NC_1: { id: 13, kind: 'float', label: 'Messwert (Float32)' },
    M_SP_TB_1: { id: 30, kind: 'single', label: 'Einzelmeldung mit Zeitstempel' },
    M_DP_TB_1: { id: 31, kind: 'double', label: 'Doppelmeldung mit Zeitstempel' },
    M_ST_TB_1: { id: 32, kind: 'step', label: 'Stufenstellung mit Zeitstempel' },
    M_ME_TD_1: { id: 34, kind: 'normalized', label: 'Normierter Messwert mit Zeitstempel' },
    M_ME_TE_1: { id: 35, kind: 'scaled', label: 'Skalierter Messwert mit Zeitstempel' },
    M_ME_TF_1: { id: 36, kind: 'float', label: 'Float32-Messwert mit Zeitstempel' },
  };
});
