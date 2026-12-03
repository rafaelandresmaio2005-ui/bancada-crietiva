/* Editor do bloco MCU: blocos (Kit 3) e C (Kit 4), placa de teste, monitor série e ligação à Bancada. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const CB = window.CrietivaBlocos, CC = window.CrietivaC;
  const KEY_EDITOR = 'criETiva-editor-v1';      // trabalho do editor (blocos + C)
  const KEY_PROG = 'criETiva-programa-v1';      // programa que a Bancada corre no MCU 2×2

  /* ---------------- Estado ---------------- */
  let modo = 'blocos';          // qual é a fonte do programa: 'blocos' ou 'c'
  let separador = 'blocos';     // separador visível
  let nome = 'Programa sem nome';
  let gerado = { code: '', avisos: [] };
  let erroLinha = 0;

  /* ---------------- Blockly ---------------- */
  const ws = Blockly.inject('blockly', {
    toolbox: CB.toolbox,
    media: 'vendor/blockly/media/',
    renderer: 'zelos',
    grid: { spacing: 24, length: 2, colour: '#dfe6da', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.75, maxScale: 2, minScale: 0.4 },
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: false },
    sounds: false
  });

  function carregarBlocos(estado) {
    ws.clear();
    Blockly.serialization.workspaces.load(estado, ws);
    if (!ws.getTopBlocks(false).some(b => b.type === 'crietiva_programa')) Blockly.serialization.workspaces.load(CB.programaVazio(), ws);
  }

  /* ---------------- Código C ---------------- */
  const code = $('code'), gutter = $('gutter');
  function linhas() {
    const n = code.value.split('\n').length;
    let h = '';
    for (let i = 1; i <= n; i++) h += (i === erroLinha ? '<span class="err">' + i + '</span>' : i) + '\n';
    gutter.innerHTML = h;
    gutter.scrollTop = code.scrollTop;
  }
  code.addEventListener('scroll', () => { gutter.scrollTop = code.scrollTop; });
  code.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const s = code.selectionStart; code.setRangeText('  ', s, code.selectionEnd, 'end'); code.dispatchEvent(new Event('input')); }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {   // mantém a indentação
      const s = code.selectionStart, ini = code.value.lastIndexOf('\n', s - 1) + 1, ind = /^\s*/.exec(code.value.slice(ini, s))[0];
      const extra = code.value[s - 1] === '{' ? '  ' : '';
      e.preventDefault(); code.setRangeText('\n' + ind + extra, s, code.selectionEnd, 'end'); code.dispatchEvent(new Event('input'));
    }
  });
  code.addEventListener('input', () => {
    if (modo === 'blocos') { modo = 'c'; banner(); }
    erroLinha = 0; linhas(); guardarLocal(); marcarAlterado();
  });

  function fonte() { return modo === 'blocos' ? gerado.code : code.value; }

  function regenerar() {
    gerado = CB.gerarC(ws);
    if (modo === 'blocos') { code.value = gerado.code; erroLinha = 0; linhas(); }
    mostrarMsgs();
  }

  /* ---------------- Separadores e aviso de modo ---------------- */
  function mostrarSeparador(s) {
    separador = s;
    $('tab-blocos').setAttribute('aria-selected', String(s === 'blocos'));
    $('tab-c').setAttribute('aria-selected', String(s === 'c'));
    $('blockly').hidden = s !== 'blocos';
    $('code-wrap').hidden = s !== 'c';
    if (s === 'blocos') Blockly.svgResize(ws); else linhas();
    banner();
  }
  let armado = null;
  function banner() {
    const b = $('banner');
    if (modo === 'c' && separador === 'blocos') {
      b.innerHTML = 'O programa que corre é o que escreveste em <strong>C</strong>. Os blocos ficam guardados mas não mudam o código. <button class="btn small" id="usar-blocos">Usar os blocos</button>';
    } else if (modo === 'c' && separador === 'c' && ws.getAllBlocks(false).length > 1) {
      b.innerHTML = 'Estás a escrever em C. Os blocos já não mudam este código. <button class="btn small" id="usar-blocos">Voltar aos blocos</button>';
    } else { b.hidden = true; return; }
    b.hidden = false;
    $('usar-blocos').onclick = e => {
      const btn = e.currentTarget;
      if (!armado) { btn.textContent = 'Confirmar: perder as alterações em C'; btn.classList.add('armed'); armado = setTimeout(() => { armado = null; banner(); }, 3500); return; }
      clearTimeout(armado); armado = null;
      modo = 'blocos'; regenerar(); banner(); guardarLocal(); marcarAlterado();
    };
  }
  $('tab-blocos').onclick = () => mostrarSeparador('blocos');
  $('tab-c').onclick = () => mostrarSeparador('c');

  /* ---------------- Mensagens (avisos dos blocos e erros de compilação) ---------------- */
  let compilacao = null;   // {ok, msg, linha}
  function mostrarMsgs() {
    const h = [];
    if (compilacao && !compilacao.ok) h.push('<p class="erro">' + esc(compilacao.msg) + '</p>');
    if (modo === 'blocos') gerado.avisos.forEach(a => h.push('<p class="aviso">' + esc(a) + '</p>'));
    $('msgs').innerHTML = h.join('');
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  /* ---------------- Guardar no browser ---------------- */
  let tGuardar = null;
  function guardarLocal() {
    clearTimeout(tGuardar);
    tGuardar = setTimeout(() => {
      try { localStorage.setItem(KEY_EDITOR, JSON.stringify({ modo, nome, c: code.value, blocos: Blockly.serialization.workspaces.save(ws) })); } catch (e) { /* armazenamento cheio ou bloqueado */ }
    }, 300);
  }

  /* ---------------- Placa de teste ---------------- */
  const PLACA = [
    { pin: 10, tipo: 'led', cor: '#ff3b2f', desc: 'LED vermelho' },
    { pin: 9, tipo: 'led', cor: '#ffc61f', desc: 'LED amarelo' },
    { pin: 8, tipo: 'led', cor: '#2fd65b', desc: 'LED verde' },
    { pin: 7, tipo: 'led', cor: '#3a8bff', desc: 'LED azul' },
    { pin: 2, tipo: 'botao', desc: 'botão para GND' },
    { pin: 14, tipo: 'a0', desc: 'potenciómetro ou LDR' }
  ];
  const io = { premido: false, a0: 2.5 };
  const MODOS = ['entrada', 'saída', 'entrada com pull-up'];
  function montarPlaca() {
    $('pinos').innerHTML = PLACA.map(p => {
      const nm = CC.PIN_NAME(p.pin);
      let ctl = '';
      if (p.tipo === 'led') ctl = '<span class="led" id="led-' + p.pin + '"></span><span class="modo">' + p.desc + (p.pin === 9 || p.pin === 10 ? ' · PWM' : '') + '</span>';
      if (p.tipo === 'botao') ctl = '<button class="botao" id="botao" type="button" aria-pressed="false">Carregar</button> <span class="modo">' + p.desc + '</span>';
      if (p.tipo === 'a0') ctl = '<input type="range" id="a0" min="0" max="500" value="250" aria-label="Tensão em A0"><span class="modo">' + p.desc + '</span>';
      return '<div class="pino"><span class="nome">' + nm + '</span><div>' + ctl + '<div class="modo" id="modo-' + p.pin + '"></div></div><span class="val" id="val-' + p.pin + '"></span></div>';
    }).join('');
    const bt = $('botao');
    const set = v => { io.premido = v; bt.classList.toggle('on', v); bt.setAttribute('aria-pressed', String(v)); };
    bt.addEventListener('pointerdown', e => { e.preventDefault(); bt.setPointerCapture(e.pointerId); set(true); });
    bt.addEventListener('pointerup', () => set(false));
    bt.addEventListener('pointercancel', () => set(false));
    bt.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(true); } });
    bt.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') set(false); });
    $('a0').addEventListener('input', e => { io.a0 = e.target.value / 100; desenharPlaca(); });
  }
  const adc = v => Math.min(1023, Math.max(0, Math.floor(v * 1024 / 5)));
  function lerDigital(pin) {
    const q = vm && vm.pins[pin];
    if (pin === 2) return io.premido ? 0 : (q && q.mode === 2 ? 1 : 0);
    if (pin === 14) return io.a0 > 2.5 ? 1 : 0;
    return q && q.mode === 2 ? 1 : 0;   // sem nada ligado: só o pull-up põe a entrada a 1
  }
  function desenharPlaca() {
    PLACA.forEach(p => {
      const q = vm ? vm.pins[p.pin] : null, md = $('modo-' + p.pin), vl = $('val-' + p.pin);
      if (p.tipo === 'a0') { vl.textContent = io.a0.toFixed(2).replace('.', ',') + ' V → ' + adc(io.a0); md.textContent = ''; return; }
      md.textContent = q ? MODOS[q.mode] : '';
      if (p.tipo === 'led') {
        const br = q && q.mode === 1 ? (q.duty !== null ? q.duty : q.level) : 0;
        const led = $('led-' + p.pin);
        led.style.background = br > 0 ? mix(p.cor, br) : '#ddd';
        led.style.boxShadow = br > 0 ? '0 0 ' + Math.round(4 + 14 * br) + 'px ' + p.cor : 'none';
        vl.textContent = !q ? '' : q.mode === 1 ? (q.duty !== null ? 'PWM ' + Math.round(q.duty * 255) : q.level ? 'HIGH · 5 V' : 'LOW · 0 V') : (lerDigital(p.pin) ? 'lê 1' : 'lê 0');
      } else if (p.tipo === 'botao') {
        if (q && q.mode === 1) vl.textContent = q.level ? 'HIGH (saída)' : 'LOW (saída)';
        else vl.textContent = 'lê ' + lerDigital(2) + (q && q.mode === 0 && !io.premido ? ' · a flutuar' : '');
      }
    });
  }
  function mix(hex, a) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, k = 0.25 + 0.75 * a;
    const m = c => Math.round(221 + (c - 221) * k);
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }

  /* ---------------- Correr ---------------- */
  let vm = null, tSim = 0, tReal = 0, aCorrer = false, alterado = false;
  const serial = $('serial');
  function escreverSerie(t) {
    serial.textContent = (serial.textContent + t).slice(-6000);
    serial.scrollTop = serial.scrollHeight;
  }
  function compilar() {
    const src = fonte();
    try {
      const prog = CC.compile(src);
      compilacao = { ok: true }; erroLinha = 0;
      return prog;
    } catch (e) {
      compilacao = { ok: false, msg: e.message, linha: e.line || 0 };
      erroLinha = e.line || 0;
      if (erroLinha && modo === 'c') mostrarSeparador('c');
      linhas();
      return null;
    } finally { mostrarMsgs(); }
  }
  function correr() {
    if (modo === 'blocos') regenerar();
    const prog = compilar();
    if (!prog) { if (aCorrer) parar(); estado('O programa tem um erro: vê a mensagem por baixo.', true); return; }
    vm = CC.createVM(prog, { digitalRead: lerDigital, analogRead: () => adc(io.a0), print: escreverSerie });
    tSim = 0; tReal = performance.now(); aCorrer = true; alterado = false;
    $('b-parar').disabled = false;
    publicar(src => src);   // a Bancada (se estiver aberta) passa a correr esta versão
    requestAnimationFrame(passo);
  }
  function parar() {
    aCorrer = false; $('b-parar').disabled = true;
    if (vm) vm.stop();
    estado('Parado');
  }
  function passo(t) {
    if (!aCorrer || !vm) return;
    const dt = Math.min(0.1, (t - tReal) / 1000); tReal = t; tSim += dt;
    vm.run(tSim);
    desenharPlaca();
    if (vm.state === 'error') { aCorrer = false; $('b-parar').disabled = true; estado(vm.error, true); compilacao = { ok: false, msg: 'Erro a correr: ' + vm.error }; erroLinha = vm.line; linhas(); mostrarMsgs(); return; }
    estado((alterado ? 'Programa alterado: carrega em Correr. · ' : '') + (vm.state === 'setup' ? 'setup' : 'loop') + ' · t = ' + tSim.toFixed(1).replace('.', ',') + ' s');
    requestAnimationFrame(passo);
  }
  function estado(txt, erro) { const e = $('estado'); e.textContent = txt; e.classList.toggle('err', !!erro); }
  function marcarAlterado() { if (aCorrer) alterado = true; compilacao = null; mostrarMsgs(); }

  /* ---------------- Bancada ---------------- */
  function publicar() {
    try { localStorage.setItem(KEY_PROG, JSON.stringify({ src: fonte(), nome, t: Date.now() })); return true; } catch (e) { return false; }
  }
  $('b-bancada').onclick = () => {
    if (modo === 'blocos') regenerar();
    if (!compilar()) { estado('Corrige o erro antes de abrir a Bancada.', true); return; }
    publicar();
    window.open('../index.html?prog=editor', 'bancada-criETiva');
  };

  /* ---------------- USB (Web Serial): enviar para o bloco real ---------------- */
  // O programa é compilado para bytecode (mcu/crietiva-bc.js) e enviado pelo protocolo IF-08 (mcu/usb.js).
  // O firmware do bloco está em firmware/ no repositório.
  const bUsb = $('b-usb'), usbInfo = $('usb-info');
  let usb = null, usbMsg = null;
  const usbSuportado = () => !!(window.CrietivaUSB && window.CrietivaBC && CrietivaUSB.suportado());
  function usbMostrar() {
    if (!usbSuportado()) {
      bUsb.disabled = true;
      usbInfo.textContent = 'Para enviar para o bloco é preciso o Chrome ou o Edge num computador (Web Serial).';
      return;
    }
    bUsb.disabled = !!(usb && usb.ocupado);
    let h;
    if (!usb || !usb.ligado) h = 'Liga o bloco ao computador por USB e carrega em «Enviar para o bloco». O browser pergunta qual é a porta.';
    else {
      const i = usb.info;
      h = 'Ligado a <strong>' + esc(i.nome) + '</strong> · firmware ' + esc(i.firmware) + ' · ' + esc(i.estadoTxt) +
        ' <button class="btn small" id="usb-parar" type="button">Parar o bloco</button> <button class="btn small" id="usb-desligar" type="button">Desligar</button>';
    }
    if (usbMsg) h += '<br><span' + (usbMsg.erro ? ' style="color:#c0392b"' : '') + '>' + esc(usbMsg.txt) + '</span>';
    usbInfo.innerHTML = h;
    if ($('usb-parar')) $('usb-parar').onclick = () => usb.parar().then(() => mensagemUsb('Programa parado no bloco. Envia-o outra vez para voltar a correr.')).catch(e => mensagemUsb('Não foi possível parar: ' + e.message, true));
    if ($('usb-desligar')) $('usb-desligar').onclick = () => usb.desligar().then(() => mensagemUsb(null));
  }
  function mensagemUsb(txt, erro) { usbMsg = txt ? { txt, erro: !!erro } : null; usbMostrar(); }
  bUsb.onclick = async () => {
    if (!usbSuportado()) return;
    if (modo === 'blocos') regenerar();
    if (!compilar()) { mensagemUsb('O programa tem um erro: vê a mensagem por baixo do programa.', true); return; }
    let bc;
    try { bc = CrietivaBC.compile(fonte()); } catch (e) { mensagemUsb(e.message, true); return; }
    try {
      if (!usb) {
        usb = new CrietivaUSB({
          onTexto: escreverSerie,
          onEstado: usbMostrar,
          onErro: e => {
            compilacao = { ok: false, msg: 'Erro no bloco: ' + e.msg }; erroLinha = e.line || 0;
            if (erroLinha && modo === 'c') mostrarSeparador('c');
            linhas(); mostrarMsgs();
            escreverSerie('\n[erro no bloco] ' + e.msg + '\n');
            mensagemUsb('O programa parou no bloco: ' + e.msg, true);
          }
        });
      }
      if (!usb.ligado) {
        mensagemUsb('A ligar ao bloco…');
        const i = await usb.ligar();
        escreverSerie('\n[bloco ligado: ' + i.nome + ', firmware ' + i.firmware + ']\n');
      }
      mensagemUsb('A enviar para o bloco…');
      escreverSerie('\n[a enviar «' + nome + '» para o bloco]\n');
      await usb.enviar(bc, p => mensagemUsb('A enviar para o bloco… ' + Math.round(p * 100) + ' %'));
      mensagemUsb('Enviado (' + bc.length + ' bytes). O bloco já está a correr o programa e guarda-o mesmo depois de desligado.');
    } catch (e) {
      if (e && e.name === 'NotFoundError') mensagemUsb('Não foi escolhida nenhuma porta.', true);
      else mensagemUsb('Não foi possível enviar: ' + (e && e.message ? e.message : e), true);
    }
  };
  usbMostrar();

  /* ---------------- Exemplos, novo, ficheiros ---------------- */
  const sel = $('exemplos');
  Object.entries(CB.exemplos).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v.nome; sel.appendChild(o); });
  sel.onchange = () => {
    const ex = CB.exemplos[sel.value]; sel.value = ''; if (!ex) return;
    nome = ex.nome;
    if (separador === 'c') { modo = 'c'; code.value = ex.c; erroLinha = 0; linhas(); }
    else { modo = 'blocos'; carregarBlocos(ex.blocos()); regenerar(); }
    banner(); guardarLocal(); marcarAlterado();
  };
  let novoArm = null;
  $('b-novo').onclick = () => {
    const b = $('b-novo');
    if (!novoArm) { b.textContent = 'Apagar tudo?'; b.classList.add('armed'); novoArm = setTimeout(() => { novoArm = null; b.textContent = 'Novo'; b.classList.remove('armed'); }, 3000); return; }
    clearTimeout(novoArm); novoArm = null; b.textContent = 'Novo'; b.classList.remove('armed');
    nome = 'Programa sem nome';
    if (separador === 'c') { modo = 'c'; code.value = 'void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n'; linhas(); }
    else { modo = 'blocos'; carregarBlocos(CB.programaVazio()); regenerar(); }
    banner(); guardarLocal(); marcarAlterado();
  };
  function descarregar(nomeF, txt, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: tipo }));
    a.download = nomeF; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const base = () => (nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'programa').slice(0, 40);
  $('b-guardar').onclick = () => {
    if (modo === 'c') descarregar(base() + '.c', code.value, 'text/plain');
    else descarregar(base() + '.json', JSON.stringify({ app: 'criETiva · Programar o bloco MCU', versao: 1, nome, blocos: Blockly.serialization.workspaces.save(ws), c: gerado.code }, null, 1), 'application/json');
  };
  $('f-abrir').onchange = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const txt = String(r.result);
      nome = f.name.replace(/\.[^.]+$/, '');
      try {
        if (/\.json$/i.test(f.name)) {
          const d = JSON.parse(txt); if (!d.blocos) throw new Error('o ficheiro não tem blocos');
          modo = 'blocos'; carregarBlocos(d.blocos); regenerar(); mostrarSeparador('blocos');
        } else { modo = 'c'; code.value = txt; erroLinha = 0; mostrarSeparador('c'); }
        banner(); guardarLocal(); marcarAlterado();
        estado('Aberto: ' + f.name);
      } catch (err) { estado('Não consegui abrir ' + f.name + ': ' + err.message, true); }
    };
    r.readAsText(f);
  };
  $('b-correr').onclick = correr;
  $('b-parar').onclick = parar;
  $('b-limpar').onclick = () => { serial.textContent = ''; };
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); correr(); } });

  /* ---------------- Arranque ---------------- */
  montarPlaca();
  let inicial = null;
  try { inicial = JSON.parse(localStorage.getItem(KEY_EDITOR) || 'null'); } catch (e) { inicial = null; }
  try {
    if (inicial && inicial.blocos) carregarBlocos(inicial.blocos); else carregarBlocos(CB.exemplos.pisca.blocos());
  } catch (e) { carregarBlocos(CB.exemplos.pisca.blocos()); }
  if (inicial) { modo = inicial.modo === 'c' ? 'c' : 'blocos'; nome = inicial.nome || nome; if (modo === 'c') code.value = inicial.c || ''; }
  else nome = CB.exemplos.pisca.nome;
  regenerar();
  ws.addChangeListener(e => {
    if (e.isUiEvent) return;
    regenerar(); guardarLocal();
    if (modo === 'blocos') marcarAlterado();
  });
  mostrarSeparador(modo === 'c' ? 'c' : 'blocos');
  desenharPlaca();
  window.addEventListener('resize', () => Blockly.svgResize(ws));
  window.CrietivaEditor = { ws, fonte, correr, parar, get vm() { return vm; }, io, get modo() { return modo; }, get usb() { return usb; } };
})();
