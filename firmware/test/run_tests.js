#!/usr/bin/env node
/* criETiva — testes do firmware no PC.
 *
 * Para cada programa de teste: corre-o no interpretador do site (site/mcu/crietiva-c.js), compila-o
 * para bytecode (site/mcu/crietiva-bc.js), corre o bytecode no firmware compilado para o PC
 * (test/host/fw_host) e compara o texto do Serial.print e o erro (código e linha).
 * Depois testa o protocolo IF-08: PING, LOAD em várias tramas, RUN com CRC certo e errado, STOP.
 *
 * Uso: (cd firmware/test/host && make) && node firmware/test/run_tests.js
 *      (cd firmware/test/host && make STORE=eeprom) && node firmware/test/run_tests.js eeprom
 *      O segundo usa o armazenamento do Arduino Uno/Nano (programa na EEPROM, store_eeprom.c) e junta
 *      os testes da EEPROM: tamanho máximo, programa guardado depois de desligar, EEPROM alterada.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
require(path.join(ROOT, 'site/mcu/crietiva-c.js'));
require(path.join(ROOT, 'site/mcu/crietiva-bc.js'));
const CC = globalThis.CrietivaC, BC = globalThis.CrietivaBC;
const ERROS = require(path.join(ROOT, 'site/mcu/usb.js')).ERROS;   // mensagens dos erros do bloco (as mesmas do site)
const EEPROM = process.argv[2] === 'eeprom';
const HOST = path.join(__dirname, EEPROM ? 'host/fw_host_eeprom' : 'host/fw_host');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'crietiva-fw-'));

const PROGRAMAS = require('./programas.js');

/* interpretador do site */
function correrSite(src, ms, adc) {
  const prog = CC.compile(src);
  let out = '';
  let vm;
  vm = CC.createVM(prog, {
    digitalRead: p => (vm.pins[p].mode === 2 ? 1 : 0),
    analogRead: () => adc,
    print: t => { out += t; }
  });
  for (let t = 0.05; t <= ms / 1000 + 1e-9 && vm.state !== 'error'; t += 0.05) vm.run(t);
  vm.run(ms / 1000);
  return { out, erro: vm.state === 'error' ? vm.error : null };
}

/* firmware no PC */
function correrBloco(src, ms, adc) {
  const bc = BC.compile(src);
  const f = path.join(TMP, 'p.bin');
  fs.writeFileSync(f, bc);
  const txt = execFileSync(HOST, ['run', f, String(ms)], { encoding: 'utf8', env: Object.assign({}, process.env, { HOST_ADC: String(adc) }) });
  const m = /#ERRO (\d+) (\d+) (-?\d+)\n$/.exec(txt);
  return { out: m ? txt.slice(0, m.index) : txt, erro: m ? { code: +m[1], line: +m[2], arg: +m[3] } : null, bytes: bc.length };
}

let falhas = 0, ok = 0;
function falha(nome, msg) { falhas++; console.log('✗ ' + nome + ': ' + msg); }

for (const p of PROGRAMAS) {
  const ms = p.ms || 3250, adc = p.adc === undefined ? 512 : p.adc;
  let a, b;
  try { a = correrSite(p.src, ms, adc); } catch (e) { falha(p.nome, 'o site não compila: ' + e.message); continue; }
  try { b = correrBloco(p.src, ms, adc); } catch (e) { falha(p.nome, 'bytecode/firmware: ' + (e.stack || e.message)); continue; }
  const esperado = p.esperado !== undefined ? p.esperado : a.out;
  if (p.esperado !== undefined && a.out !== p.esperado) { falha(p.nome, 'o site deu ' + JSON.stringify(a.out.slice(0, 200)) + ', esperado ' + JSON.stringify(p.esperado.slice(0, 200))); continue; }
  if (b.out !== esperado) {
    falha(p.nome, 'texto diferente\n  site : ' + JSON.stringify(esperado.slice(0, 300)) + '\n  bloco: ' + JSON.stringify(b.out.slice(0, 300)));
    continue;
  }
  if (!!a.erro !== !!b.erro) { falha(p.nome, 'erro diferente: site ' + JSON.stringify(a.erro) + ', bloco ' + JSON.stringify(b.erro)); continue; }
  if (a.erro) {
    const msgBloco = 'Linha ' + b.erro.line + ': ' + ERROS.mensagem(b.erro.code, b.erro.arg);
    if (msgBloco !== a.erro) { falha(p.nome, 'mensagem de erro diferente\n  site : ' + a.erro + '\n  bloco: ' + msgBloco); continue; }
  }
  ok++;
  console.log('✓ ' + p.nome + ' (' + b.bytes + ' B' + (a.erro ? ', erro: ' + a.erro : '') + ')');
}

