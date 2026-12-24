// The small condition language used by `when`, `win`, `lose` and goals: "embers >= 5 && count('shade') == 0".
// Names are the game's vars plus the built-ins sim.js passes in. No assignment, no property access, no code.
const TOK = /\s*(?:(\d+\.?\d*)|([A-Za-z_][\w-]*)|'([^']*)'|(&&|\|\||==|!=|>=|<=|[-+*/%()<>!,]))/y;
export function parse(src) {
  const t = []; TOK.lastIndex = 0; const s = String(src).trimEnd();
  while (TOK.lastIndex < s.length) {
    const at = TOK.lastIndex, m = TOK.exec(s);
    if (!m) throw new Error(`can't read "${s}" at "${s.slice(at, at + 12)}"`);
    t.push(m[1] !== undefined ? { n: +m[1] } : m[2] ? { id: m[2] } : m[3] !== undefined ? { s: m[3] } : { op: m[4] });
  }
  let i = 0; const names = new Set(), calls = [];
  const op = o => t[i] && t[i].op === o && ++i;
  const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
  function bin(l) {
    if (l === LEVELS.length) return unary();
    let a = bin(l + 1);
    for (let o; (o = t[i] && LEVELS[l].includes(t[i].op) && t[i].op);) { i++; a = [o, a, bin(l + 1)]; }
    return a;
  }
  function unary() { if (op('!')) return ['!', unary()]; if (op('-')) return ['neg', unary()]; return atom(); }
  function atom() {
    const k = t[i++]; if (!k) throw new Error(`"${s}" stops too early`);
    if (k.n !== undefined) return ['n', k.n];
    if (k.s !== undefined) return ['n', k.s];
    if (k.op === '(') { const a = bin(0); if (!op(')')) throw new Error(`"${s}" is missing a )`); return a; }
    if (k.id) {
      if (op('(')) { const args = []; if (!op(')')) { do args.push(bin(0)); while (op(',')); if (!op(')')) throw new Error(`"${s}" is missing a )`); } calls.push([k.id, args]); return ['call', k.id, args]; }
      if (k.id === 'true') return ['n', 1]; if (k.id === 'false') return ['n', 0];
      names.add(k.id); return ['v', k.id];
    }
    throw new Error(`"${s}" has a stray ${k.op}`);
  }
  const ast = bin(0); if (i < t.length) throw new Error(`"${s}" has something left over at the end`);
  return { ast, names: [...names], calls };
}
export function evaluate(a, get, call) {
  switch (a[0]) {
    case 'n': return a[1];
    case 'v': return get(a[1]);
    case 'call': return call(a[1], a[2].map(x => evaluate(x, get, call)));
    case '!': return evaluate(a[1], get, call) ? 0 : 1;
    case 'neg': return -evaluate(a[1], get, call);
    case '&&': return evaluate(a[1], get, call) ? evaluate(a[2], get, call) : 0;
    case '||': return evaluate(a[1], get, call) || evaluate(a[2], get, call);
  }
  const x = evaluate(a[1], get, call), y = evaluate(a[2], get, call);
  switch (a[0]) {
    case '==': return x == y ? 1 : 0; case '!=': return x != y ? 1 : 0;   // loose on purpose: true == 1
    case '<': return x < y ? 1 : 0; case '>': return x > y ? 1 : 0; case '<=': return x <= y ? 1 : 0; case '>=': return x >= y ? 1 : 0;
    case '+': return x + y; case '-': return x - y; case '*': return x * y; case '/': return y ? x / y : 0; case '%': return y ? x % y : 0;
  }
}
// How near an expression is to true, 0..1. The self-playing tester climbs this.
export function nearness(a, get, call) {
  if (evaluate(a, get, call)) return 1;
  if (a[0] === '&&') return (nearness(a[1], get, call) + nearness(a[2], get, call)) / 2 * 0.999;
  if (a[0] === '||') return Math.max(nearness(a[1], get, call), nearness(a[2], get, call));
  if (['>=', '>', '==', '<=', '<'].includes(a[0])) {
    const x = +evaluate(a[1], get, call) || 0, y = +evaluate(a[2], get, call) || 0;
    if (a[0][0] === '<') return 1 / (1 + Math.max(0, x - y)) * 0.95;
    return y > 0 ? Math.max(0, Math.min(0.99, x / (a[0] === '>' ? y + 1 : y))) : 1 / (1 + Math.abs(x - y)) * 0.95;
  }
  return 0;
}
