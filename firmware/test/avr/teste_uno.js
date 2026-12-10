#!/usr/bin/env node
/* criETiva — teste do firmware compilado para o Arduino Uno (o binário AVR real, a correr no simavr).
 *
 * Compila o firmware como o Arduino IDE (compilar_uno.sh), compila o simulador (uno_sim.c) e repete o
 * diálogo que o editor do site tem com a placa, com os exemplos do editor (site/mcu/blocos.js):
 * HELLO e PING, gravar e correr o «Pisca um LED» (D7 a cada 500 ms) e o «Contador» (texto igual ao do
 * site), reset com o programa guardado na EEPROM, erro em execução, STOP, o maior exemplo e um programa
 * que não cabe. O bootloader do Uno não está no simulador: o reset ao abrir a porta é testado na placa.
 *
 * Precisa de: sudo apt install gcc-avr avr-libc binutils-avr arduino-core-avr libsimavr-dev   (Ubuntu)
 * Uso: node firmware/test/avr/teste_uno.js [firmware.elf]   (sem argumento, compila o firmware)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../../..');
require(path.join(ROOT, 'site/mcu/crietiva-c.js'));
require(path.join(ROOT, 'site/mcu/crietiva-bc.js'));
const CC = globalThis.CrietivaC, BC = globalThis.CrietivaBC;
const BUILD = path.join(__dirname, 'build');

/* firmware e simulador */
let ELF = process.argv[2];
if (!ELF) {
  execFileSync(path.join(__dirname, 'compilar_uno.sh'), [BUILD], { stdio: 'inherit' });
  ELF = path.join(BUILD, 'firmware.elf');
}
fs.mkdirSync(BUILD, { recursive: true });
const SIM = path.join(BUILD, 'uno_sim');
execFileSync('gcc', ['-O2', '-Wall', '-Wextra', '-Werror', '-o', SIM, path.join(__dirname, 'uno_sim.c'),
  '-I/usr/include/simavr', '-lsimavr'], { stdio: 'inherit' });

/* exemplos do editor, com o código C que o editor gera (o mesmo que o site compila para bytecode) */
const EX = {};
{
  const src = fs.readFileSync(path.join(ROOT, 'site/mcu/blocos.js'), 'utf8');
  const re = /(\w+): \{\s*nome: '([^']+)',[\s\S]*?c: `([\s\S]*?)`/g;
  for (let m; (m = re.exec(src));) EX[m[1]] = { nome: m[2], c: m[3] };
  for (const k of ['pisca', 'contador', 'semaforo']) if (!EX[k]) throw new Error('não encontrei o exemplo «' + k + '» em site/mcu/blocos.js');
}

function trama(cmd, data) {
  data = Uint8Array.from(data || []);
  const h = [cmd, data.length & 0xFF, data.length >> 8];
  const c = BC.crc16(Uint8Array.from([...h, ...data]));
  return [0x55, 0xAA, ...h, ...data, c & 0xFF, c >> 8];
}
const hex = b => b.map(x => x.toString(16).padStart(2, '0')).join(' ');
/* o que o editor envia para gravar um programa: LOAD de 62 B (espera pela resposta de cada um), depois RUN */
function enviar(bc, s) {
  for (let off = 0; off < bc.length; off += 62) {
    s.push('S ' + hex(trama(0x03, [off & 0xFF, off >> 8, ...bc.slice(off, off + 62)])));
    s.push('W 300');
  }
  const c = BC.crc16(bc);
  s.push('S ' + hex(trama(0x04, [bc.length & 0xFF, bc.length >> 8, c & 0xFF, c >> 8])));
  s.push('W 100');
}
const duracao = linhas => linhas.filter(x => x[0] === 'W').reduce((a, x) => a + Number(x.slice(2)), 0);

