/* Blocos do bloco MCU criETiva (Kit 3) e gerador de C (o mesmo subconjunto que o Kit 4 usa em texto).
 * Depende de Blockly 11 (vendor/blockly). Expõe window.CrietivaBlocos = {toolbox, gerarC, exemplos}.
 */
(function () {
  'use strict';
  const B = Blockly;

  const COR = { prog: '#2f8a62', pinos: '#c43c3c', tempo: '#c9a915', monitor: '#5b6b7a' };
  const PINOS_SAIDA = [['D7', '7'], ['D8', '8'], ['D9', '9'], ['D10', '10'], ['D2', '2']];
  const PINOS_PWM = [['D9', '9'], ['D10', '10']];
  const PINOS_ENTRADA = [['D2', '2'], ['D7', '7'], ['D8', '8'], ['D9', '9'], ['D10', '10']];

  B.common.defineBlocksWithJsonArray([
    {
      type: 'crietiva_programa',
      message0: 'quando o bloco liga %1 %2',
      args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'SETUP' }],
      message1: 'repetir para sempre %1 %2',
      args1: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'LOOP' }],
      colour: COR.prog,
      tooltip: 'O programa do bloco microcontrolador: o que está em cima corre uma vez quando liga (setup); o que está em baixo repete-se sem parar (loop).'
    },
    {
      type: 'crietiva_escrever',
      message0: 'pôr %1 a %2',
      args0: [
        { type: 'field_dropdown', name: 'PIN', options: PINOS_SAIDA },
        { type: 'field_dropdown', name: 'NIVEL', options: [['ligado', 'HIGH'], ['desligado', 'LOW']] }
      ],
      previousStatement: null, nextStatement: null, colour: COR.pinos,
      tooltip: 'Liga (5 V) ou desliga (0 V) uma saída do bloco MCU. Em C: digitalWrite(pino, HIGH ou LOW).'
    },
    {
      type: 'crietiva_pwm',
      message0: 'brilho de %1 = %2 (0 a 255)',
      args0: [{ type: 'field_dropdown', name: 'PIN', options: PINOS_PWM }, { type: 'input_value', name: 'VALOR', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: COR.pinos,
      tooltip: 'Liga e desliga o pino muito depressa (PWM) para controlar o brilho de um LED. Só D9 e D10 têm PWM. Em C: analogWrite(pino, valor).'
    },
    {
      type: 'crietiva_botao',
      message0: 'botão em %1 carregado',
      args0: [{ type: 'field_dropdown', name: 'PIN', options: PINOS_ENTRADA }],
      output: 'Boolean', colour: COR.pinos,
      tooltip: 'Verdadeiro enquanto o botão ligado entre este pino e GND estiver carregado. Usa o pull-up interno: em C, pinMode(pino, INPUT_PULLUP) e digitalRead(pino) == LOW.'
    },
    {
      type: 'crietiva_ler',
      message0: 'ler %1 (0 ou 1)',
      args0: [{ type: 'field_dropdown', name: 'PIN', options: PINOS_ENTRADA }],
      output: 'Number', colour: COR.pinos,
      tooltip: 'Lê uma entrada digital: 1 se tiver tensão (mais de 2,5 V), 0 se não tiver. Em C: digitalRead(pino).'
    },
    {
      type: 'crietiva_a0',
      message0: 'ler A0 (0 a 1023)',
      output: 'Number', colour: COR.pinos,
      tooltip: 'Mede a tensão em A0: 0 V dá 0 e 5 V dá 1023. Em C: analogRead(A0).'
    },
    {
      type: 'crietiva_esperar',
      message0: 'esperar %1 milissegundos',
      args0: [{ type: 'input_value', name: 'MS', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: COR.tempo,
      tooltip: '1000 milissegundos = 1 segundo. Em C: delay(ms).'
    },
    {
      type: 'crietiva_esperar_s',
      message0: 'esperar %1 segundos',
      args0: [{ type: 'input_value', name: 'S', check: 'Number' }],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: COR.tempo,
      tooltip: 'Para o programa durante este tempo. Em C: delay(segundos * 1000).'
    },
    {
      type: 'crietiva_millis',
      message0: 'tempo desde que ligou (ms)',
      output: 'Number', colour: COR.tempo,
      tooltip: 'Milissegundos desde que o bloco ligou. Em C: millis().'
    },
    {
      type: 'crietiva_map',
      message0: 'converter %1 de 0…%2 para 0…%3',
      args0: [{ type: 'input_value', name: 'X', check: 'Number' }, { type: 'field_number', name: 'DE', value: 1023, min: 1 }, { type: 'field_number', name: 'PARA', value: 255 }],
      inputsInline: true, output: 'Number', colour: '%{BKY_MATH_HUE}',
      tooltip: 'Regra de três simples: por exemplo, 0…1023 do A0 para 0…255 do brilho. Em C: map(x, 0, de, 0, para).'
    },
    {
      type: 'crietiva_mostrar',
      message0: 'mostrar %1',
      args0: [{ type: 'input_value', name: 'X' }],
      previousStatement: null, nextStatement: null, colour: COR.monitor,
      tooltip: 'Escreve um número ou um texto no monitor série. Em C: Serial.println(...).'
    }
  ]);

  /* ---------------- Gerador de C ---------------- */
  const Gen = B.CodeGenerator || B.Generator;
  const C = new Gen('C');
  C.INDENT = '  ';
  C.isInitialized = true;
  const O = { ATOMIC: 0, POSTFIX: 1, UNARY: 2, MULT: 3, ADD: 4, REL: 6, EQ: 7, AND: 11, OR: 12, COND: 13, ASSIGN: 14, NONE: 99 };
  C.ORDER_ATOMIC = O.ATOMIC; C.ORDER_NONE = O.NONE;
  C.scrub_ = function (block, code, thisOnly) {
    const next = block.nextConnection && block.nextConnection.targetBlock();
    return code + (thisOnly ? '' : this.blockToCode(next));
  };
  C.scrubNakedValue = line => line + ';\n';

  let ctx = null;   // contexto da geração: pinos usados, nomes de variáveis, avisos
  const usePin = (pin, mode) => { const m = ctx.pins[pin]; if (m && m !== mode) ctx.avisos.add('O pino D' + pin + ' é usado como saída e como entrada ao mesmo tempo.'); if (!m || mode === 'OUTPUT') ctx.pins[pin] = mode; };

  const RESERVADAS = new Set(('auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool boolean byte true false HIGH LOW INPUT OUTPUT INPUT_PULLUP A0 setup loop pinMode digitalWrite digitalRead analogRead analogWrite delay delayMicroseconds millis micros map constrain min max abs random randomSeed pow sqrt Serial word').split(' '));
  function nomeVar(id) {
    if (ctx.vars[id]) return ctx.vars[id];
    const v = ctx.ws.getVariableById(id);
    let n = (v ? v.name : 'x').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
    if (/^[0-9]/.test(n)) n = 'v_' + n;
    if (RESERVADAS.has(n)) n += '_';
    let m = n, k = 2; const usados = new Set(Object.values(ctx.vars));
    while (usados.has(m)) m = n + '_' + (k++);
    ctx.vars[id] = m; return m;
  }
  const val = (b, name, ord, def) => C.valueToCode(b, name, ord) || def;
  const num = s => { const x = Number(s); return Number.isFinite(x) ? String(x) : '0'; };

  const F = C.forBlock;
  F.crietiva_escrever = b => { const p = b.getFieldValue('PIN'); usePin(p, 'OUTPUT'); return 'digitalWrite(' + p + ', ' + b.getFieldValue('NIVEL') + ');\n'; };
  F.crietiva_pwm = b => { const p = b.getFieldValue('PIN'); usePin(p, 'OUTPUT'); return 'analogWrite(' + p + ', ' + val(b, 'VALOR', O.NONE, '0') + ');\n'; };
  F.crietiva_botao = b => { const p = b.getFieldValue('PIN'); usePin(p, 'INPUT_PULLUP'); return ['digitalRead(' + p + ') == LOW', O.EQ]; };
  F.crietiva_ler = b => { const p = b.getFieldValue('PIN'); usePin(p, 'INPUT'); return ['digitalRead(' + p + ')', O.POSTFIX]; };
  F.crietiva_a0 = () => ['analogRead(A0)', O.POSTFIX];
  F.crietiva_esperar = b => 'delay(' + val(b, 'MS', O.NONE, '0') + ');\n';
  F.crietiva_esperar_s = b => 'delay(' + val(b, 'S', O.MULT, '0') + ' * 1000);\n';
  F.crietiva_millis = () => ['millis()', O.POSTFIX];
  F.crietiva_map = b => ['map(' + val(b, 'X', O.NONE, '0') + ', 0, ' + num(b.getFieldValue('DE')) + ', 0, ' + num(b.getFieldValue('PARA')) + ')', O.POSTFIX];
  F.crietiva_mostrar = b => {
    ctx.serial = true;
    const t = b.getInputTargetBlock('X');
    if (t && t.type === 'text') return 'Serial.println(' + JSON.stringify(t.getFieldValue('TEXT')) + ');\n';
    return 'Serial.println(' + val(b, 'X', O.NONE, '""') + ');\n';
  };
  F.text = b => { ctx.avisos.add('Os textos só podem ir dentro do bloco «mostrar».'); return [JSON.stringify(b.getFieldValue('TEXT')), O.ATOMIC]; };

  F.controls_if = b => {
    let code = '', n = 0;
    do {
      const cond = val(b, 'IF' + n, O.NONE, 'false');
      code += (n ? ' else ' : '') + 'if (' + cond + ') {\n' + C.statementToCode(b, 'DO' + n) + '}';
      n++;
    } while (b.getInput('IF' + n));
    if (b.getInput('ELSE')) code += ' else {\n' + C.statementToCode(b, 'ELSE') + '}';
    return code + '\n';
  };
  F.controls_repeat_ext = b => {
    const i = 'i' + (++ctx.ciclo);
    return 'for (int ' + i + ' = 0; ' + i + ' < ' + val(b, 'TIMES', O.REL, '0') + '; ' + i + '++) {\n' + C.statementToCode(b, 'DO') + '}\n';
  };
  F.controls_repeat = b => {
    const i = 'i' + (++ctx.ciclo);
    return 'for (int ' + i + ' = 0; ' + i + ' < ' + num(b.getFieldValue('TIMES')) + '; ' + i + '++) {\n' + C.statementToCode(b, 'DO') + '}\n';
  };
  F.controls_whileUntil = b => {
    const until = b.getFieldValue('MODE') === 'UNTIL';
    let c = val(b, 'BOOL', until ? O.UNARY : O.NONE, 'false');
    if (until) c = '!' + c;
    return 'while (' + c + ') {\n' + C.statementToCode(b, 'DO') + '}\n';
  };
  F.controls_for = b => {
    const v = nomeVar(b.getFieldValue('VAR'));
    const a = val(b, 'FROM', O.ASSIGN, '0'), z = val(b, 'TO', O.REL, '0'), d = val(b, 'BY', O.ASSIGN, '1');
    const desce = /^-/.test(d);
    return 'for (' + v + ' = ' + a + '; ' + v + (desce ? ' >= ' : ' <= ') + z + '; ' + v + ' += ' + d + ') {\n' + C.statementToCode(b, 'DO') + '}\n';
  };
  F.controls_flow_statements = b => (b.getFieldValue('FLOW') === 'BREAK' ? 'break;\n' : 'continue;\n');
  F.logic_compare = b => {
    const op = { EQ: '==', NEQ: '!=', LT: '<', LTE: '<=', GT: '>', GTE: '>=' }[b.getFieldValue('OP')];
    const ord = (op === '==' || op === '!=') ? O.EQ : O.REL;
    return [val(b, 'A', ord, '0') + ' ' + op + ' ' + val(b, 'B', ord, '0'), ord];
  };
  F.logic_operation = b => {
    const and = b.getFieldValue('OP') === 'AND', ord = and ? O.AND : O.OR;
    return [val(b, 'A', ord, and ? 'true' : 'false') + (and ? ' && ' : ' || ') + val(b, 'B', ord, and ? 'true' : 'false'), ord];
  };
  F.logic_negate = b => ['!' + val(b, 'BOOL', O.UNARY, 'true'), O.UNARY];
  F.logic_boolean = b => [b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false', O.ATOMIC];
  F.math_number = b => { const x = Number(b.getFieldValue('NUM')); return [String(x), x < 0 ? O.UNARY : O.ATOMIC]; };
  F.math_arithmetic = b => {
    const op = b.getFieldValue('OP');
    if (op === 'POWER') return ['pow(' + val(b, 'A', O.NONE, '0') + ', ' + val(b, 'B', O.NONE, '0') + ')', O.POSTFIX];
    const [s, ord] = { ADD: [' + ', O.ADD], MINUS: [' - ', O.ADD], MULTIPLY: [' * ', O.MULT], DIVIDE: [' / ', O.MULT] }[op];
    return [val(b, 'A', ord, '0') + s + val(b, 'B', ord - 0.5, '0'), ord];   // ord − 0,5: a − (b − c) mantém os parênteses
  };
  F.math_modulo = b => [val(b, 'DIVIDEND', O.MULT, '0') + ' % ' + val(b, 'DIVISOR', O.MULT - 0.5, '1'), O.MULT];
  F.math_random_int = b => ['random(' + val(b, 'FROM', O.NONE, '0') + ', ' + val(b, 'TO', O.ADD, '0') + ' + 1)', O.POSTFIX];
  F.math_constrain = b => ['constrain(' + val(b, 'VALUE', O.NONE, '0') + ', ' + val(b, 'LOW', O.NONE, '0') + ', ' + val(b, 'HIGH', O.NONE, '0') + ')', O.POSTFIX];
  F.variables_get = b => [nomeVar(b.getFieldValue('VAR')), O.ATOMIC];
  F.variables_set = b => nomeVar(b.getFieldValue('VAR')) + ' = ' + val(b, 'VALUE', O.ASSIGN, '0') + ';\n';
  F.math_change = b => nomeVar(b.getFieldValue('VAR')) + ' += ' + val(b, 'DELTA', O.ASSIGN, '1') + ';\n';

  /* Gera o programa completo em C a partir do espaço de trabalho */
  function gerarC(ws) {
    ctx = { ws, pins: {}, vars: {}, avisos: new Set(), serial: false, ciclo: 0 };
    const tops = ws.getTopBlocks(true);
    const prog = tops.find(b => b.type === 'crietiva_programa');
    let setup = '', loop = '';
    if (prog) { setup = C.statementToCode(prog, 'SETUP'); loop = C.statementToCode(prog, 'LOOP'); }
    else ctx.avisos.add('Falta o bloco «quando o bloco liga / repetir para sempre».');
    const soltos = tops.filter(b => b !== prog && !b.isShadow()).length;
    if (soltos) ctx.avisos.add(soltos === 1 ? 'Há 1 bloco solto que não entra no programa.' : 'Há ' + soltos + ' blocos soltos que não entram no programa.');
    ws.getAllVariables().forEach(v => nomeVar(v.getId()));
    let cab = '// Programa gerado pelos blocos (Puzzle Circuits · criETiva)\n';
    const vars = Object.values(ctx.vars);
    if (vars.length) cab += '\n' + vars.map(n => 'long ' + n + ' = 0;').join('\n') + '\n';
    const pm = Object.keys(ctx.pins).sort((a, b) => a - b).map(p => C.INDENT + 'pinMode(' + p + ', ' + ctx.pins[p] + ');\n').join('');
    const ser = ctx.serial ? C.INDENT + 'Serial.begin(9600);\n' : '';
    const code = cab + '\nvoid setup() {\n' + ser + pm + setup + '}\n\nvoid loop() {\n' + loop + '}\n';
    return { code, avisos: [...ctx.avisos] };
  }

  /* ---------------- Caixa de ferramentas ---------------- */
  const n = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const toolbox = {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: 'Pinos', colour: COR.pinos, contents: [
        { kind: 'block', type: 'crietiva_escrever' },
        { kind: 'block', type: 'crietiva_pwm', inputs: { VALOR: n(128) } },
        { kind: 'block', type: 'crietiva_botao' },
        { kind: 'block', type: 'crietiva_a0' },
        { kind: 'block', type: 'crietiva_ler' }
      ] },
      { kind: 'category', name: 'Tempo', colour: COR.tempo, contents: [
        { kind: 'block', type: 'crietiva_esperar', inputs: { MS: n(500) } },
        { kind: 'block', type: 'crietiva_esperar_s', inputs: { S: n(1) } },
        { kind: 'block', type: 'crietiva_millis' }
      ] },
      { kind: 'category', name: 'Controlo', categorystyle: 'loop_category', contents: [
        { kind: 'block', type: 'controls_if' },
        { kind: 'block', type: 'controls_if', extraState: { hasElse: true } },
        { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: n(3) } },
        { kind: 'block', type: 'controls_whileUntil' },
        { kind: 'block', type: 'controls_for', inputs: { FROM: n(1), TO: n(10), BY: n(1) } },
        { kind: 'block', type: 'controls_flow_statements' }
      ] },
      { kind: 'category', name: 'Lógica', categorystyle: 'logic_category', contents: [
        { kind: 'block', type: 'logic_compare' },
        { kind: 'block', type: 'logic_operation' },
        { kind: 'block', type: 'logic_negate' },
        { kind: 'block', type: 'logic_boolean' }
      ] },
      { kind: 'category', name: 'Números', categorystyle: 'math_category', contents: [
        { kind: 'block', type: 'math_number', fields: { NUM: 0 } },
        { kind: 'block', type: 'math_arithmetic', inputs: { A: n(1), B: n(1) } },
        { kind: 'block', type: 'math_modulo', inputs: { DIVIDEND: n(10), DIVISOR: n(3) } },
        { kind: 'block', type: 'crietiva_map', inputs: { X: { block: { type: 'crietiva_a0' } } } },
        { kind: 'block', type: 'math_constrain', inputs: { VALUE: n(50), LOW: n(0), HIGH: n(255) } },
        { kind: 'block', type: 'math_random_int', inputs: { FROM: n(1), TO: n(6) } }
      ] },
      { kind: 'category', name: 'Variáveis', categorystyle: 'variable_category', custom: 'VARIABLE' },
      { kind: 'category', name: 'Monitor', colour: COR.monitor, contents: [
        { kind: 'block', type: 'crietiva_mostrar', inputs: { X: { block: { type: 'text', fields: { TEXT: 'Olá!' } } } } },
        { kind: 'block', type: 'crietiva_mostrar', inputs: { X: { block: { type: 'crietiva_a0' } } } },
        { kind: 'block', type: 'text', fields: { TEXT: '' } }
      ] }
    ]
  };

  /* ---------------- Exemplos (blocos e C) ---------------- */
  const num_ = v => ({ block: { type: 'math_number', fields: { NUM: v } } });
  const sh = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
  const esc = (pin, nivel) => ({ type: 'crietiva_escrever', fields: { PIN: String(pin), NIVEL: nivel } });
  const esp = ms => ({ type: 'crietiva_esperar', inputs: { MS: sh(ms) } });
  function seq(...bs) { bs = bs.filter(Boolean); for (let i = 0; i < bs.length - 1; i++) bs[i].next = { block: bs[i + 1] }; return bs[0]; }
  function programa(setup, loop, variables) {
    const inputs = {}; if (setup) inputs.SETUP = { block: setup }; if (loop) inputs.LOOP = { block: loop };
    const st = { blocks: { languageVersion: 0, blocks: [{ type: 'crietiva_programa', x: 24, y: 24, deletable: false, inputs }] } };
    if (variables) st.variables = variables;
    return st;
  }
  const se = (cond, entao, senao) => {
    const b = { type: 'controls_if', inputs: { IF0: { block: cond }, DO0: { block: entao } } };
    if (senao) { b.extraState = { hasElse: true }; b.inputs.ELSE = { block: senao }; }
    return b;
  };
  const botao = { type: 'crietiva_botao', fields: { PIN: '2' } };

  const exemplos = {
    pisca: {
      nome: 'Pisca um LED (D7)',
      blocos: () => programa(null, seq(esc(7, 'HIGH'), esp(500), esc(7, 'LOW'), esp(500))),
      c: `// Pisca um LED ligado ao D7: meio segundo ligado, meio segundo desligado
void setup() {
  pinMode(7, OUTPUT);
}

void loop() {
  digitalWrite(7, HIGH);
  delay(500);
  digitalWrite(7, LOW);
  delay(500);
}
`
    },
    semaforo: {
      nome: 'Semáforo com botão de peão (D10, D9, D8, D2)',
      blocos: () => programa(seq(esc(8, 'HIGH')), seq(se(botao, seq(esc(8, 'LOW'), esc(9, 'HIGH'), esp(2000), esc(9, 'LOW'), esc(10, 'HIGH'), esp(5000), esc(10, 'LOW'), esc(8, 'HIGH'))))),
      c: `// Semáforo: vermelho em D10, amarelo em D9, verde em D8, botão do peão entre D2 e GND
const int VERMELHO = 10;
const int AMARELO = 9;
const int VERDE = 8;
const int BOTAO = 2;

void setup() {
  pinMode(VERMELHO, OUTPUT);
  pinMode(AMARELO, OUTPUT);
  pinMode(VERDE, OUTPUT);
  pinMode(BOTAO, INPUT_PULLUP);   // carregado = LOW
  digitalWrite(VERDE, HIGH);
}

void loop() {
  if (digitalRead(BOTAO) == LOW) {
    digitalWrite(VERDE, LOW);
    digitalWrite(AMARELO, HIGH);
    delay(2000);
    digitalWrite(AMARELO, LOW);
    digitalWrite(VERMELHO, HIGH);
    delay(5000);
    digitalWrite(VERMELHO, LOW);
    digitalWrite(VERDE, HIGH);
  }
}
`
    },
    botao: {
      nome: 'Botão acende o LED (D2 → D7)',
      blocos: () => programa(null, se({ type: 'crietiva_botao', fields: { PIN: '2' } }, esc(7, 'HIGH'), esc(7, 'LOW'))),
      c: `// Enquanto o botão (entre D2 e GND) estiver carregado, o LED em D7 acende
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(7, OUTPUT);
}

void loop() {
  if (digitalRead(2) == LOW) {
    digitalWrite(7, HIGH);
  } else {
    digitalWrite(7, LOW);
  }
}
`
    },
    noturna: {
      nome: 'Luz noturna (LDR em A0 → LED em D7)',
      blocos: () => programa(null, seq(se({ type: 'logic_compare', fields: { OP: 'LT' }, inputs: { A: { block: { type: 'crietiva_a0' } }, B: num_(512) } }, esc(7, 'HIGH'), esc(7, 'LOW')), esp(100))),
      c: `// Acende o LED em D7 quando a tensão em A0 desce abaixo de metade (512 de 1023).
// Com o LDR na parte de baixo do divisor, menos luz = menos tensão em A0.
const int LIMIAR = 512;

void setup() {
  pinMode(7, OUTPUT);
}

void loop() {
  int luz = analogRead(A0);
  if (luz < LIMIAR) {
    digitalWrite(7, HIGH);
  } else {
    digitalWrite(7, LOW);
  }
  delay(100);
}
`
    },
    brilho: {
      nome: 'Potenciómetro controla o brilho (A0 → D9)',
      blocos: () => programa(null, seq({ type: 'crietiva_pwm', fields: { PIN: '9' }, inputs: { VALOR: { block: { type: 'crietiva_map', fields: { DE: 1023, PARA: 255 }, inputs: { X: { block: { type: 'crietiva_a0' } } } } } } }, esp(20))),
      c: `// O potenciómetro em A0 (0 a 1023) controla o brilho do LED em D9 (PWM, 0 a 255)
void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  int valor = analogRead(A0);
  int brilho = map(valor, 0, 1023, 0, 255);
  analogWrite(9, brilho);
  delay(20);
}
`
    },
    contador: {
      nome: 'Contador no monitor série',
      blocos: () => programa(
        { type: 'variables_set', fields: { VAR: { id: 'vcont' } }, inputs: { VALUE: num_(0) } },
        seq({ type: 'crietiva_mostrar', inputs: { X: { block: { type: 'variables_get', fields: { VAR: { id: 'vcont' } } } } } },
          { type: 'math_change', fields: { VAR: { id: 'vcont' } }, inputs: { DELTA: sh(1) } }, esp(1000)),
        [{ name: 'contador', id: 'vcont' }]),
      c: `// Conta os segundos e escreve-os no monitor série
int contador = 0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.print("Passaram ");
  Serial.print(contador);
  Serial.println(" s");
  contador++;
  delay(1000);
}
`
    }
  };

  window.CrietivaBlocos = { toolbox, gerarC, exemplos, programaVazio: () => programa(null, null) };
})();
