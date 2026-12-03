'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const Csv = require('../public/profile-csv'),
  File = require('../public/profile-file');
const { prepare } = require('../src/profile-import');
const example = require('../examples/Modbus-Profil.json');
function parsed(profiles, formats) {
  return prepare(Csv.stringify(profiles, formats), 'csv');
}
test('CSV round trip preserves all profile fields, Unicode, decimal precision and addresses', () => {
  const p = structuredClone(example.profiles[0]);
  p.description = 'Zähler; "Halle"\nNeue Zeile';
  p.points[0].formula = '-x';
  p.points[0].offset = -1.5;
  const output = parsed([p]).profiles[0];
  delete output.id;
  output.points.forEach((v) => delete v.id);
  assert.deepEqual(output, File.document([p]).profiles[0]);
  const text = Csv.stringify([p]);
  assert(text.startsWith('\uFEFFProfil_Nr;'));
  assert(text.includes('-1,5'));
  assert(text.includes("'-x"));
});
test('CSV supports mass edits, multiple profiles, numeric addresses, comma and tab delimiters', () => {
  const result = prepare(
    'Profil;Datenpunkt;Registeradresse;ASDU_Region;ASDU_Station;IOA_High;IOA_Middle;IOA_Low;Faktor\nZähler;L1;10;12;34;1;2;3;0,1\nZähler;L2;11;12;34;1;2;4;0,1',
    'csv',
  );
  assert.equal(result.profiles.length, 1);
  assert.equal(result.profiles[0].points[1].address, 11);
  assert.equal(result.profiles[0].points[1].output.ca, 3106);
  assert.equal(result.profiles[0].points[1].output.ioa, 66052);
  assert.equal(result.profiles[0].points[0].scale, 0.1);
  for (const delimiter of [',', '\t']) {
    const data = prepare(
      ['Profil', 'Datenpunkt', 'ASDU', 'IOA'].join(delimiter) +
        '\n' +
        ['A', 'L1', '3106', '66051'].join(delimiter),
      'csv',
    );
    assert.equal(data.profiles[0].points[0].output.ioa, 66051);
  }
  const a = structuredClone(example.profiles[0]);
  assert.equal(parsed([a, a]).profiles.length, 2);
});
test('CSV rejects malformed files, inconsistent metadata, address conflicts and invalid point settings', () => {
  for (const text of [
    'Profil;Datenpunkt\nA;"bad',
    'Profil;Datenpunkt\nA;"a"b',
    'Profil;Datenpunkt\nA;B;C',
    'Profil;Profil;Datenpunkt\nA;A;B',
    'Profil;Datenpunkt;Unknown\nA;B;1',
    'Profil;Datenpunkt;Port\nA;L1;502\nA;L2;503',
    'Profil;Datenpunkt;ASDU_Region\nA;L1;12',
    'Profil;Datenpunkt;ASDU;ASDU_Region;ASDU_Station\nA;L1;1;12;34',
    'Profil;Datenpunkt;Registeradresse\nA;L1;NaN',
    'Profil;Datenpunkt;Aktiv\nA;L1;vielleicht',
    'Profil;Datenpunkt;Formel\nA;L1;process.exit()',
  ])
    assert.throws(() => prepare(text, 'csv'), undefined, text);
});
test('CSV handles Excel separator declaration, escaped text, booleans and custom MQTT formats', () => {
  const p = structuredClone(example.profiles[0]);
  p.name = '=1+1';
  p.points[0].name = "'Messwert";
  p.points[0].mqtt.format = 'custom:test';
  p.points.push(structuredClone(p.points[0]));
  p.points[1].output.ioa++;
  const formats = [
    {
      id: 'test',
      name: 'Eigenes Format',
      timezone: 'Europe/Berlin',
      invalid: 'null',
      fields: [{ path: 'value', source: 'value' }],
    },
  ];
  const csv = Csv.stringify([p], formats);
  const result = prepare('sep=;\r\n' + csv.replace(/^\uFEFF/, ''), 'csv');
  assert.equal(result.profiles[0].name, p.name);
  assert.equal(result.profiles[0].points[0].name, p.points[0].name);
  assert.equal(result.mqttFormats.length, 1);
  assert.equal(result.profiles[0].points[0].mqtt.format, 'custom:' + result.mqttFormats[0].id);
  assert.equal(result.profiles[0].points[1].mqtt.format, result.profiles[0].points[0].mqtt.format);
  assert.equal(
    prepare('Profil;Datenpunkt;Aktiv\nA;L1;nein', 'csv').profiles[0].points[0].enabled,
    false,
  );
});

test('CSV supports a 50000-point template without losing rows', () => {
  const p = structuredClone(example.profiles[0]);
  p.points = Array.from({ length: 50000 }, (_, i) => ({
    ...structuredClone(p.points[0]),
    name: 'Wert ' + i,
    address: i,
    output: { ...p.points[0].output, ioa: i },
  }));
  const result = parsed([p]);
  assert.equal(result.profiles[0].points.length, 50000);
  assert.equal(result.profiles[0].points[49999].address, 49999);
});