/* corre uma sessão no simulador e separa as tramas do texto do Serial.print, como o site */
function correr(linhas) {
  const out = execFileSync(SIM, [ELF], { input: linhas.join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 26 });
  const bytes = [], pinos = [];
  for (const l of out.split('\n')) {
    const p = l.split(' ');
    if (p[0] === 'O') bytes.push({ t: Number(p[1]) / 1000, b: Number(p[2]) });
    else if (p[0] === 'P') pinos.push({ t: Number(p[1]) / 1000, v: Number(p[3]) });
    else if (p[0] === 'X') throw new Error('o simulador parou: ' + l);
  }
  const b = bytes.map(x => x.b), tramas = [], textos = [];
  for (let i = 0; i < b.length;) {
    if (b[i] === 0x55 && b[i + 1] === 0xAA && i + 5 <= b.length) {
      const len = b[i + 3] | (b[i + 4] << 8), data = b.slice(i + 5, i + 5 + len);
      const ok = BC.crc16(Uint8Array.from(b.slice(i + 2, i + 5 + len))) === (b[i + 5 + len] | (b[i + 6 + len] << 8));
      tramas.push({ t: bytes[i].t, cmd: b[i + 2], data, ok });
      i += 7 + len;
      continue;
    }
    textos.push({ t: bytes[i].t, c: String.fromCharCode(b[i]) });
    i++;
  }
  return { tramas, textos, pinos };
}
const texto = (r, de, ate) => r.textos.filter(x => x.t > de && x.t < ate).map(x => x.c).join('');

/* o que o interpretador do site escreve no monitor série em ms */
function site(src, ms) {
  let out = '';
  const vm = CC.createVM(CC.compile(src), { digitalRead: () => 0, analogRead: () => 0, print: t => { out += t; } });
  for (let t = 0.01; t <= ms / 1000; t += 0.01) vm.run(t);
  return out;
}

let falhas = 0, ok = 0;
function teste(nome, fn) {
  try {
    const m = fn();
    if (m) { falhas++; console.log('✗ ' + nome + ': ' + m); } else { ok++; console.log('✓ ' + nome); }
  } catch (e) { falhas++; console.log('✗ ' + nome + ': ' + (e.stack || e.message)); }
}

/* Sessão 1: ligar, PING, gravar o «Pisca um LED», ver o D7, gravar o «Contador», reset */
const pisca = BC.compile(EX.pisca.c), contador = BC.compile(EX.contador.c);
const s = ['W 200', 'S ' + hex(trama(0x01)), 'W 50'];
enviar(pisca, s);
const tPisca = duracao(s);
s.push('W 3000');
enviar(contador, s);
const tContador = duracao(s);
s.push('W 3500');
const tReset = duracao(s);
s.push('R', 'W 3500');                                  // reset, como o DTR do Uno ao abrir a porta
const r = correr(s);
const nome = d => String.fromCharCode(...d.slice(19));