/* ---------------- protocolo IF-08 ---------------- */
function trama(cmd, data) {
  data = Uint8Array.from(data || []);
  const h = [cmd, data.length & 0xFF, data.length >> 8];
  const crc = BC.crc16(Uint8Array.from([...h, ...data]));
  return [0x55, 0xAA, ...h, ...data, crc & 0xFF, crc >> 8];
}
function lerTramas(buf) {     // separa o texto das tramas (como o site faz)
  const tramas = []; let texto = ''; let i = 0;
  while (i < buf.length) {
    if (buf[i] === 0x55 && buf[i + 1] === 0xAA && i + 5 <= buf.length) {
      const cmd = buf[i + 2], len = buf[i + 3] | (buf[i + 4] << 8);
      const data = buf.slice(i + 5, i + 5 + len);
      const crc = buf[i + 5 + len] | (buf[i + 6 + len] << 8);
      const ok = BC.crc16(buf.slice(i + 2, i + 5 + len)) === crc;
      tramas.push({ cmd, data: [...data], ok }); i += 7 + len; continue;
    }
    texto += String.fromCharCode(buf[i]); i++;
  }
  return { tramas, texto };
}
function sessao(bytes, ms, eeprom) {
  const env = Object.assign({}, process.env);
  if (eeprom) env.HOST_EEPROM = eeprom; else delete env.HOST_EEPROM;
  const r = execFileSync(HOST, ['proto', String(ms)], { input: Buffer.from(bytes), env });
  return lerTramas([...r]);
}
function testeProto(nome, fn) {
  try { const m = fn(); if (m) falha('protocolo: ' + nome, m); else { ok++; console.log('✓ protocolo: ' + nome); } }
  catch (e) { falha('protocolo: ' + nome, e.stack || e.message); }
}

const progProto = BC.compile('int n = 0;\nvoid setup() { Serial.println("ola"); }\nvoid loop() { n++; Serial.println(n); delay(100); }\n');
const crc = BC.crc16(progProto);
function load(bc) {
  const f = [];
  for (let off = 0; off < bc.length; off += 62) f.push(...trama(0x03, [off & 0xFF, off >> 8, ...bc.slice(off, off + 62)]));
  return f;
}
testeProto('HELLO no arranque e PING', () => {
  const r = sessao(trama(0x01), 50);
  if (r.tramas.length !== 2) return 'esperava 2 tramas, chegaram ' + r.tramas.length;
  if (r.tramas[0].cmd !== 0x92 || r.tramas[1].cmd !== 0x81) return 'códigos ' + r.tramas.map(t => t.cmd.toString(16));
  if (!r.tramas.every(t => t.ok)) return 'CRC errado numa resposta';
  const d = r.tramas[1].data;
  if (d[0] !== 0 || d[1] !== 1 || d[4] !== BC.VERSION) return 'conteúdo do PONG ' + d.slice(0, 8);
});
testeProto('LOAD em várias tramas + RUN', () => {
  const r = sessao([...load(progProto), ...trama(0x04, [progProto.length & 0xFF, progProto.length >> 8, crc & 0xFF, crc >> 8])], 350);
  const loads = r.tramas.filter(t => t.cmd === 0x83);
  if (loads.length !== Math.ceil(progProto.length / 62)) return 'respostas LOAD: ' + loads.length;
  if (!loads.every(t => t.data[0] === 0)) return 'LOAD recusado: ' + JSON.stringify(loads.map(t => t.data));
  const run = r.tramas.find(t => t.cmd === 0x84);
  if (!run || run.data[0] !== 0) return 'RUN: ' + JSON.stringify(run);
  if (!r.texto.startsWith('ola\n1\n2\n3\n')) return 'texto ' + JSON.stringify(r.texto);
});
testeProto('RUN com CRC errado é recusado e não corre', () => {
  const r = sessao([...load(progProto), ...trama(0x04, [progProto.length & 0xFF, progProto.length >> 8, (crc ^ 1) & 0xFF, crc >> 8])], 300);
  const run = r.tramas.find(t => t.cmd === 0x84);
  if (!run || run.data[0] !== 5) return 'esperava estado 5 (CRC), veio ' + JSON.stringify(run);
  if (r.texto !== '') return 'correu: ' + JSON.stringify(r.texto);
});
testeProto('LOAD fora de ordem é recusado', () => {
  const r = sessao([...trama(0x03, [0, 0, 1, 2, 3]), ...trama(0x03, [10, 0, 1, 2])], 50);
  const l = r.tramas.filter(t => t.cmd === 0x83);
  if (l.length !== 2 || l[0].data[0] !== 0 || l[1].data[0] !== 3) return JSON.stringify(l);
});
testeProto('trama com CRC errado dá NAK', () => {
  const t = trama(0x01); t[t.length - 1] ^= 0xFF;
  const r = sessao(t, 50);
  if (!r.tramas.some(x => x.cmd === 0xFF && x.data[0] === 5)) return JSON.stringify(r.tramas);
});
testeProto('STOP para o programa', () => {
  const run = trama(0x04, [progProto.length & 0xFF, progProto.length >> 8, crc & 0xFF, crc >> 8]);
  const r = sessao([...load(progProto), ...run, ...trama(0x02)], 300);
  const stop = r.tramas.find(t => t.cmd === 0x82);
  if (!stop || stop.data[0] !== 0) return JSON.stringify(stop);
  // as tramas chegam todas de seguida: o programa ainda escreve antes do STOP, mas não depois
  if (!r.texto.startsWith('ola\n') || /\n2\n/.test(r.texto)) return 'texto depois do STOP: ' + JSON.stringify(r.texto);
});
testeProto('erro em execução chega como trama 0x90', () => {
  const bc = BC.compile('void setup() {\n  int z = 0;\n  Serial.println(10 / z);\n}\nvoid loop() {}\n');
  const c = BC.crc16(bc);
  const r = sessao([...load(bc), ...trama(0x04, [bc.length & 0xFF, bc.length >> 8, c & 0xFF, c >> 8])], 50);
  const e = r.tramas.find(t => t.cmd === 0x90);
  if (!e) return 'sem trama de erro: ' + JSON.stringify(r.tramas);
  if (e.data[0] !== 1 || (e.data[1] | (e.data[2] << 8)) !== 3) return 'erro ' + JSON.stringify(e.data);
});

