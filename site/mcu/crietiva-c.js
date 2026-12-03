/* criETiva C — subconjunto de C (estilo Arduino) para o bloco microcontrolador.
 * Compila o texto C para uma função geradora de JavaScript e corre-a no browser,
 * com tempo simulado (delay, millis) e os pinos do bloco MCU criETiva:
 * D2, D7, D8, D9 (PWM), D10 (PWM) e A0.
 *
 * Uso:
 *   const prog = CrietivaC.compile(src);            // lança CrietivaC.CError {line, msg}
 *   const vm = CrietivaC.createVM(prog, io);       // io: {digitalRead(p), analogRead(p), print(txt)}
 *   vm.run(tSegundos);                             // avança o programa até ao instante t
 *   vm.pins[p] -> {mode, level, duty}              // estado dos pinos
 *
 * Isto é o modelo de comportamento usado pelo site e pela Bancada. O bloco real vai correr
 * um interpretador de bytecode (firmware ainda por escrever); o subconjunto tem de bater certo.
 */
(function (root) {
  'use strict';

  const PINS = [2, 7, 8, 9, 10, 14];           // 14 = A0
  const PWM = [9, 10];
  const PIN_NAME = p => p === 14 ? 'A0' : 'D' + p;
  const MODE = { INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2 };

  class CError extends Error { constructor(line, msg) { super((line ? 'Linha ' + line + ': ' : '') + msg); this.line = line; this.msg = msg; } }

  /* ---------------- Tipos ---------------- */
  const TYPES = {
    void: 'void', bool: 'bool', boolean: 'bool',
    int: 'i16', short: 'i16', int16_t: 'i16', word: 'u16', uint16_t: 'u16',
    long: 'i32', int32_t: 'i32', uint32_t: 'u32',
    byte: 'u8', uint8_t: 'u8', char: 'i8', int8_t: 'i8',
    float: 'f', double: 'f'
  };
  const isF = t => t === 'f';
  function wrapCode(t, c) {
    switch (t) {
      case 'bool': return '((' + c + ')?1:0)';
      case 'i16': return '__w(' + c + ',16,1)';
      case 'u16': return '__w(' + c + ',16,0)';
      case 'i32': return '__w(' + c + ',32,1)';
      case 'u32': return '__w(' + c + ',32,0)';
      case 'u8': return '__w(' + c + ',8,0)';
      case 'i8': return '__w(' + c + ',8,1)';
      default: return '(' + c + ')';
    }
  }

  /* ---------------- Analisador léxico ---------------- */
  function lex(src) {
    const toks = []; let i = 0, line = 1; const n = src.length;
    const defines = {};
    const push = (t, v, extra) => toks.push(Object.assign({ t, v, line }, extra || {}));
    const OPS = ['<<=', '>>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>',
      '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '&', '|', '^', '(', ')', '{', '}', '[', ']', ';', ',', '.', '?', ':'];
    let lineStart = true;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { line++; i++; lineStart = true; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
      if (c === '#' && lineStart) {
        let e = i; while (e < n && src[e] !== '\n') e++;
        const dir = src.slice(i, e).trim(); i = e;
        let m;
        if (/^#\s*include\b/.test(dir)) continue;
        if ((m = /^#\s*define\s+([A-Za-z_]\w*)\s+(.+)$/.exec(dir))) { defines[m[1]] = { src: m[2].replace(/\/\/.*$/, '').trim(), line }; continue; }
        throw new CError(line, 'diretiva não suportada: ' + dir);
      }
      lineStart = false;
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
        let m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?)([uUlLfF]*)/.exec(src.slice(i));
        let s = m[1], v, fl = false;
        if (/^0[xX]/.test(s)) v = parseInt(s.slice(2), 16);
        else if (/^0[bB]/.test(s)) v = parseInt(s.slice(2), 2);
        else { v = Number(s); fl = /[.eE]/.test(s) || /[fF]/.test(m[2]); }
        push('num', v, { f: fl }); i += m[0].length; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let e = i; while (e < n && /\w/.test(src[e])) e++;
        const w = src.slice(i, e); i = e;
        if (defines[w]) {
          const sub = lex(defines[w].src).toks.slice(0, -1);
          sub.forEach(t => { t.line = line; toks.push(t); });
          continue;
        }
        push('id', w); continue;
      }
      if (c === '"') {
        let e = i + 1, s = '';
        while (e < n && src[e] !== '"') { if (src[e] === '\\') { const x = src[e + 1]; s += x === 'n' ? '\n' : x === 't' ? '\t' : x; e += 2; } else { if (src[e] === '\n') throw new CError(line, 'texto sem aspas de fecho'); s += src[e++]; } }
        if (e >= n) throw new CError(line, 'texto sem aspas de fecho');
        push('str', s); i = e + 1; continue;
      }
      if (c === "'") {
        let ch = src[i + 1], len = 3; if (ch === '\\') { ch = src[i + 2] === 'n' ? '\n' : src[i + 2]; len = 4; }
        if (src[i + len - 1] !== "'") throw new CError(line, 'carácter mal escrito');
        push('num', ch.charCodeAt(0), { f: false }); i += len; continue;
      }
      const op = OPS.find(o => src.startsWith(o, i));
      if (!op) throw new CError(line, 'símbolo desconhecido «' + c + '»');
      push('op', op); i += op.length;
    }
    push('eof', null);
    return { toks, defines };
  }

  /* ---------------- Analisador sintático ---------------- */
  function parse(toks) {
    let p = 0;
    const peek = (k = 0) => toks[p + k];
    const is = (v, k = 0) => { const t = toks[p + k]; return t && (t.t === 'op' || t.t === 'id') && t.v === v; };
    const next = () => toks[p++];
    const expect = (v, what) => { const t = next(); if (!((t.t === 'op' || t.t === 'id') && t.v === v)) throw new CError(v === ';' && p >= 2 ? toks[p - 2].line : t.line, 'falta «' + v + '»' + (what ? ' ' + what : '') + (t.t === 'eof' ? ' (o programa acabou antes do tempo)' : ', encontrei «' + (t.v === null ? 'fim' : t.v) + '»')); return t; };
    const ident = () => { const t = next(); if (t.t !== 'id') throw new CError(t.line, 'esperava um nome, encontrei «' + t.v + '»'); return t; };

    function isTypeStart(k = 0) {
      const t = peek(k); if (!t || t.t !== 'id') return false;
      return t.v === 'const' || t.v === 'unsigned' || t.v === 'signed' || t.v === 'static' || t.v === 'volatile' || TYPES[t.v] !== undefined;
    }
    function parseType() {
      const line = peek().line; let unsigned = false, base = null;
      while (is('const') || is('static') || is('volatile')) next();
      if (is('unsigned')) { next(); unsigned = true; } else if (is('signed')) next();
      if (peek().t === 'id' && TYPES[peek().v] !== undefined) base = next().v;
      else if (unsigned) base = 'int';
      else throw new CError(line, 'tipo desconhecido');
      if (base === 'long' && is('long')) next();
      if (base === 'long' && is('int')) next();
      let t = TYPES[base];
      if (unsigned) t = { i16: 'u16', i32: 'u32', i8: 'u8' }[t] || t;
      return t;
    }

    function program() {
      const items = [];
      while (peek().t !== 'eof') {
        if (!isTypeStart()) throw new CError(peek().line, 'esperava uma declaração (por exemplo «void setup() {»), encontrei «' + peek().v + '»');
        const type = parseType(); const name = ident();
        if (is('(')) items.push(funcDecl(type, name));
        else { items.push(varDeclRest(type, name)); }
      }
      return items;
    }
    function funcDecl(type, name) {
      expect('('); const params = [];
      if (is('void') && is(')', 1)) next();
      while (!is(')')) {
        const pt = parseType(); const pn = ident(); params.push({ type: pt, name: pn.v });
        if (!is(')')) expect(',');
      }
      expect(')');
      if (is(';')) { next(); return { k: 'proto', name: name.v, line: name.line }; }
      const body = block();
      return { k: 'func', type, name: name.v, params, body, line: name.line };
    }
    function varDeclRest(type, first) {
      const decls = []; let name = first;
      for (;;) {
        if (type === 'void') throw new CError(name.line, 'uma variável não pode ser «void»');
        if (is('[')) throw new CError(name.line, 'vetores (arrays) ainda não são suportados');
        let init = null; if (is('=')) { next(); init = expr(); }
        decls.push({ name: name.v, init, line: name.line });
        if (is(',')) { next(); name = ident(); continue; }
        break;
      }
      expect(';', 'no fim da declaração');
      return { k: 'var', type, decls, line: first.line };
    }
    function block() {
      const t = expect('{'); const body = [];
      while (!is('}')) { if (peek().t === 'eof') throw new CError(t.line, 'falta «}» para fechar o bloco aberto aqui'); body.push(stmt()); }
      next(); return { k: 'block', body, line: t.line };
    }
    function stmt() {
      const t = peek();
      if (is('{')) return block();
      if (is(';')) { next(); return { k: 'empty', line: t.line }; }
      if (is('if')) { next(); expect('(', 'depois de if'); const c = expr(); expect(')'); const a = stmt(); let b = null; if (is('else')) { next(); b = stmt(); } return { k: 'if', c, a, b, line: t.line }; }
      if (is('while')) { next(); expect('(', 'depois de while'); const c = expr(); expect(')'); return { k: 'while', c, body: stmt(), line: t.line }; }
      if (is('do')) { next(); const body = stmt(); expect('while'); expect('('); const c = expr(); expect(')'); expect(';'); return { k: 'do', c, body, line: t.line }; }
      if (is('for')) {
        next(); expect('(', 'depois de for');
        let init = null; if (isTypeStart()) { const ty = parseType(); init = varDeclRest(ty, ident()); } else { if (!is(';')) init = { k: 'expr', e: expr(), line: t.line }; expect(';'); }
        const c = is(';') ? null : expr(); expect(';');
        const step = is(')') ? null : expr(); expect(')');
        return { k: 'for', init, c, step, body: stmt(), line: t.line };
      }
      if (is('break')) { next(); expect(';'); return { k: 'break', line: t.line }; }
      if (is('continue')) { next(); expect(';'); return { k: 'continue', line: t.line }; }
      if (is('return')) { next(); const e = is(';') ? null : expr(); expect(';'); return { k: 'return', e, line: t.line }; }
      if (isTypeStart()) { const ty = parseType(); return varDeclRest(ty, ident()); }
      const e = expr(); expect(';', 'no fim da instrução'); return { k: 'expr', e, line: t.line };
    }
    // expressões (precedência do C)
    const ASSIGN = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];
    const BIN = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    function expr() {
      const lhs = ternary();
      const t = peek();
      if (t.t === 'op' && ASSIGN.includes(t.v)) {
        next(); if (lhs.k !== 'id') throw new CError(t.line, 'só se pode atribuir a uma variável');
        return { k: 'assign', op: t.v, name: lhs.name, e: expr(), line: t.line };
      }
      return lhs;
    }
    function ternary() {
      const c = bin(0);
      if (is('?')) { const t = next(); const a = expr(); expect(':'); const b = ternary(); return { k: 'cond', c, a, b, line: t.line }; }
      return c;
    }
    function bin(l) {
      if (l >= BIN.length) return unary();
      let a = bin(l + 1);
      while (peek().t === 'op' && BIN[l].includes(peek().v)) { const t = next(); a = { k: 'bin', op: t.v, a, b: bin(l + 1), line: t.line }; }
      return a;
    }
    function unary() {
      const t = peek();
      if (t.t === 'op' && ['-', '+', '!', '~'].includes(t.v)) { next(); return { k: 'un', op: t.v, e: unary(), line: t.line }; }
      if (t.t === 'op' && (t.v === '++' || t.v === '--')) { next(); const e = unary(); if (e.k !== 'id') throw new CError(t.line, t.v + ' só funciona com variáveis'); return { k: 'inc', pre: true, op: t.v, name: e.name, line: t.line }; }
      if (is('(') && isTypeStart(1) && peek(1).v !== 'const') {
        // cast: (int) x
        let k = 1; while (peek(k) && peek(k).t === 'id') k++;
        if (is(')', k)) { next(); const ty = parseType(); expect(')'); return { k: 'cast', ty, e: unary(), line: t.line }; }
      }
      return postfix();
    }
    function postfix() {
      let e = primary();
      for (;;) {
        if (is('++') || is('--')) { const t = next(); if (e.k !== 'id') throw new CError(t.line, t.v + ' só funciona com variáveis'); e = { k: 'inc', pre: false, op: t.v, name: e.name, line: t.line }; continue; }
        break;
      }
      return e;
    }
    function primary() {
      const t = next();
      if (t.t === 'num') return { k: 'num', v: t.v, f: t.f, line: t.line };
      if (t.t === 'str') return { k: 'str', v: t.v, line: t.line };
      if (t.t === 'op' && t.v === '(') { const e = expr(); expect(')'); return e; }
      if (t.t === 'id') {
        let name = t.v;
        if (is('.')) { next(); name += '.' + ident().v; }
        if (is('(')) {
          next(); const args = [];
          while (!is(')')) { args.push(expr()); if (!is(')')) expect(',', 'entre argumentos'); }
          next(); return { k: 'call', name, args, line: t.line };
        }
        return { k: 'id', name, line: t.line };
      }
      throw new CError(t.line, t.t === 'eof' ? 'o programa acabou a meio de uma expressão' : 'não esperava «' + t.v + '» aqui');
    }
    return program();
  }

  /* ---------------- Geração de JavaScript ---------------- */
  const CONSTS = { HIGH: [1, 'i16'], LOW: [0, 'i16'], INPUT: [0, 'i16'], OUTPUT: [1, 'i16'], INPUT_PULLUP: [2, 'i16'], A0: [14, 'i16'], true: [1, 'bool'], false: [0, 'bool'] };
  const BUILTINS = {
    pinMode: { n: 2, t: 'void' }, digitalWrite: { n: 2, t: 'void' }, digitalRead: { n: 1, t: 'i16' }, analogRead: { n: 1, t: 'i16' }, analogWrite: { n: 2, t: 'void' },
    delay: { n: 1, t: 'void' }, delayMicroseconds: { n: 1, t: 'void' }, millis: { n: 0, t: 'u32' }, micros: { n: 0, t: 'u32' },
    map: { n: 5, t: 'i32' }, constrain: { n: 3, t: null }, min: { n: 2, t: null }, max: { n: 2, t: null }, abs: { n: 1, t: null },
    random: { n: [1, 2], t: 'i32' }, randomSeed: { n: 1, t: 'void' },
    pow: { n: 2, t: 'f' }, sqrt: { n: 1, t: 'f' },
    'Serial.begin': { n: 1, t: 'void' }, 'Serial.print': { n: [1, 2], t: 'void' }, 'Serial.println': { n: [0, 1, 2], t: 'void' }
  };
  const UNSUPPORTED = { tone: 'tone() não existe: o besouro do kit é ativo, liga-o com digitalWrite', noTone: 'noTone() não existe: usa digitalWrite(pino, LOW)', Serial: 'usa Serial.print(...) ou Serial.println(...)' };

  function gen(items) {
    const funcs = {}, globals = {};
    for (const it of items) if (it.k === 'func') {
      if (funcs[it.name]) throw new CError(it.line, 'a função «' + it.name + '» está definida duas vezes');
      if (BUILTINS[it.name]) throw new CError(it.line, '«' + it.name + '» já existe; escolhe outro nome');
      funcs[it.name] = it;
    }
    if (!funcs.setup) throw new CError(0, 'falta a função «void setup()»');
    if (!funcs.loop) throw new CError(0, 'falta a função «void loop()»');

    let scopes = [], curFn = null, loopDepth = 0;
    const lookup = name => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i][name]) return scopes[i][name]; return globals[name] || null; };
    const declare = (name, type, line) => {
      const s = scopes.length ? scopes[scopes.length - 1] : globals;
      if (s[name]) throw new CError(line, 'a variável «' + name + '» já foi declarada');
      if (CONSTS[name] || BUILTINS[name] || funcs[name]) throw new CError(line, '«' + name + '» é um nome reservado');
      const js = 'v_' + name + (scopes.length ? '_' + (uid++) : '');
      s[name] = { type, js }; return s[name];
    };
    let uid = 0;
    const ln = l => '__ln=' + l + ';';
    const tick = '__tk();if(__s>=__B){__s=0;yield -1;}';

    function E(e) {           // devolve {c: código, t: tipo}
      switch (e.k) {
        case 'num': return { c: String(e.v), t: e.f ? 'f' : (Number.isInteger(e.v) && Math.abs(e.v) < 32768 ? 'i16' : 'i32') };
        case 'str': throw new CError(e.line, 'só se pode usar texto entre aspas dentro de Serial.print');
        case 'id': {
          if (CONSTS[e.name]) return { c: String(CONSTS[e.name][0]), t: CONSTS[e.name][1] };
          const v = lookup(e.name); if (!v) throw new CError(e.line, 'a variável «' + e.name + '» não foi declarada');
          return { c: v.js, t: v.type };
        }
        case 'assign': {
          const v = lookup(e.name); if (!v) throw new CError(e.line, 'a variável «' + e.name + '» não foi declarada');
          const r = E(e.e);
          let val;
          if (e.op === '=') val = r.c;
          else { const op = e.op.slice(0, -1); val = binCode(op, { c: v.js, t: v.type }, r, e.line).c; }
          return { c: '(' + v.js + '=' + wrapCode(v.type, val) + ')', t: v.type };
        }
        case 'inc': {
          const v = lookup(e.name); if (!v) throw new CError(e.line, 'a variável «' + e.name + '» não foi declarada');
          const d = e.op === '++' ? '+1' : '-1';
          if (e.pre) return { c: '(' + v.js + '=' + wrapCode(v.type, v.js + d) + ')', t: v.type };
          return { c: '((__t=' + v.js + '),(' + v.js + '=' + wrapCode(v.type, v.js + d) + '),__t)', t: v.type };
        }
        case 'cond': { const c = E(e.c), a = E(e.a), b = E(e.b); return { c: '(' + c.c + '?' + a.c + ':' + b.c + ')', t: isF(a.t) || isF(b.t) ? 'f' : a.t }; }
        case 'un': {
          const r = E(e.e);
          if (e.op === '!') return { c: '(' + r.c + '?0:1)', t: 'bool' };
          if (e.op === '~') { if (isF(r.t)) throw new CError(e.line, '~ não funciona com números decimais'); return { c: '(~' + r.c + ')', t: r.t }; }
          return { c: '(' + e.op + r.c + ')', t: r.t === 'bool' ? 'i16' : r.t };
        }
        case 'cast': { const r = E(e.e); return { c: wrapCode(e.ty, isF(e.ty) ? r.c : 'Math.trunc(' + r.c + ')'), t: e.ty }; }
        case 'bin': return binCode(e.op, E(e.a), E(e.b), e.line, e);
        case 'call': return call(e);
      }
      throw new CError(e.line, 'expressão inválida');
    }
    function binCode(op, a, b, line) {
      const f = isF(a.t) || isF(b.t);
      const t = f ? 'f' : (a.t === 'i32' || b.t === 'i32' || a.t === 'u32' || b.t === 'u32') ? 'i32' : 'i16';
      switch (op) {
        case '+': case '-': case '*': return { c: '(' + a.c + op + b.c + ')', t };
        case '/': return f ? { c: '__fdiv(' + a.c + ',' + b.c + ')', t } : { c: '__idiv(' + a.c + ',' + b.c + ')', t };
        case '%': if (f) throw new CError(line, '% só funciona com números inteiros'); return { c: '__imod(' + a.c + ',' + b.c + ')', t };
        case '==': case '!=': return { c: '((' + a.c + op + '=' + b.c + ')?1:0)', t: 'bool' };
        case '<': case '>': case '<=': case '>=': return { c: '((' + a.c + op + b.c + ')?1:0)', t: 'bool' };
        case '&&': return { c: '((' + a.c + ')&&(' + b.c + ')?1:0)', t: 'bool' };
        case '||': return { c: '((' + a.c + ')||(' + b.c + ')?1:0)', t: 'bool' };
        case '&': case '|': case '^': case '<<': case '>>':
          if (f) throw new CError(line, op + ' só funciona com números inteiros');
          return { c: '(' + a.c + op + b.c + ')', t: t === 'i16' && op === '<<' ? 'i32' : t };
      }
      throw new CError(line, 'operador desconhecido ' + op);
    }
    function call(e) {
      if (UNSUPPORTED[e.name]) throw new CError(e.line, UNSUPPORTED[e.name]);
      const B = BUILTINS[e.name];
      if (B) {
        const ns = Array.isArray(B.n) ? B.n : [B.n];
        if (!ns.includes(e.args.length)) throw new CError(e.line, e.name + '() precisa de ' + ns.join(' ou ') + ' argumento(s), recebeu ' + e.args.length);
        if (e.name.startsWith('Serial.print')) {
          const parts = e.args.map(a => a.k === 'str' ? { c: JSON.stringify(a.v), t: 'str' } : E(a));
          const nl = e.name === 'Serial.println' ? '"\\n"' : '""';
          if (!parts.length) return { c: '__io.print(' + nl + ')', t: 'void' };
          const fmt = parts[1] ? parts[1].c : 'null';
          return { c: '__io.print(__fmt(' + parts[0].c + ',' + JSON.stringify(parts[0].t) + ',' + fmt + ')+' + nl + ')', t: 'void' };
        }
        const A = e.args.map(E);
        const c = A.map(a => a.c);
        switch (e.name) {
          case 'delay': return { c: '(yield ' + c[0] + ')', t: 'void' };
          case 'delayMicroseconds': return { c: '(yield (' + c[0] + ')/1000)', t: 'void' };
          case 'abs': return { c: 'Math.abs(' + c[0] + ')', t: A[0].t };
          case 'min': case 'max': return { c: 'Math.' + e.name + '(' + c[0] + ',' + c[1] + ')', t: isF(A[0].t) || isF(A[1].t) ? 'f' : A[0].t };
          case 'constrain': return { c: 'Math.min(Math.max(' + c[0] + ',' + c[1] + '),' + c[2] + ')', t: A.some(a => isF(a.t)) ? 'f' : A[0].t };
          case 'random': return { c: '__io.random(' + c.join(',') + ')', t: 'i32' };
          case 'pow': return { c: 'Math.pow(' + c[0] + ',' + c[1] + ')', t: 'f' };
          case 'sqrt': return { c: '__sqrt(' + c[0] + ')', t: 'f' };
          case 'Serial.begin': return { c: '0', t: 'void' };
          default: return { c: '__io.' + e.name + '(' + c.join(',') + ')', t: B.t };
        }
      }
      const f = funcs[e.name];
      if (!f) throw new CError(e.line, 'a função «' + e.name + '» não existe');
      if (f.params.length !== e.args.length) throw new CError(e.line, e.name + '() precisa de ' + f.params.length + ' argumento(s), recebeu ' + e.args.length);
      const A = e.args.map((a, i) => wrapCode(f.params[i].type, E(a).c));
      return { c: '(yield* f_' + e.name + '(' + A.join(',') + '))', t: f.type };
    }

    function S(s) {
      switch (s.k) {
        case 'block': { scopes.push({}); const c = s.body.map(S).join('\n'); scopes.pop(); return '{' + c + '}'; }
        case 'empty': return ';';
        case 'expr': return ln(s.line) + E(s.e).c + ';';
        case 'var': return s.decls.map(d => {
          const init = d.init ? wrapCode(s.type, E(d.init).c) : '0';
          const v = declare(d.name, s.type, d.line);
          return ln(d.line) + 'let ' + v.js + '=' + init + ';';
        }).join('');
        case 'if': return ln(s.line) + 'if(' + E(s.c).c + '){' + S(s.a) + '}' + (s.b ? 'else{' + S(s.b) + '}' : '');
        case 'while': { loopDepth++; const b = S(s.body); loopDepth--; return ln(s.line) + 'while(' + E(s.c).c + '){' + tick + b + ln(s.line) + '}'; }
        case 'do': { loopDepth++; const b = S(s.body); loopDepth--; return 'do{' + tick + b + ln(s.line) + '}while(' + E(s.c).c + ');'; }
        case 'for': {
          scopes.push({});
          const init = s.init ? S(s.init) : '';
          const c = s.c ? E(s.c).c : '1', st = s.step ? E(s.step).c : '';
          loopDepth++; const b = S(s.body); loopDepth--;
          scopes.pop();
          return '{' + ln(s.line) + init + 'for(;' + c + ';' + st + '){' + tick + b + ln(s.line) + '}}';
        }
        case 'break': if (!loopDepth) throw new CError(s.line, 'break fora de um ciclo'); return 'break;';
        case 'continue': if (!loopDepth) throw new CError(s.line, 'continue fora de um ciclo'); return 'continue;';
        case 'return': {
          if (curFn.type === 'void') { if (s.e) throw new CError(s.line, 'uma função void não devolve valor'); return ln(s.line) + 'return 0;'; }
          if (!s.e) throw new CError(s.line, 'falta o valor a devolver');
          return ln(s.line) + 'return ' + wrapCode(curFn.type, E(s.e).c) + ';';
        }
      }
      throw new CError(s.line, 'instrução inválida');
    }

    let out = '';
    for (const it of items) {
      if (it.k === 'var') {
        for (const d of it.decls) {
          const init = d.init ? wrapCode(it.type, E(d.init).c) : '0';
          const v = declare(d.name, it.type, d.line);
          out += 'let ' + v.js + '=' + init + ';\n';
        }
      }
    }
    for (const it of items) {
      if (it.k !== 'func') continue;
      curFn = it; scopes = [{}];
      const ps = it.params.map(p => declare(p.name, p.type, it.line).js);
      if ((it.name === 'setup' || it.name === 'loop') && (it.params.length || it.type !== 'void')) throw new CError(it.line, it.name + ' tem de ser «void ' + it.name + '()»');
      const body = S(it.body);
      out += 'function* f_' + it.name + '(' + ps.join(',') + '){' + tick + body + 'return 0;}\n';
      scopes = [];
    }
    return out;
  }

  function compile(src) {
    const { toks } = lex(src);
    const items = parse(toks);
    const js = gen(items);
    return { js, src };
  }

  /* ---------------- Máquina virtual ---------------- */
  const HELPERS = `
function __w(v,bits,signed){ v=Math.trunc(v); if(!isFinite(v)) return 0; const m=Math.pow(2,bits); v=((v%m)+m)%m; if(signed&&v>=m/2) v-=m; return v; }
function __idiv(a,b){ if(b===0) throw new __RT('divisão por zero'); return Math.trunc(a/b); }
function __fdiv(a,b){ if(b===0) throw new __RT('divisão por zero'); return a/b; }
function __sqrt(a){ if(a<0) throw new __RT('raiz quadrada de um número negativo'); return Math.sqrt(a); }
function __imod(a,b){ if(b===0) throw new __RT('divisão por zero (resto)'); return Math.trunc(a)%Math.trunc(b); }
function __fmt(v,t,base){ if(t==='str') return v; if(t==='f') return Number(v).toFixed(base===null?2:base); if(base===16) return (v>>>0).toString(16).toUpperCase(); if(base===2) return (v>>>0).toString(2); return String(v); }
`;

  function createVM(prog, io) {
    const vm = {
      pins: {}, t: 0, wake: 0, state: 'setup', error: null, line: 0, steps: 0
    };
    PINS.forEach(p => vm.pins[p] = { mode: MODE.INPUT, level: 0, duty: null });
    const RT = function (msg) { this.msg = msg; };
    const checkPin = (p, what) => {
      p = Math.trunc(p);
      if (!PINS.includes(p)) throw new RT('o pino ' + p + ' não existe no bloco MCU (terminais: D2, D7, D8, D9, D10 e A0)');
      return p;
    };
    let seed = 12345;   // gerador congruente com aritmética de 32 bits (Math.imul), igual ao do firmware
    const snap = p => { const q = vm.pins[p]; return q.mode + ':' + q.level + ':' + q.duty; };
    const changed = (p, before) => { if (snap(p) !== before) vm.dirty = true; };
    const api = {
      pinMode(p, m) { p = checkPin(p); if (![0, 1, 2].includes(m)) throw new RT('modo inválido em pinMode (usa INPUT, OUTPUT ou INPUT_PULLUP)'); const s = vm.pins[p], b = snap(p); s.mode = m; if (m !== 1) { s.duty = null; s.level = m === 2 ? 1 : 0; } changed(p, b); return 0; },
      digitalWrite(p, v) {
        p = checkPin(p); const s = vm.pins[p], b = snap(p);
        if (p === 14) throw new RT('A0 é só entrada analógica no bloco MCU');
        s.duty = null;
        if (s.mode === MODE.OUTPUT) s.level = v ? 1 : 0;
        else { s.mode = v ? MODE.INPUT_PULLUP : MODE.INPUT; s.level = v ? 1 : 0; vm.warn = 'digitalWrite no pino ' + PIN_NAME(p) + ' sem pinMode(' + PIN_NAME(p) + ', OUTPUT): só liga o pull-up interno'; }
        changed(p, b);
        return 0;
      },
      digitalRead(p) { p = checkPin(p); const s = vm.pins[p]; if (s.mode === MODE.OUTPUT) return s.level; return io.digitalRead(p) ? 1 : 0; },
      analogRead(p) { p = Math.trunc(p); if (p === 0) p = 14; if (p !== 14) throw new RT('analogRead só funciona em A0'); return Math.max(0, Math.min(1023, Math.round(io.analogRead(14)))); },
      analogWrite(p, v) {
        p = checkPin(p); if (!PWM.includes(p)) throw new RT('analogWrite (PWM) só funciona em D9 e D10; ' + PIN_NAME(p) + ' não tem PWM');
        const s = vm.pins[p], b = snap(p); v = Math.max(0, Math.min(255, Math.trunc(v)));
        s.mode = MODE.OUTPUT; if (v === 0 || v === 255) { s.duty = null; s.level = v ? 1 : 0; } else { s.duty = v / 255; s.level = 1; }
        changed(p, b);
        return 0;
      },
      millis() { return Math.floor(vm.t * 1000) >>> 0; },
      micros() { return Math.floor(vm.t * 1e6) >>> 0; },
      map(x, a, b, c, d) { if (b === a) throw new RT('map com intervalo de entrada vazio'); return Math.trunc((x - a) * (d - c) / (b - a)) + c; },
      random(a, b) { if (b === undefined) { b = a; a = 0; } a = Math.trunc(a); b = Math.trunc(b); seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return b <= a ? a : a + seed % (b - a); },
      randomSeed(s) { seed = Math.trunc(s) & 0x7fffffff; return 0; },
      print(txt) { if (io.print) io.print(txt); return 0; }
    };
    const factory = new Function('__io', '__RT', '__state', HELPERS + `
let __ln=0, __s=0, __t=0; const __B=4000; function __tk(){ __s++; __state.steps++; __state.line=__ln; }
` + prog.js + `
return { setup: f_setup, loop: f_loop, line: () => __ln };`);
    const fns = factory(api, RT, vm);
    let gen = fns.setup();
    vm.run = function (tEnd) {
      if (vm.state === 'error' || vm.state === 'stopped') return;
      let guard = 0;
      while (vm.wake <= tEnd) {
        if (++guard > 100000) { vm.wake = tEnd + 1e-6; vm.lag = true; break; }   // o browser não acompanha: salta para o fim do intervalo
        vm.t = vm.wake;
        let r;
        try { r = gen.next(); }
        catch (e) {
          vm.state = 'error';
          vm.error = e instanceof RT ? 'Linha ' + fns.line() + ': ' + e.msg : (e instanceof RangeError) ? 'Linha ' + fns.line() + ': demasiadas chamadas encadeadas (recursão sem fim?)' : 'Erro interno: ' + (e && e.message);
          vm.line = fns.line(); return;
        }
        if (r.done) { if (vm.state === 'setup') vm.state = 'loop'; gen = fns.loop(); vm.wake = vm.t + 1e-6; }   // cada volta do loop() ≈ 1 µs
        else {
          const ms = Number(r.value);
          if (ms === -1) vm.wake = vm.t + 1e-3;          // ciclo ocupado: ~4000 instruções por ms de tempo simulado
          else vm.wake = vm.t + Math.max(0, ms) / 1000;
        }
        // Com um circuito à volta (io.sync), para quando um pino muda: o circuito é recalculado antes de o programa voltar a ler entradas
        if (io.sync && vm.dirty) { vm.dirty = false; break; }
      }
      vm.t = Math.max(vm.t, Math.min(tEnd, vm.wake));
    };
    vm.stop = () => { vm.state = 'stopped'; };
    vm.pinName = PIN_NAME;
    return vm;
  }

  // Árvore sintática (usada pelo compilador de bytecode, mcu/crietiva-bc.js)
  function parseSrc(src) { return parse(lex(src).toks); }

  root.CrietivaC = { compile, createVM, parseSrc, CError, PINS, PWM, MODE, PIN_NAME, TYPES, CONSTS, BUILTINS };
})(typeof window !== 'undefined' ? window : globalThis);
