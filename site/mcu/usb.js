/* criETiva USB — envia o programa para o bloco MCU real por Web Serial (Chrome/Edge, HTTPS).
 *
 * Protocolo IF-08 a 57 600 baud 8N1 (firmware/PROTOCOLO.md):
 *   trama = 0x55 0xAA | CMD | LEN (2 B, LE) | DATA (≤ 64 B) | CRC-16/CCITT-FALSE (2 B, LE)
 *   PING 0x01, STOP 0x02, LOAD 0x03 (deslocamento + ≤ 62 B), RUN 0x04 (comprimento + CRC do programa)
 * O texto do Serial.print chega fora das tramas e vai para o monitor série.
 *
 * Uso:
 *   const usb = new CrietivaUSB({ onTexto, onErro, onEstado });
 *   await usb.ligar();                       // pede a porta ao utilizador
 *   await usb.enviar(bytecode, pct => ...);  // bytecode de CrietivaBC.compile
 *   await usb.parar(); await usb.desligar();
 */
(function (root) {
  'use strict';

  const CMD = { PING: 0x01, STOP: 0x02, LOAD: 0x03, RUN: 0x04 };
  const EVT = { NAK: 0xFF, ERRO: 0x90, HELLO: 0x92 };
  const BAUD = 57600;
  const CHUNK = 62;                       // 64 B de DATA menos os 2 B do deslocamento
  const ESTADO_VM = ['sem programa', 'a correr', 'parado', 'parado por erro'];

  const PIN_NAME = p => p === 14 ? 'A0' : 'D' + p;
  /* As mesmas frases que o interpretador do site (crietiva-c.js) mostra para os mesmos erros */
  const ERROS = {
    textos: {
      1: () => 'divisão por zero',
      2: () => 'divisão por zero (resto)',
      3: () => 'raiz quadrada de um número negativo',
      4: a => 'o pino ' + a + ' não existe no bloco MCU (terminais: D2, D7, D8, D9, D10 e A0)',
      5: () => 'A0 é só entrada analógica no bloco MCU',
      6: () => 'analogRead só funciona em A0',
      7: a => 'analogWrite (PWM) só funciona em D9 e D10; ' + PIN_NAME(a) + ' não tem PWM',
      8: () => 'modo inválido em pinMode (usa INPUT, OUTPUT ou INPUT_PULLUP)',
      9: () => 'map com intervalo de entrada vazio',
      10: () => 'demasiadas chamadas encadeadas (recursão sem fim?)',
      11: () => 'a memória do bloco acabou (demasiadas variáveis locais ou chamadas encadeadas)',
      12: () => 'o programa no bloco está corrompido; volta a enviá-lo',
      13: () => 'o programa não serve para esta versão do firmware do bloco'
    },
    mensagem(code, arg) { const f = this.textos[code]; return f ? f(arg) : 'erro ' + code + ' no bloco'; }
  };
  /* Estado devolvido pelo bloco a um comando */
  const ST = {
    1: 'o bloco não conhece este comando (firmware antigo?)',
    2: 'trama com tamanho errado',
    3: 'a transferência perdeu-se a meio; tenta outra vez',
    4: 'o programa é grande demais para o bloco',
    5: 'erro de transmissão (CRC); tenta outra vez',
    6: 'o bloco recusou o programa (versão do firmware diferente da do site?)',
    7: 'o bloco não conseguiu gravar o programa (no ATmega328P é preciso o Optiboot 8, com do_spm, e os bits de bloqueio a 0x2F)',
    8: 'o bloco não tem nenhum programa guardado'
  };

  function crc16(bytes, crc = 0xFFFF) {
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i] << 8;
      for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc;
  }
  function trama(cmd, data) {
    data = data || [];
    const f = new Uint8Array(7 + data.length);
    f[0] = 0x55; f[1] = 0xAA; f[2] = cmd; f[3] = data.length & 0xFF; f[4] = data.length >> 8;
    f.set(data, 5);
    const c = crc16(f.subarray(2, 5 + data.length));
    f[5 + data.length] = c & 0xFF; f[6 + data.length] = c >> 8;
    return f;
  }
  const u16 = (d, i) => d[i] | (d[i + 1] << 8);
  const i16 = (d, i) => (u16(d, i) << 16) >> 16;

  function lerInfo(d) {                   // PONG / HELLO
    return {
      protocolo: d[1], firmware: d[2] + '.' + d[3], bytecode: d[4], estado: d[5],
      get estadoTxt() { return ESTADO_VM[this.estado] || '?'; },
      placa: d[6], maxPrograma: u16(d, 7), programa: u16(d, 9),
      erro: d[11] ? { code: d[11], line: u16(d, 12), arg: i16(d, 14) } : null,
      maxGlobais: d[16], pilha: d[17], chamadas: d[18],
      nome: new TextDecoder().decode(Uint8Array.from(d.slice(19)))
    };
  }

  class CrietivaUSB {
    constructor(cb) {
      this.cb = cb || {};
      this.port = null; this.reader = null; this.info = null;
      this.rx = []; this.espera = null; this.sincronizado = false;
      this.dec = new TextDecoder();
      this.ocupado = false;
    }
    static suportado() { return typeof navigator !== 'undefined' && 'serial' in navigator; }
    get ligado() { return !!this.port; }

    async ligar() {
      if (this.port) return this.info;
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: BAUD, dataBits: 8, stopBits: 1, parity: 'none', bufferSize: 4096 });
      this.port = port; this.sincronizado = false; this.rx = [];
      // Sem DTR/RTS ativos: no ESP32 DevKit não fica em modo de gravação nem em reset
      try { await port.setSignals({ dataTerminalReady: false, requestToSend: false }); } catch (e) { /* sem suporte: ignora */ }
      this.ler();
      // O ESP32 pode reiniciar ao abrir a porta: dá-lhe até ~3 s para responder
      let info = null;
      for (let i = 0; i < 6 && !info; i++) { try { info = await this.pedido(CMD.PING, [], 500, 1); } catch (e) { /* tenta outra vez */ } }
      if (!info) { await this.desligar(); throw new Error('o bloco não respondeu: confirma que tem o firmware da criETiva e que escolheste a porta certa'); }
      this.info = lerInfo(info);
      this.estado();
      return this.info;
    }

    async desligar() {
      const port = this.port; this.port = null; this.info = null;
      try { if (this.reader) await this.reader.cancel(); } catch (e) { /* já fechado */ }
      try { if (port) await port.close(); } catch (e) { /* já fechado */ }
      this.reader = null;
      if (this.espera) { this.espera.rej(new Error('ligação fechada')); this.espera = null; }
      this.estado();
    }

    estado() { if (this.cb.onEstado) this.cb.onEstado(this); }

    async ler() {
      const port = this.port;
      while (port && port.readable && this.port === port) {
        this.reader = port.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await this.reader.read();
            if (done) break;
            if (value) this.receber(value);
          }
        } catch (e) {
          // cabo desligado ou erro de leitura
          if (this.port === port) { this.reader.releaseLock(); this.reader = null; await this.desligar(); if (this.cb.onTexto) this.cb.onTexto('\n[o bloco desligou-se]\n'); return; }
        } finally { try { this.reader && this.reader.releaseLock(); } catch (e) { /* ok */ } }
      }
    }

    /* separa as tramas do texto do Serial.print (o texto nunca contém 0x55 0xAA, que não é UTF-8 válido) */
    receber(bytes) {
      for (const b of bytes) this.rx.push(b);
      const rx = this.rx;
      let texto = [];
      const sair = () => { if (texto.length && this.sincronizado && this.cb.onTexto) this.cb.onTexto(this.dec.decode(Uint8Array.from(texto), { stream: true })); texto = []; };
      let i = 0;
      while (i < rx.length) {
        if (rx[i] !== 0x55) { texto.push(rx[i]); i++; continue; }
        if (i + 1 >= rx.length) break;                     // falta o 2.º byte de sincronismo
        if (rx[i + 1] !== 0xAA) { texto.push(rx[i]); i++; continue; }
        if (i + 5 > rx.length) break;
        const len = u16(rx, i + 3);
        if (len > 64) { texto.push(rx[i]); i++; continue; }
        if (i + 7 + len > rx.length) break;                 // trama incompleta: espera pelo resto
        const corpo = rx.slice(i + 2, i + 5 + len);
        if (crc16(corpo) !== u16(rx, i + 5 + len)) { texto.push(rx[i]); i++; continue; }
        sair();
        this.trama(rx[i + 2], rx.slice(i + 5, i + 5 + len));
        i += 7 + len;
      }
      sair();
      this.rx = rx.slice(i);
    }

    trama(cmd, data) {
      this.sincronizado = true;               // a partir da 1.ª trama válida, o texto é do programa
      if (cmd === EVT.ERRO) {
        const e = { code: data[0], line: u16(data, 1), arg: i16(data, 3) };
        e.msg = (e.line ? 'Linha ' + e.line + ': ' : '') + ERROS.mensagem(e.code, e.arg);
        if (this.info) this.info.estado = 3;
        if (this.cb.onErro) this.cb.onErro(e);
        this.estado();
        return;
      }
      if (cmd === EVT.HELLO) {                  // o bloco reiniciou (por exemplo, o botão de reset)
        const antes = this.info;
        this.info = lerInfo(data);
        if (antes && this.cb.onTexto) this.cb.onTexto('\n[o bloco reiniciou]\n');
        this.estado();
        return;
      }
      if (this.espera && (cmd === (this.espera.cmd | 0x80) || cmd === EVT.NAK)) {
        const w = this.espera; this.espera = null; clearTimeout(w.t);
        w.res({ cmd, data });
      }
    }

    async escrever(bytes) {
      const w = this.port.writable.getWriter();
      try { await w.write(bytes); } finally { w.releaseLock(); }
    }

    /* envia um comando e espera pela resposta; repete se houver erro de transmissão ou se não vier resposta */
    async pedido(cmd, data, timeout = 1000, tentativas = 3) {
      let ultimo = null;
      for (let k = 0; k < tentativas; k++) {
        if (!this.port) throw new Error('o bloco não está ligado');
        const r = await new Promise((res, rej) => {
          const t = setTimeout(() => { this.espera = null; res(null); }, timeout);
          this.espera = { cmd, res, rej, t };
          this.escrever(trama(cmd, data)).catch(e => { clearTimeout(t); this.espera = null; rej(e); });
        });
        if (!r) { ultimo = new Error('o bloco não respondeu'); continue; }
        if (r.cmd === EVT.NAK || r.data[0] === 5) { ultimo = new Error(ST[r.data[0]] || 'erro ' + r.data[0]); continue; }
        if (r.data[0] !== 0) throw new Error(ST[r.data[0]] || 'o bloco respondeu com o erro ' + r.data[0]);
        return r.data;
      }
      throw ultimo;
    }

    async enviar(bc, progresso) {
      if (this.ocupado) throw new Error('já está a enviar');
      this.ocupado = true;
      try {
        const info = this.info;
        if (info.bytecode !== bc[3]) throw new Error('o firmware do bloco usa o bytecode v' + info.bytecode + ' e o site gera v' + bc[3] + ': atualiza o firmware');
        if (bc.length > info.maxPrograma) throw new Error('o programa ocupa ' + bc.length + ' bytes e o bloco só aceita ' + info.maxPrograma);
        const nG = u16(bc, 6);
        if (nG > info.maxGlobais) throw new Error('o programa tem ' + nG + ' variáveis globais e o bloco só aceita ' + info.maxGlobais);
        let recomecos = 0;
        for (let off = 0; off < bc.length; off += CHUNK) {
          const parte = bc.subarray(off, off + CHUNK);
          const d = new Uint8Array(2 + parte.length);
          d[0] = off & 0xFF; d[1] = off >> 8; d.set(parte, 2);
          // se uma trama se perder a meio, recomeça a transferência do início (o bloco só aceita por ordem)
          try { await this.pedido(CMD.LOAD, d, 1000, off === 0 ? 3 : 1); }
          catch (e) { if (off === 0 || ++recomecos > 2) throw e; off = -CHUNK; continue; }
          if (progresso) progresso(Math.min(1, (off + parte.length) / bc.length));
        }
        const c = crc16(bc);
        await this.pedido(CMD.RUN, [bc.length & 0xFF, bc.length >> 8, c & 0xFF, c >> 8], 3000, 1);   // a gravação pode demorar
        this.sincronizado = true;
        this.info.estado = 1; this.info.programa = bc.length; this.info.erro = null;
        this.estado();
      } finally { this.ocupado = false; }
    }

    async parar() {
      await this.pedido(CMD.STOP, []);
      if (this.info) this.info.estado = 2;
      this.estado();
    }
  }

  CrietivaUSB.ERROS = ERROS;
  CrietivaUSB.trama = trama;
  CrietivaUSB.crc16 = crc16;
  root.CrietivaUSB = CrietivaUSB;
  if (typeof module !== 'undefined' && module.exports) module.exports = { CrietivaUSB, ERROS, trama, crc16 };
})(typeof window !== 'undefined' ? window : globalThis);