/* ---------------- EEPROM do Arduino Uno/Nano (store_eeprom.c) ---------------- */
if (EEPROM) {
  const EE_PROG = 8, EE_MAX = 1016;
  const runDe = (bc, c) => trama(0x04, [bc.length & 0xFF, bc.length >> 8, c & 0xFF, c >> 8]);
  const hello = r => r.tramas.find(t => t.cmd === 0x92);
  testeProto('EEPROM: o PING diz que o máximo é 1016 B', () => {
    const d = sessao(trama(0x01), 50).tramas.find(t => t.cmd === 0x81).data;
    const max = d[7] | (d[8] << 8);
    if (max !== EE_MAX) return 'máximo ' + max;
  });
  testeProto('EEPROM: programa maior do que 1016 B é recusado', () => {
    const grande = Uint8Array.from({ length: 1100 }, (_, i) => i & 0xFF);
    const r = sessao([...load(grande), ...runDe(grande, BC.crc16(grande))], 50);
    const st = r.tramas.filter(t => t.cmd === 0x83).map(t => t.data[0]);
    if (!st.includes(4)) return 'respostas LOAD: ' + JSON.stringify(st);
    const run = r.tramas.find(t => t.cmd === 0x84);
    if (!run || run.data[0] === 0) return 'RUN aceite: ' + JSON.stringify(run);
  });
  const fEE = path.join(TMP, 'eeprom.bin');
  testeProto('EEPROM: o programa guardado volta a correr quando o Arduino liga', () => {
    const r1 = sessao([...load(progProto), ...runDe(progProto, crc)], 50, fEE);
    const run = r1.tramas.find(t => t.cmd === 0x84);
    if (!run || run.data[0] !== 0) return 'RUN: ' + JSON.stringify(run);
    const ee = fs.readFileSync(fEE);
    if (!ee.subarray(EE_PROG, EE_PROG + progProto.length).equals(Buffer.from(progProto))) return 'o programa não está na EEPROM a partir do byte ' + EE_PROG;
    const r2 = sessao([], 350, fEE);            // "desliga e volta a ligar": nova execução, mesma EEPROM
    const h = hello(r2);
    if (!h || h.data[5] !== 1) return 'HELLO: ' + JSON.stringify(h);
    if (!r2.texto.startsWith('ola\n1\n2\n')) return 'texto ' + JSON.stringify(r2.texto);
  });
  testeProto('EEPROM: programa alterado na EEPROM não corre', () => {
    const fMau = path.join(TMP, 'eeprom-mau.bin');
    const ee = fs.readFileSync(fEE); ee[EE_PROG + 20] ^= 0x40; fs.writeFileSync(fMau, ee);
    const r = sessao([], 200, fMau);
    const h = hello(r);
    if (!h || h.data[5] !== 0) return 'HELLO: ' + JSON.stringify(h);
    if (r.texto !== '') return 'correu: ' + JSON.stringify(r.texto);
  });
  testeProto('EEPROM: transferência interrompida apaga o programa guardado', () => {
    // só a 1.ª trama LOAD, sem RUN; 300 ms porque o programa guardado arranca e tem delay(100)
    const r1 = sessao(load(progProto).slice(0, 7 + 64), 300, fEE);
    const l = r1.tramas.find(t => t.cmd === 0x83);
    if (!l || l.data[0] !== 0) return 'LOAD: ' + JSON.stringify(l);
    const r = sessao([], 200, fEE);
    const h = hello(r);
    if (!h || h.data[5] !== 0) return 'HELLO: ' + JSON.stringify(h);
    if (r.texto !== '') return 'correu: ' + JSON.stringify(r.texto);
  });
}

fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n' + ok + ' testes passaram, ' + falhas + ' falharam' + (EEPROM ? ' (programa na EEPROM, como no Arduino Uno/Nano)' : ''));
process.exit(falhas ? 1 : 0);
