'use strict';
(() => {
  const examples = [
    ['0 und 1 umkehren', '1-x', 'x = 0 → 1; x = 1 → 0. Für binäre Statuswerte.'],
    [
      '4–20 mA als 0–100 %',
      'clamp(map(x, 4000, 20000, 0, 100), 0, 100)',
      'x = 12000 → 50 %. Beispiel für einen Eingang in µA.',
    ],
    [
      '0–1000 als 0–100 %',
      'map(x, 0, 1000, 0, 100)',
      'x = 250 → 25. Ohne Begrenzung außerhalb des Eingangsbereichs.',
    ],
    ['W in kW', 'x/1000', 'x = 1500 → 1.5 kW.'],
    ['Zehntelgrad in °C', 'x/10', 'x = 235 → 23.5 °C.'],
    ['m/s in km/h', 'x*3.6', 'x = 10 → 36 km/h.'],
    ['Offset korrigieren', 'x-273.15', 'Kelvin in Celsius: x = 300 → 26.85.'],
    ['Auf 0–100 begrenzen', 'clamp(x, 0, 100)', 'x = -5 → 0; x = 120 → 100.'],
    ['Absolutwert', 'abs(x)', 'x = -12 → 12.'],
    ['Auf ganze Zahl runden', 'round(x)', 'x = 12.6 → 13.'],
    ['Quadratwurzel', 'sqrt(x)', 'x = 25 → 5. Nur für x ≥ 0.'],
    ['Quadrat', 'pow(x, 2)', 'x = 3 → 9. Gleichwertig: x^2.'],
  ];
  const functions = [
    ['min(a, b, …)', 'Kleinster Wert; 2–8 Argumente. Beispiel: min(x, 100).'],
    ['max(a, b, …)', 'Größter Wert; 2–8 Argumente. Beispiel: max(x, 0).'],
    ['abs(x)', 'Betrag ohne Vorzeichen.'],
    ['sqrt(x)', 'Quadratwurzel; Eingang darf nicht negativ sein.'],
    ['round(x)', 'Zur nächsten ganzen Zahl; genau .5 in Richtung +∞.'],
    ['floor(x)', 'Zur nächstkleineren ganzen Zahl: floor(-1.2) = -2.'],
    ['ceil(x)', 'Zur nächstgrößeren ganzen Zahl: ceil(-1.2) = -1.'],
    ['pow(x, n)', 'Potenz; entspricht x^n.'],
    ['clamp(x, min, max)', 'Auf Unter- und Obergrenze begrenzen.'],
    [
      'map(x, inMin, inMax, outMin, outMax)',
      'Linear auf einen anderen Bereich abbilden. Begrenzung bei Bedarf mit clamp ergänzen.',
    ],
  ];
  function show() {
    let d = document.getElementById('formula-help');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'formula-help';
      d.setAttribute('aria-labelledby', 'formula-help-title');
      d.innerHTML =
        '<div class="dialog-head"><h2 id="formula-help-title">Formeln &amp; Beispiele</h2><button type="button" data-formula-close aria-label="Formelhilfe schließen">×</button></div><div class="formula-help-content"><p><code>x</code> ist der Wert <strong>nach Faktor und Offset</strong>. Danach folgen die Formel und die eingestellten Nachkommastellen. Das Ergebnis gilt auch für MQTT und IEC 104.</p><h3>Rechenzeichen und Konstanten</h3><p><code>+ − * / % ^</code> · Klammern <code>( )</code> · <code>x</code> · <code>pi</code> · <code>e</code></p><p><code>%</code> ist der Divisionsrest, <code>^</code> bedeutet Potenz. Beispiele: <code>(x+10)/2</code>, <code>x%60</code>, <code>x*pi</code>. Dezimalpunkt und Kommas zwischen Funktionsargumenten verwenden.</p><h3>Beispiele zum Übernehmen</h3>' +
        examples
          .map(
            ([name, expr, hint], i) =>
              '<div class="formula-example"><strong>' +
              name +
              '</strong><button type="button" data-formula-example="' +
              i +
              '">Übernehmen</button><code>' +
              expr +
              '</code><small>' +
              hint +
              '</small></div>',
          )
          .join('') +
        '<h3>Alle unterstützten Funktionen</h3><div class="formula-help-functions">' +
        functions
          .map(([name, hint]) => '<p><code>' + name + '</code><small>' + hint + '</small></p>')
          .join('') +
        '</div><h3>Hinweise</h3><p>Leeres Formelfeld: keine zusätzliche Umrechnung. Formeln dürfen bis zu 256 Zeichen lang sein; Funktionen können verschachtelt werden. Division durch 0 oder ungültige Ergebnisse markieren den Datenpunkt als ungültig. Textformate unterstützen keine Formeln. Vergleiche, Wenn/Dann-Ausdrücke und JavaScript sind nicht unterstützt.</p><p>Für feste Nachkommastellen die Auswahl „Nachkommastellen“ im Datenpunkt verwenden. Faktor und Formel nicht versehentlich doppelt skalieren.</p></div><div class="dialog-foot"><button type="button" data-formula-close>Schließen</button></div>';
      document.body.appendChild(d);
    }
    d.showModal();
  }
  document.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-formula-help')) show();
    if (b.hasAttribute('data-formula-close')) document.getElementById('formula-help')?.close();
    if (b.hasAttribute('data-formula-example')) {
      const example = examples[Number(b.dataset.formulaExample)],
        input = document.querySelector('#form [name="formula"]');
      if (example && input) {
        input.value = example[1];
        document.getElementById('formula-help').close();
        input.focus();
      }
    }
  });
})();