teste('arranque: HELLO sem programa guardado', () => {
  const h = r.tramas[0];
  if (!h || h.cmd !== 0x92 || !h.ok) return JSON.stringify(h);
  if (h.data[5] !== 0) return 'estado ' + h.data[5];
});
teste('PING: Arduino Uno/Nano, firmware 0.2, máximo 1016 B', () => {
  const p = r.tramas.find(t => t.cmd === 0x81);
  if (!p || !p.ok) return 'sem PONG';
  const d = p.data, max = d[7] | (d[8] << 8);
  const txt = nome(d) + ', firmware ' + d[2] + '.' + d[3] + ', placa ' + d[6] + ', máximo ' + max + ' B, limites ' + d.slice(16, 19).join('/');
  console.log('    ' + txt);
  if (nome(d) !== 'Arduino Uno/Nano (programa na EEPROM)' || d[6] !== 3 || max !== 1016 || d[2] !== 0 || d[3] !== 2) return txt;
});
teste('«' + EX.pisca.nome + '» (' + pisca.length + ' B): LOAD e RUN aceites', () => {
  const l = r.tramas.filter(t => t.cmd === 0x83 && t.t < tPisca);
  const run = r.tramas.find(t => t.cmd === 0x84);
  if (l.length !== Math.ceil(pisca.length / 62) || !l.every(t => t.ok && t.data[0] === 0) || !run || run.data[0] !== 0) return JSON.stringify({ l, run });
});
teste('«' + EX.pisca.nome + '»: o D7 muda a cada 500 ms', () => {
  let p = r.pinos.filter(x => x.t > tPisca - 120 && x.t < tPisca + 2900);
  p = p.slice(p.findIndex(x => x.v === 1));              // o pinMode(7, OUTPUT) também aparece (D7 a 0)
  if (p.length < 5) return 'só ' + p.length + ' mudanças: ' + JSON.stringify(p);
  const dt = p.slice(1).map((x, i) => x.t - p[i].t);
  console.log('    D7: ' + p.map(x => x.v).join('') + ', intervalos ' + dt.map(x => x.toFixed(1)).join(', ') + ' ms');
  if (!dt.every(x => Math.abs(x - 500) < 2)) return 'intervalos ' + dt.join(', ');
});
teste('«' + EX.contador.nome + '»: o texto do monitor série é igual ao do site', () => {
  const t = texto(r, tContador - 100, tReset);
  const esperado = site(EX.contador.c, 6000);
  console.log('    ' + JSON.stringify(t));
  if (!t.startsWith('Passaram 0 s') || !esperado.startsWith(t)) return JSON.stringify(t) + ' vs ' + JSON.stringify(esperado);
});
teste('depois do reset: HELLO «a correr» e o «' + EX.contador.nome + '» recomeça (ficou na EEPROM)', () => {
  const h = r.tramas.find(t => t.cmd === 0x92 && t.t > tReset);
  if (!h || !h.ok || h.data[5] !== 1) return 'HELLO ' + JSON.stringify(h);
  const t = texto(r, tReset, Infinity);
  console.log('    ' + JSON.stringify(t));
  if (!t.startsWith('Passaram 0 s\nPassaram 1 s\nPassaram 2 s\n')) return JSON.stringify(t);
});

/* Sessão 2: erro em execução e STOP */
const erro = BC.compile('void setup() {\n  int z = 0;\n  Serial.println(10 / z);\n}\nvoid loop() {}\n');
const s2 = ['W 200'];
enviar(erro, s2);
s2.push('W 200');
enviar(contador, s2);
s2.push('W 1200', 'S ' + hex(trama(0x02)), 'W 2000');
const r2 = correr(s2);
teste('erro em execução: trama 0x90 com divisão por zero na linha 3', () => {
  const e = r2.tramas.find(t => t.cmd === 0x90);
  if (!e || !e.ok || e.data[0] !== 1 || (e.data[1] | (e.data[2] << 8)) !== 3) return JSON.stringify(e);
});
teste('STOP para o programa', () => {
  const st = r2.tramas.find(t => t.cmd === 0x82);
  if (!st || st.data[0] !== 0) return JSON.stringify(st);
  const depois = texto(r2, st.t + 5, Infinity);
  if (depois) return 'escreveu depois do STOP: ' + JSON.stringify(depois);
});

/* Sessão 3: o maior exemplo do editor e um programa de 1017 B, que não cabe na EEPROM */
const maior = Object.entries(EX).map(([k, v]) => [k, BC.compile(v.c)]).sort((a, b) => b[1].length - a[1].length)[0];
const s3 = ['W 200'];
enviar(maior[1], s3);
s3.push('W 300');
enviar(Uint8Array.from({ length: 1017 }, (_, i) => i & 0xFF), s3);
s3.push('W 300');
const r3 = correr(s3);
teste('maior exemplo, «' + EX[maior[0]].nome + '» (' + maior[1].length + ' B), gravado na EEPROM', () => {
  const run = r3.tramas.find(t => t.cmd === 0x84);
  if (!run || run.data[0] !== 0) return JSON.stringify(run);
});
teste('programa de 1017 B recusado (estado 4)', () => {
  const st = r3.tramas.filter(t => t.cmd === 0x83).map(t => t.data[0]);
  if (!st.includes(4)) return JSON.stringify(st);
});

console.log('\n' + ok + ' testes passaram, ' + falhas + ' falharam (firmware do Arduino Uno no simavr)');
process.exit(falhas ? 1 : 0);
