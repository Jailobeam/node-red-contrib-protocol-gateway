(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayFormula = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const functions = {
    min: { min: 2, max: 8, fn: Math.min },
    max: { min: 2, max: 8, fn: Math.max },
    abs: { min: 1, max: 1, fn: Math.abs },
    sqrt: { min: 1, max: 1, fn: Math.sqrt },
    round: { min: 1, max: 1, fn: Math.round },
    floor: { min: 1, max: 1, fn: Math.floor },
    ceil: { min: 1, max: 1, fn: Math.ceil },
    pow: { min: 2, max: 2, fn: Math.pow },
    clamp: {
      min: 3,
      max: 3,
      fn: (x, low, high) => {
        if (low > high) throw Error('clamp: Untergrenze größer als Obergrenze');
        return Math.min(high, Math.max(low, x));
      },
    },
    map: {
      min: 5,
      max: 5,
      fn: (x, a, b, c, d) => {
        if (a === b) throw Error('map: Eingangsgrenzen müssen verschieden sein');
        return c + ((x - a) * (d - c)) / (b - a);
      },
    },
  };
  function compile(expression) {
    if (expression === undefined || expression === null || expression === '') return (x) => x;
    if (typeof expression !== 'string' || expression.length > 256)
      throw Error('Formel: maximal 256 Zeichen');
    const text = expression.trim();
    if (!text) return (x) => x;
    let pos = 0,
      nodes = 0;
    function token() {
      while (/\s/.test(text[pos] || '') && pos < text.length) pos++;
      if (pos === text.length) return { type: 'end' };
      const rest = text.slice(pos),
        number = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
      if (number) {
        pos += number[0].length;
        const value = Number(number[0]);
        if (!Number.isFinite(value)) throw Error('Formel: ungültige Zahl');
        return { type: 'number', value };
      }
      const name = rest.match(/^[a-zA-Z][a-zA-Z0-9_]*/);
      if (name) {
        pos += name[0].length;
        return { type: 'name', value: name[0] };
      }
      if (rest.startsWith('**')) {
        pos += 2;
        return { type: '^' };
      }
      const c = text[pos++];
      if ('+-*/%^(),'.includes(c)) return { type: c };
      throw Error('Formel: unerlaubtes Zeichen ' + c);
    }
    let current = token();
    const take = () => {
      const t = current;
      current = token();
      return t;
    };
    const expect = (type) => {
      if (current.type !== type) throw Error('Formel: erwartet ' + type);
      take();
    };
    function node(v) {
      if (++nodes > 128) throw Error('Formel ist zu komplex');
      return v;
    }
    function parse(min = 0, depth = 0) {
      if (depth > 32) throw Error('Formel ist zu tief verschachtelt');
      let left,
        t = take();
      if (t.type === 'number') left = node({ kind: 'number', value: t.value });
      else if (t.type === '+' || t.type === '-')
        left = node({ kind: 'unary', op: t.type, value: parse(25, depth + 1) });
      else if (t.type === '(') {
        left = parse(0, depth + 1);
        expect(')');
      } else if (t.type === 'name') {
        if (t.value === 'x') left = node({ kind: 'x' });
        else if (t.value === 'pi' || t.value === 'e')
          left = node({ kind: 'number', value: t.value === 'pi' ? Math.PI : Math.E });
        else {
          const f = Object.hasOwn(functions, t.value) ? functions[t.value] : null;
          if (!f) throw Error('Formel: unbekannter Name ' + t.value);
          expect('(');
          const args = [];
          if (current.type !== ')') {
            do {
              args.push(parse(0, depth + 1));
              if (current.type !== ',') break;
              take();
            } while (true);
          }
          expect(')');
          if (args.length < f.min || args.length > f.max)
            throw Error('Formel: falsche Anzahl Argumente für ' + t.value);
          left = node({ kind: 'call', name: t.value, args });
        }
      } else throw Error('Formel: Zahl, x oder Funktion erwartet');
      const precedence = { '+': 10, '-': 10, '*': 20, '/': 20, '%': 20, '^': 30 };
      while (precedence[current.type] !== undefined && precedence[current.type] >= min) {
        const op = take().type,
          p = precedence[op];
        left = node({ kind: 'binary', op, left, right: parse(op === '^' ? p : p + 1, depth + 1) });
      }
      return left;
    }
    const tree = parse();
    if (current.type !== 'end') throw Error('Formel: unerwarteter Ausdruck');
    function evaluate(n, x) {
      if (n.kind === 'number') return n.value;
      if (n.kind === 'x') return x;
      if (n.kind === 'unary') {
        const v = evaluate(n.value, x);
        return n.op === '-' ? -v : v;
      }
      if (n.kind === 'call') return functions[n.name].fn(...n.args.map((a) => evaluate(a, x)));
      const a = evaluate(n.left, x),
        b = evaluate(n.right, x);
      switch (n.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          if (b === 0) throw Error('Formel: Division durch 0');
          return a / b;
        case '%':
          if (b === 0) throw Error('Formel: Division durch 0');
          return a % b;
        case '^':
          return a ** b;
      }
    }
    return (value) => {
      const x = Number(value);
      if (!Number.isFinite(x)) throw Error('Formel: Eingang ist keine endliche Zahl');
      const result = evaluate(tree, x);
      if (!Number.isFinite(result)) throw Error('Formelergebnis ist NaN oder unendlich');
      return result;
    };
  }
  function round(value, decimals) {
    if (decimals === undefined || decimals === null || decimals === '') return value;
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 10)
      throw Error('Nachkommastellen: 0 bis 10');
    return typeof value === 'number' ? Number(value.toFixed(decimals)) : value;
  }
  function transform(point) {
    const formula = compile(point.formula);
    return (value) => round(formula(value), point.decimals);
  }
  return { compile, round, transform };
});
