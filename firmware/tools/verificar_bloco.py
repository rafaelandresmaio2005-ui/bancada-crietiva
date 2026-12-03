#!/usr/bin/env python3
"""criETiva — verifica o firmware do bloco MCU pela porta USB (protocolo IF-08, ver firmware/PROTOCOLO.md).

Uso:
  python3 verificar_bloco.py                     lista as portas série
  python3 verificar_bloco.py <porta>             PING + envia e corre um programa de teste
  python3 verificar_bloco.py <porta> --so-ping   só pergunta ao bloco quem é

O programa de teste só escreve texto no monitor série (não mexe em pinos) e fica guardado no
bloco até o site enviar outro. Precisa do pyserial (vem com o PlatformIO).
"""
import re
import struct
import sys
import time

import serial
import serial.tools.list_ports

# programa de teste: só escreve texto, não mexe em pinos
FONTE = """int n = 0;

void setup() {
  Serial.begin(57600);
  Serial.println("criETiva: programa de teste a correr");
}

void loop() {
  delay(1000);
  if (n < 3) {
    n = n + 1;
    Serial.print("passou ");
    Serial.print(n);
    Serial.println(" s");
  }
}
"""
# FONTE compilada pelo editor do site (site/mcu/crietiva-bc.js, bytecode v1); test/teste_verificar_bloco.py confirma
PROGRAMA = bytes.fromhex(
    "63455401aa0001000c00000046010001003a07004321000004435b000004401900440046040001000446050047246372"
    "6945546976613a2070726f6772616d61206465207465737465206120636f7272657247010a0100040100454400460900"
    "02e803500604460a00060001031f41a700460b0006000101103a05070004460c004707706173736f7520010004460d00"
    "060001ff501904010004460e004702207347010a010004010045")
TEXTO = "criETiva: programa de teste a correr\npassou 1 s\npassou 2 s\npassou 3 s\n"

PING, LOAD, RUN, ERRO, HELLO = 0x01, 0x03, 0x04, 0x90, 0x92
# avisos do sistema na porta série (núcleo Arduino-ESP32: "[E][Preferences.cpp:96] ...";
# ESP-IDF: "E (1234) nvs: ..."): no site, aparecem no monitor como se fossem texto do programa
AVISO = re.compile(r"\[[EWID]\]\[[^\]]+:\d+\]|(^|m)[EWI] \(\d+\) [^:]+:")
ESTADO = {0: "sem programa", 1: "a correr", 2: "parado", 3: "parado por erro"}


def crc16(data, c=0xFFFF):
    """CRC-16/CCITT-FALSE (polinómio 0x1021, início 0xFFFF)."""
    for b in data:
        c ^= b << 8
        for _ in range(8):
            c = ((c << 1) ^ 0x1021) & 0xFFFF if c & 0x8000 else (c << 1) & 0xFFFF
    return c


def trama(cmd, data=b""):
    corpo = bytes([cmd]) + struct.pack("<H", len(data)) + data
    return b"\x55\xaa" + corpo + struct.pack("<H", crc16(corpo))


class Bloco:
    def __init__(self, porta):
        s = serial.Serial()
        s.port, s.baudrate, s.timeout = porta, 57600, 0.02
        s.dtr = s.rts = False          # no ESP32 DevKit, DTR/RTS ligados mexem no EN e no IO0
        s.open()
        self.s, self.buf, self.texto, self.eventos = s, bytearray(), bytearray(), []
        self.linhas = []               # (instante, linha de texto) para medir o delay()
        self.avisos = []               # linhas com avisos do sistema (não deviam aparecer)

    def _ler(self):
        b = self.s.read(256)
        self.buf += b
        while True:
            i = self.buf.find(b"\x55\xaa")
            if i < 0:                  # texto do programa (fora das tramas)
                guarda = 1 if self.buf[-1:] == b"\x55" else 0
                self._texto(self.buf[:len(self.buf) - guarda])
                del self.buf[:len(self.buf) - guarda]
                return
            self._texto(self.buf[:i])
            del self.buf[:i]
            if len(self.buf) < 5:
                return
            n = self.buf[3] | self.buf[4] << 8
            if n > 64:                 # não é uma trama
                self._texto(self.buf[:2]); del self.buf[:2]; continue
            if len(self.buf) < 7 + n:
                return
            corpo = bytes(self.buf[2:5 + n])
            if crc16(corpo) != (self.buf[5 + n] | self.buf[6 + n] << 8):
                self._texto(self.buf[:2]); del self.buf[:2]; continue
            del self.buf[:7 + n]
            self.eventos.append((corpo[0], corpo[3:]))

    def _texto(self, b):
        if not b:
            return
        self.texto += b
        while b"\n" in self.texto:
            i = self.texto.index(b"\n")
            linha = self.texto[:i].decode("utf-8", "replace")
            self.linhas.append((time.monotonic(), linha))
            if AVISO.search(linha):
                self.avisos.append(linha.strip())
            del self.texto[:i + 1]

    def esperar(self, cmd, t):
        fim = time.monotonic() + t
        while time.monotonic() < fim:
            self._ler()
            for k, (c, d) in enumerate(self.eventos):
                if c == cmd:
                    del self.eventos[k]
                    return d
        return None

    def pedido(self, cmd, data=b"", t=1.0):
        self.s.write(trama(cmd, data))
        return self.esperar(cmd | 0x80, t)


