#!/usr/bin/env node
/* criETiva — teste de ponta a ponta do botão «Enviar para o bloco (USB)».
 *
 * Abre site/programar.html no Chromium (Playwright), troca o navigator.serial por uma porta falsa
 * ligada ao firmware compilado para o PC (test/host/fw_host live, em tempo real) e verifica que:
 *   1. o exemplo «Contador no monitor série» é enviado, corre no "bloco" e o texto chega ao monitor;
 *   2. um erro em execução no bloco aparece no editor com a linha e a mesma frase do site;
 *   3. «Parar o bloco» para o programa.
 * Uso: (cd firmware/test/host && make) && node firmware/test/browser_test.js [captura.png]
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const SITE = path.resolve(__dirname, '../../site');
const HOST = path.join(__dirname, 'host/fw_host');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

function servidor() {
  return new Promise(res => {
    const s = http.createServer((req, rsp) => {
      const f = path.join(SITE, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res(s));
  });
}

/* porta série falsa, injetada antes dos scripts da página */
function portaFalsa() {
  let ctrl = null;
  const port = {
    readable: null, writable: null,
    async open() {
      this.readable = new ReadableStream({ start(c) { ctrl = c; } });
      this.writable = new WritableStream({ write(chunk) { return window.fwWrite(Array.from(chunk)); } });
      window.fwOpen();
    },
    async close() { try { ctrl.close(); } catch (e) { /* ok */ } this.readable = null; this.writable = null; },
    async setSignals() {}
  };
  window.__fwPush = bytes => { if (ctrl) ctrl.enqueue(Uint8Array.from(bytes)); };
  Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => port, getPorts: async () => [port], addEventListener() {} } });
}

(async () => {
  const captura = process.argv[2];
  const srv = await servidor();
  const url = 'http://127.0.0.1:' + srv.address().port + '/programar.html';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: captura ? 2 : 1 });
  const erros = [];
  page.on('pageerror', e => erros.push(e.message));

  let fw = null;
  await page.exposeFunction('fwOpen', () => {
    if (fw) fw.kill();
    fw = spawn(HOST, ['live']);
    fw.stdout.on('data', b => page.evaluate(x => window.__fwPush(x), [...b]).catch(() => {}));
  });
  await page.exposeFunction('fwWrite', bytes => { if (fw) fw.stdin.write(Buffer.from(bytes)); });
  await page.addInitScript(portaFalsa);

  let falhas = 0;
  const verifica = (ok, nome, extra) => { console.log((ok ? '✓ ' : '✗ ') + nome + (ok || !extra ? '' : '\n  ' + extra)); if (!ok) falhas++; };
  try {
    await page.goto(url);
    await page.waitForFunction(() => window.CrietivaEditor && !document.getElementById('b-usb').disabled);
    verifica(true, 'botão «Enviar para o bloco (USB)» ativo com Web Serial');

    // 1. exemplo do contador
    await page.selectOption('#exemplos', { label: 'Contador no monitor série' });
    await page.click('#b-usb');
    await page.waitForFunction(() => /Enviado/.test(document.getElementById('usb-info').textContent), null, { timeout: 8000 });
    await page.waitForTimeout(2300);
    const serie = await page.textContent('#serial');
    verifica(/\[bloco ligado: PC \(teste\), firmware \d+\.\d+\]/.test(serie), 'ligação e PING', serie);
    verifica(/\[a enviar «Contador no monitor série» para o bloco\]\n0\n1\n2\n/.test(serie), 'programa corre no bloco e o texto chega ao monitor', JSON.stringify(serie));
    const info = await page.textContent('#usb-info');
    verifica(/firmware [\d.]+ · a correr/.test(info), 'estado «a correr»', info);
    if (captura) await page.screenshot({ path: captura });

    // 2. erro em execução
    await page.click('#tab-c');
    await page.fill('#code', 'int n = 2;\nvoid setup() {}\nvoid loop() {\n  Serial.println(10 / n);\n  n--;\n  delay(200);\n}\n');
    await page.click('#b-usb');
    await page.waitForFunction(() => /parou no bloco/.test(document.getElementById('usb-info').textContent), null, { timeout: 8000 });
    const msgs = await page.textContent('#msgs');
    verifica(/Erro no bloco: Linha 4: divisão por zero/.test(msgs), 'erro do bloco no editor, com a linha', msgs);
    const s2 = await page.textContent('#serial');
    verifica(/para o bloco\]\n5\n10\n\n\[erro no bloco\] Linha 4: divisão por zero\n$/.test(s2), 'texto antes do erro e aviso no monitor', JSON.stringify(s2.slice(-120)));

    // 3. parar
    await page.fill('#code', 'int n = 0;\nvoid setup() {}\nvoid loop() {\n  n++;\n  Serial.println(n);\n  delay(100);\n}\n');
    await page.click('#b-usb');
    await page.waitForFunction(() => /Enviado/.test(document.getElementById('usb-info').textContent), null, { timeout: 8000 });
    await page.waitForTimeout(500);
    await page.click('#usb-parar');
    await page.waitForFunction(() => /firmware [\d.]+ · parado/.test(document.getElementById('usb-info').textContent), null, { timeout: 4000 });
    const a = (await page.textContent('#serial')).length;
    await page.waitForTimeout(600);
    const b = (await page.textContent('#serial')).length;
    verifica(a === b, '«Parar o bloco» para o programa');
    verifica(erros.length === 0, 'sem erros de JavaScript na página', erros.join('\n'));
  } catch (e) {
    falhas++; console.log('✗ ' + e.message);
  } finally {
    if (fw) fw.kill();
    await browser.close();
    srv.close();
  }
  console.log(falhas ? '\n' + falhas + ' verificações falharam' : '\nTodas as verificações passaram');
  process.exit(falhas ? 1 : 0);
})();
