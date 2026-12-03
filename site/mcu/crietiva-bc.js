/* criETiva BC — compilador do subconjunto de C para o bytecode do bloco MCU (firmware/).
 *
 * Uso:
 *   const bc = CrietivaBC.compile(src);   // Uint8Array; lança CrietivaC.CError com os mesmos erros do site
 *   CrietivaBC.disasm(bc)                 // texto, para depuração
 *
 * O programa passa primeiro por CrietivaC.compile (mesmas verificações e mensagens que no site) e só
 * depois é traduzido. O formato está descrito em firmware/PROTOCOLO.md e tem de bater certo com
 * firmware/src/vm.h (códigos de operação e de sistema).
 *
 * Valores na máquina: células de 32 bits (inteiro com sinal ou float IEEE 754 de 32 bits).
 * Os tipos são resolvidos aqui, em tempo de compilação, com as mesmas regras de crietiva-c.js.
 */
(function (root) {
  'use strict';
  const CC = root.CrietivaC;

  const VERSION = 1;
  const HEADER = 12;
  const MAX_SIZE = 8192;        // 8 KB de programa (no ATmega328P: flash 005E00h–007DFFh)

  const OP = {
    NOP: 0x00, PUSH8: 0x01, PUSH16: 0x02, PUSH32: 0x03, POP: 0x04, DUP: 0x05,
    LDG: 0x06, STG: 0x07, LDL: 0x08, STL: 0x09,
    ADD: 0x10, SUB: 0x11, MUL: 0x12, DIV: 0x13, MOD: 0x14, AND: 0x15, OR: 0x16, XOR: 0x17,
    SHL: 0x18, SHR: 0x19, NEG: 0x1A, BNOT: 0x1B, LNOT: 0x1C,
    EQ: 0x1D, NE: 0x1E, LT: 0x1F, GT: 0x20, LE: 0x21, GE: 0x22,
    FADD: 0x28, FSUB: 0x29, FMUL: 0x2A, FDIV: 0x2B, FNEG: 0x2C,
    FEQ: 0x2D, FNE: 0x2E, FLT: 0x2F, FGT: 0x30, FLE: 0x31, FGE: 0x32,
    I2F: 0x33, F2I: 0x34, FBOOL: 0x35,
    W8S: 0x38, W8U: 0x39, W16S: 0x3A, W16U: 0x3B, BOOL: 0x3C,
    JMP: 0x40, JZ: 0x41, JNZ: 0x42, CALL: 0x43, ENTER: 0x44, RET: 0x45, LINE: 0x46, PRINTS: 0x47,
    SYS: 0x50
  };
  const SYS = {
    pinMode: 1, digitalWrite: 2, digitalRead: 3, analogRead: 4, analogWrite: 5,
    delay: 6, delayMicroseconds: 7, millis: 8, micros: 9, map: 10, fmap: 11,
    random1: 12, random2: 13, randomSeed: 14, pow: 15, sqrt: 16,
    abs: 17, fabs: 18, min: 19, max: 20, fmin: 21, fmax: 22, constrain: 23, fconstrain: 24,
    printI: 25, printU: 26, printF: 27
  };
  const LEN = {};   // comprimento de cada instrução (para o desmontador)
  Object.values(OP).forEach(o => LEN[o] = 1);
  [OP.PUSH8, OP.LDG, OP.STG, OP.LDL, OP.STL, OP.ENTER, OP.SYS].forEach(o => LEN[o] = 2);
  [OP.PUSH16, OP.JMP, OP.JZ, OP.JNZ, OP.LINE].forEach(o => LEN[o] = 3);
  LEN[OP.PUSH32] = 5; LEN[OP.CALL] = 4;

  const isF = t => t === 'f';
  const f32 = new DataView(new ArrayBuffer(4));
  const fbits = v => { f32.setFloat32(0, v, true); return f32.getInt32(0, true); };

  function compile(src) {
    CC.compile(src);                      // valida: lança os mesmos erros (com linha) que o editor
    const items = CC.parseSrc(src);
    const CONSTS = CC.CONSTS;

    const code = [];
    const emit = (...b) => b.forEach(x => code.push(x & 0xFF));
    const u16 = v => emit(v & 0xFF, (v >> 8) & 0xFF);
    const here = () => code.length;
    const patch = (at, v) => { code[at] = v & 0xFF; code[at + 1] = (v >> 8) & 0xFF; };
    const jump = (op, target) => { emit(op); const at = here(); u16(target === undefined ? 0 : target); return at; };
    function pushInt(v) {
      v = v | 0;
      if (v >= -128 && v <= 127) emit(OP.PUSH8, v);
      else if (v >= -32768 && v <= 32767) { emit(OP.PUSH16); u16(v); }
      else { emit(OP.PUSH32, v, v >> 8, v >> 16, v >> 24); }
    }
    function pushNum(v, f) {
      if (f) { const b = fbits(v); emit(OP.PUSH32, b, b >> 8, b >> 16, b >> 24); }
      else pushInt(Number.isFinite(v) ? Math.trunc(v) % 4294967296 : 0);
    }
    function sys(name) { emit(OP.SYS, SYS[name]); }
    function line(l) { if (l) { emit(OP.LINE); u16(l); } }
    function printStr(s) {
      const b = new TextEncoder().encode(s);
      for (let i = 0; i < b.length; i += 255) {
        const part = b.slice(i, i + 255);
        emit(OP.PRINTS, part.length); part.forEach(x => emit(x));
      }
    }

    /* conversão do tipo de um valor no topo da pilha (wrapCode de crietiva-c.js) */
    function wrap(t) {
      const o = { bool: OP.BOOL, i16: OP.W16S, u16: OP.W16U, u8: OP.W8U, i8: OP.W8S }[t];
      if (o !== undefined) emit(o);
    }
    function coerce(from, to) {              // atribuição, argumento ou devolução: wrapCode(to, valor)
      if (to === 'void') return;
      if (isF(to)) { if (!isF(from)) emit(OP.I2F); return; }
      if (to === 'bool') { if (isF(from)) emit(OP.FBOOL); else emit(OP.BOOL); return; }
      if (isF(from)) emit(OP.F2I);
      wrap(to);
    }
    function toF(t) { if (!isF(t)) emit(OP.I2F); }
    function truth(t) { if (isF(t)) emit(OP.FBOOL); }   // deixa um valor que é 0 só quando é falso

    const calls = [];        // chamadas a funções do utilizador, para preencher os endereços no fim

    /* ---------- nomes ---------- */
    const funcs = {}, globals = {};
    let nGlobals = 0;
    for (const it of items) if (it.k === 'func') funcs[it.name] = it;
    let scopes = [], curFn = null, nLocals = 0, nParams = 0;
    const lookup = name => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i][name]) return scopes[i][name]; return globals[name] || null; };
    function declare(name, type) {
      if (scopes.length) {
        const v = { type, g: false, slot: nLocals++ };
        if (nLocals > 255) throw new CC.CError(0, 'demasiadas variáveis locais numa função (máximo 255)');
        scopes[scopes.length - 1][name] = v; return v;
      }
      const v = { type, g: true, slot: nGlobals++ };
      if (nGlobals > 255) throw new CC.CError(0, 'demasiadas variáveis globais (máximo 255)');
      globals[name] = v; return v;
    }
    const load = v => emit(v.g ? OP.LDG : OP.LDL, v.slot);
    const store = v => emit(v.g ? OP.STG : OP.STL, v.slot);

    /* ---------- expressões: deixam 1 valor na pilha e devolvem o tipo ---------- */
    function E(e) {
      const t = E0(e);
      if (t !== typeOf(e)) throw new CC.CError(e.line, 'erro interno do compilador de bytecode (tipo ' + t + ' ≠ ' + typeOf(e) + ')');
      return t;
    }
    function E0(e) {
      switch (e.k) {
        case 'num': pushNum(e.v, e.f); return e.f ? 'f' : (Number.isInteger(e.v) && Math.abs(e.v) < 32768 ? 'i16' : 'i32');
        case 'id': {
          if (CONSTS[e.name]) { pushInt(CONSTS[e.name][0]); return CONSTS[e.name][1]; }
          const v = lookup(e.name); load(v); return v.type;
        }
        case 'assign': {
          const v = lookup(e.name);
          let t;
          if (e.op === '=') t = E(e.e);
          else { load(v); t = binop(e.op.slice(0, -1), v.type, e.e); }
          coerce(t, v.type); emit(OP.DUP); store(v); return v.type;
        }
        case 'inc': {
          const v = lookup(e.name);
          load(v);
          if (!e.pre) emit(OP.DUP);
          if (isF(v.type)) { pushNum(1, true); emit(e.op === '++' ? OP.FADD : OP.FSUB); }
          else { emit(OP.PUSH8, 1, e.op === '++' ? OP.ADD : OP.SUB); wrap(v.type); }
          if (e.pre) emit(OP.DUP);
          store(v); return v.type;
        }
        case 'cond': {
          // o tipo do resultado só se sabe depois de ver os dois ramos: compila numa cópia para o descobrir
          const ta = typeOf(e.a), tb = typeOf(e.b), t = isF(ta) || isF(tb) ? 'f' : ta;
          truth(E(e.c)); const jz = jump(OP.JZ);
          const a = E(e.a); if (isF(t)) toF(a); const j = jump(OP.JMP);
          patch(jz, here()); const b = E(e.b); if (isF(t)) toF(b);
          patch(j, here()); return t;
        }
        case 'un': {
          const t = E(e.e);
          if (e.op === '!') { truth(t); emit(OP.LNOT); return 'bool'; }
          if (e.op === '~') { emit(OP.BNOT); return t; }
          if (e.op === '-') emit(isF(t) ? OP.FNEG : OP.NEG);
          return t === 'bool' ? 'i16' : t;
        }
        case 'cast': {
          const t = E(e.e);
          if (isF(e.ty)) { toF(t); return 'f'; }
          if (isF(t)) emit(OP.F2I);
          wrap(e.ty); return e.ty;
        }
        case 'bin': return binop(e.op, E(e.a), e.b);
        case 'call': return call(e);
      }
      throw new CC.CError(e.line, 'expressão inválida');
    }
    // tipo de uma expressão sem gerar código (as mesmas regras de E e de crietiva-c.js)
    const tipos = new Map();
    const COMPARA = ['==', '!=', '<', '>', '<=', '>='];
    function binTipo(op, ta, tb) {
      if (op === '&&' || op === '||' || COMPARA.includes(op)) return 'bool';
      if (isF(ta) || isF(tb)) return 'f';
      const t = (ta === 'i32' || tb === 'i32' || ta === 'u32' || tb === 'u32') ? 'i32' : 'i16';
      return op === '<<' && t === 'i16' ? 'i32' : t;
    }
    function typeOf(e) {
      if (tipos.has(e)) return tipos.get(e);
      let t;
      switch (e.k) {
        case 'num': t = e.f ? 'f' : (Number.isInteger(e.v) && Math.abs(e.v) < 32768 ? 'i16' : 'i32'); break;
        case 'id': t = CONSTS[e.name] ? CONSTS[e.name][1] : lookup(e.name).type; break;
        case 'assign': case 'inc': t = lookup(e.name).type; break;
        case 'cond': { const a = typeOf(e.a), b = typeOf(e.b); t = isF(a) || isF(b) ? 'f' : a; break; }
        case 'un': { const r = typeOf(e.e); t = e.op === '!' ? 'bool' : e.op === '~' ? r : (r === 'bool' ? 'i16' : r); break; }
        case 'cast': t = e.ty; break;
        case 'bin': t = binTipo(e.op, typeOf(e.a), typeOf(e.b)); break;
        case 'call': {
          const A = e.args, algumF = () => A.some(a => isF(typeOf(a)));
          const fixo = { pinMode: 'void', digitalWrite: 'void', digitalRead: 'i16', analogRead: 'i16', analogWrite: 'void', delay: 'void', delayMicroseconds: 'void', millis: 'u32', micros: 'u32', map: 'i32', random: 'i32', randomSeed: 'void', pow: 'f', sqrt: 'f', 'Serial.begin': 'void', 'Serial.print': 'void', 'Serial.println': 'void' };
          if (fixo[e.name]) t = fixo[e.name];
          else if (e.name === 'abs') t = typeOf(A[0]);
          else if (e.name === 'min' || e.name === 'max' || e.name === 'constrain') t = algumF() ? 'f' : typeOf(A[0]);
          else t = funcs[e.name].type;
          break;
        }
        default: throw new CC.CError(e.line, 'expressão inválida');
      }
      tipos.set(e, t); return t;
    }

    // operador binário: o operando esquerdo já está na pilha com o tipo ta; b é o operando direito
    function binop(op, ta, b) {
      if (op === '&&' || op === '||') {
        truth(ta);
        const j1 = jump(op === '&&' ? OP.JZ : OP.JNZ);
        truth(E(b));
        const j2 = jump(op === '&&' ? OP.JZ : OP.JNZ);
        pushInt(op === '&&' ? 1 : 0); const j3 = jump(OP.JMP);
        patch(j1, here()); patch(j2, here()); pushInt(op === '&&' ? 0 : 1);
        patch(j3, here()); return 'bool';
      }
      // o tipo do operando direito decide se o esquerdo passa a float: descobre-o antes de o gerar
      const tb0 = typeOf(b);
      const f = isF(ta) || isF(tb0);
      if (f) toF(ta);
      E(b);
      if (f) toF(tb0);
      const t = f ? 'f' : (ta === 'i32' || tb0 === 'i32' || ta === 'u32' || tb0 === 'u32') ? 'i32' : 'i16';
      const I = { '+': OP.ADD, '-': OP.SUB, '*': OP.MUL, '/': OP.DIV, '%': OP.MOD, '==': OP.EQ, '!=': OP.NE, '<': OP.LT, '>': OP.GT, '<=': OP.LE, '>=': OP.GE, '&': OP.AND, '|': OP.OR, '^': OP.XOR, '<<': OP.SHL, '>>': OP.SHR };
      const F = { '+': OP.FADD, '-': OP.FSUB, '*': OP.FMUL, '/': OP.FDIV, '==': OP.FEQ, '!=': OP.FNE, '<': OP.FLT, '>': OP.FGT, '<=': OP.FLE, '>=': OP.FGE };
      emit(f ? F[op] : I[op]);
      if (['==', '!=', '<', '>', '<=', '>='].includes(op)) return 'bool';
      if (op === '<<' && t === 'i16') return 'i32';
      return t;
    }
    // várias expressões; se alguma for float, todas passam a float
    function args(list, forceF) {
      const ts = list.map(typeOf), f = forceF || ts.some(isF);
      list.forEach(a => { const t = E(a); if (f) toF(t); });
      return f;
    }
    function argInt(a) { const t = E(a); if (isF(t)) emit(OP.F2I); }
    function call(e) {
      const A = e.args;
      switch (e.name) {
        case 'pinMode': argInt(A[0]); argInt(A[1]); sys('pinMode'); return 'void';
        case 'digitalWrite': argInt(A[0]); truth(E(A[1])); sys('digitalWrite'); return 'void';
        case 'digitalRead': argInt(A[0]); sys('digitalRead'); return 'i16';
        case 'analogRead': argInt(A[0]); sys('analogRead'); return 'i16';
        case 'analogWrite': argInt(A[0]); argInt(A[1]); sys('analogWrite'); return 'void';
        case 'delay': argInt(A[0]); sys('delay'); return 'void';
        case 'delayMicroseconds': argInt(A[0]); sys('delayMicroseconds'); return 'void';
        case 'millis': sys('millis'); return 'u32';
        case 'micros': sys('micros'); return 'u32';
        case 'map': sys(args(A) ? 'fmap' : 'map'); return 'i32';
        case 'random': A.forEach(argInt); sys(A.length === 1 ? 'random1' : 'random2'); return 'i32';
        case 'randomSeed': argInt(A[0]); sys('randomSeed'); return 'void';
        case 'pow': args(A, true); sys('pow'); return 'f';
        case 'sqrt': args(A, true); sys('sqrt'); return 'f';
        case 'abs': { const t = E(A[0]); sys(isF(t) ? 'fabs' : 'abs'); return t; }
        case 'min': case 'max': { const t0 = typeOf(A[0]); const f = args(A); sys((f ? 'f' : '') + e.name); return f ? 'f' : t0; }
        case 'constrain': { const t0 = typeOf(A[0]); const f = args(A); sys(f ? 'fconstrain' : 'constrain'); return f ? 'f' : t0; }
        case 'Serial.begin': pushInt(0); return 'void';
        case 'Serial.print': case 'Serial.println': {
          if (A.length) {
            if (A[0].k === 'str') printStr(A[0].v);
            else {
              const t = E(A[0]);
              if (A[1]) argInt(A[1]); else pushInt(-1);
              sys(isF(t) ? 'printF' : t === 'u32' ? 'printU' : 'printI'); emit(OP.POP);
            }
          }
          if (e.name === 'Serial.println') printStr('\n');
          pushInt(0); return 'void';
        }
      }
      const f = funcs[e.name];
      A.forEach((a, i) => coerce(E(a), f.params[i].type));
      emit(OP.CALL); calls.push({ at: here(), name: e.name }); u16(0); emit(A.length);
      return f.type;
    }

    /* ---------- instruções ---------- */
    let loops = [];          // [{breaks:[], conts:[]}]
    function discard(e) {    // expressão cujo valor não interessa
      E(e); emit(OP.POP);
    }
    function S(s) {
      switch (s.k) {
        case 'block': scopes.push({}); s.body.forEach(S); scopes.pop(); return;
        case 'empty': return;
        case 'expr': line(s.line); discard(s.e); return;
        case 'var': s.decls.forEach(d => {
          line(d.line);
          let t = 'i16';
          if (d.init) t = E(d.init); else pushInt(0);
          coerce(t, s.type);
          const v = declare(d.name, s.type); store(v);
        }); return;
        case 'if': {
          line(s.line); truth(E(s.c)); const jz = jump(OP.JZ);
          S(s.a);
          if (s.b) { const j = jump(OP.JMP); patch(jz, here()); S(s.b); patch(j, here()); }
          else patch(jz, here());
          return;
        }
        case 'while': {
          const top = here(); line(s.line); truth(E(s.c)); const jz = jump(OP.JZ);
          loops.push({ breaks: [], conts: [] }); S(s.body); const L = loops.pop();
          L.conts.forEach(a => patch(a, top));
          jump(OP.JMP, top); patch(jz, here()); L.breaks.forEach(a => patch(a, here()));
          return;
        }
        case 'do': {
          const top = here();
          loops.push({ breaks: [], conts: [] }); S(s.body); const L = loops.pop();
          L.conts.forEach(a => patch(a, here()));
          line(s.line); truth(E(s.c)); jump(OP.JNZ, top);
          L.breaks.forEach(a => patch(a, here()));
          return;
        }
        case 'for': {
          scopes.push({});
          line(s.line);
          if (s.init) S(s.init);
          const top = here();
          let jz = null;
          if (s.c) { line(s.line); truth(E(s.c)); jz = jump(OP.JZ); }
          loops.push({ breaks: [], conts: [] }); S(s.body); const L = loops.pop();
          L.conts.forEach(a => patch(a, here()));
          line(s.line);
          if (s.step) discard(s.step);
          jump(OP.JMP, top);
          if (jz !== null) patch(jz, here());
          L.breaks.forEach(a => patch(a, here()));
          scopes.pop();
          return;
        }
        case 'break': loops[loops.length - 1].breaks.push(jump(OP.JMP)); return;
        case 'continue': loops[loops.length - 1].conts.push(jump(OP.JMP)); return;
        case 'return': {
          line(s.line);
          if (curFn.type === 'void' || !s.e) pushInt(0);
          else coerce(E(s.e), curFn.type);
          emit(OP.RET); return;
        }
      }
      throw new CC.CError(s.line, 'instrução inválida');
    }

    /* ---------- programa ---------- */
    for (let i = 0; i < HEADER; i++) emit(0);
    // arranque: variáveis globais, setup() uma vez, loop() para sempre
    scopes = [];
    for (const it of items) if (it.k === 'var') {
      for (const d of it.decls) {
        let t = 'i16';
        if (d.init) { line(d.line); t = E(d.init); } else pushInt(0);
        coerce(t, it.type);
        store(declare(d.name, it.type));
      }
    }
    emit(OP.CALL); calls.push({ at: here(), name: 'setup' }); u16(0); emit(0); emit(OP.POP);
    const loopTop = here();
    emit(OP.CALL); calls.push({ at: here(), name: 'loop' }); u16(0); emit(0); emit(OP.POP);
    jump(OP.JMP, loopTop);

    const addr = {};
    for (const it of items) {
      if (it.k !== 'func') continue;
      curFn = it; addr[it.name] = here();
      scopes = [{}]; nLocals = 0; loops = [];
      it.params.forEach(p => declare(p.name, p.type));
      nParams = it.params.length;
      emit(OP.ENTER); const enterAt = here(); emit(0);
      S(it.body);
      pushInt(0); emit(OP.RET);
      code[enterAt] = nLocals - nParams;     // variáveis locais além dos parâmetros
      scopes = [];
    }
    calls.forEach(c => patch(c.at, addr[c.name]));

    if (code.length > MAX_SIZE) throw new CC.CError(0, 'o programa ocupa ' + code.length + ' bytes e o bloco só tem ' + MAX_SIZE + ' (8 KB)');
    // cabeçalho
    code[0] = 0x63; code[1] = 0x45; code[2] = 0x54; code[3] = VERSION;     // "cET" + versão
    patch(4, code.length);
    patch(6, nGlobals);
    patch(8, HEADER);                 // ponto de entrada
    patch(10, 0);                     // reservado
    return Uint8Array.from(code);
  }

  /* ---------- desmontador (depuração) ---------- */
  function disasm(bc) {
    const names = {}; Object.entries(OP).forEach(([k, v]) => names[v] = k);
    const sysn = {}; Object.entries(SYS).forEach(([k, v]) => sysn[v] = k);
    const dv = new DataView(bc.buffer, bc.byteOffset, bc.byteLength);
    const out = ['; ' + String.fromCharCode(bc[0], bc[1], bc[2]) + ' v' + bc[3] + ', ' + dv.getUint16(4, true) + ' bytes, ' + dv.getUint16(6, true) + ' globais'];
    let pc = HEADER;
    while (pc < bc.length) {
      const op = bc[pc]; let s = String(pc).padStart(5) + '  ' + (names[op] || '??' + op.toString(16));
      if (op === OP.PRINTS) { const n = bc[pc + 1]; s += ' ' + JSON.stringify(new TextDecoder().decode(bc.slice(pc + 2, pc + 2 + n))); pc += 2 + n; out.push(s); continue; }
      const len = LEN[op] || 1;
      if (op === OP.PUSH8) s += ' ' + dv.getInt8(pc + 1);
      else if (op === OP.PUSH16) s += ' ' + dv.getInt16(pc + 1, true);
      else if (op === OP.PUSH32) s += ' ' + dv.getInt32(pc + 1, true) + ' (' + dv.getFloat32(pc + 1, true) + 'f)';
      else if (op === OP.SYS) s += ' ' + sysn[bc[pc + 1]];
      else if (op === OP.CALL) s += ' ' + dv.getUint16(pc + 1, true) + ', ' + bc[pc + 3];
      else if (len === 3) s += ' ' + dv.getUint16(pc + 1, true);
      else if (len === 2) s += ' ' + bc[pc + 1];
      out.push(s); pc += len;
    }
    return out.join('\n');
  }

  /* ---------- CRC-16/CCITT-FALSE (poli 0x1021, início 0xFFFF), igual a firmware/src/proto.c ---------- */
  function crc16(bytes, crc = 0xFFFF) {
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  }

  root.CrietivaBC = { compile, disasm, crc16, OP, SYS, VERSION, HEADER, MAX_SIZE };
})(typeof window !== 'undefined' ? window : globalThis);