def info(d):
    if d is None or len(d) < 19:
        return None
    return {
        "protocolo": d[1], "firmware": "%d.%d" % (d[2], d[3]), "bytecode": d[4],
        "estado": ESTADO.get(d[5], d[5]), "placa": d[6], "max": struct.unpack_from("<H", d, 7)[0],
        "programa": struct.unpack_from("<H", d, 9)[0],
        "ultimo_erro": (d[11], struct.unpack_from("<H", d, 12)[0], struct.unpack_from("<h", d, 14)[0]),
        "limites": tuple(d[16:19]), "nome": d[19:].decode("ascii", "replace"),
    }


def mostrar(i):
    print("  placa: %s (id %d)" % (i["nome"], i["placa"]))
    print("  firmware %s, protocolo %d, bytecode %d" % (i["firmware"], i["protocolo"], i["bytecode"]))
    print("  programa: %s, %d B (máximo %d B)" % (i["estado"], i["programa"], i["max"]))
    print("  limites: %d globais, %d células de pilha, %d chamadas" % i["limites"])
    if i["ultimo_erro"][0]:
        print("  último erro: código %d na linha %d (arg %d)" % i["ultimo_erro"])


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print("Portas série:")
        for p in serial.tools.list_ports.comports():
            print("  %s  %s" % (p.device, p.description))
        print("Uso: python3 verificar_bloco.py <porta> [--so-ping]")
        return 2
    b = Bloco(args[0])
    falhas = []

    # o ESP32 pode reiniciar ao abrir a porta: repetir o PING durante 5 s, como o site
    i, fim = None, time.monotonic() + 5
    while i is None and time.monotonic() < fim:
        i = info(b.pedido(PING, t=0.4))
    if i is None:
        print("O bloco não respondeu ao PING. Firmware não gravado, porta errada ou bloco em modo de gravação"
              " (carregar no EN/RESET).")
        return 1
    print("PING: o bloco respondeu.")
    mostrar(i)

    if "--so-ping" not in sys.argv:
        print("A enviar o programa de teste (%d B)..." % len(PROGRAMA))
        off = 0
        while off < len(PROGRAMA):
            parte = PROGRAMA[off:off + 62]
            r = b.pedido(LOAD, struct.pack("<H", off) + parte)
            if r is None or r[0] != 0 or struct.unpack_from("<H", r, 1)[0] != off + len(parte):
                falhas.append("LOAD em %d: resposta %s" % (off, None if r is None else r.hex()))
                break
            off += len(parte)
        if not falhas:
            b.texto.clear(); b.linhas.clear()      # o texto conta a partir do RUN
            r = b.pedido(RUN, struct.pack("<HH", len(PROGRAMA), crc16(PROGRAMA)), t=3.0)
            if r is None or r[0] != 0:
                falhas.append("RUN: resposta %s" % (None if r is None else r.hex()))
        if not falhas:
            b.esperar(-1, 4.5)     # recolhe o texto do programa durante 4,5 s
            texto = "".join(l + "\n" for _, l in b.linhas)
            print("Texto do programa:")
            for t, l in b.linhas:
                print("  [%6.3f s] %s" % (t - b.linhas[0][0], l))
            if texto != TEXTO:
                falhas.append("texto diferente do esperado: %r" % texto)
            else:
                dt = [b.linhas[k][0] - b.linhas[k - 1][0] for k in range(1, len(b.linhas))]
                print("  intervalos entre linhas: %s s (delay(1000) no programa)" % ", ".join("%.3f" % x for x in dt))
                if any(abs(x - 1.0) > 0.15 for x in dt):
                    falhas.append("intervalos fora de 1,000 ± 0,150 s")
            for c, d in b.eventos:
                if c == ERRO:
                    falhas.append("erro do programa: código %d, linha %d" % (d[0], struct.unpack_from("<H", d, 1)[0]))
        i = info(b.pedido(PING))
        if i is None:
            falhas.append("sem resposta ao PING final")
        else:
            print("PING final:")
            mostrar(i)
            if i["estado"] != "a correr" or i["programa"] != len(PROGRAMA):
                falhas.append("o PING final devia dizer «a correr» e %d B" % len(PROGRAMA))

    b.esperar(-1, 0.2)
    if b.avisos:
        falhas.append("o bloco escreveu avisos do sistema na porta série (no site aparecem no monitor):\n    "
                      + "\n    ".join(b.avisos))
    print("RESULTADO: " + ("OK" if not falhas else "FALHOU\n  " + "\n  ".join(falhas)))
    return 0 if not falhas else 1


if __name__ == "__main__":
    sys.exit(main())
