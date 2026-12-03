#!/usr/bin/env python3
"""criETiva — testa o tools/verificar_bloco.py sem placa.

1. O programa de teste embutido no script (PROGRAMA) tem de ser o que o editor do site gera hoje a
   partir da FONTE (se o compilador mudar, o script tem de ser atualizado).
2. O script corre contra o firmware compilado para o PC (test/host/fw_host live), ligado por um
   pseudo-terminal como se fosse a porta USB, e tem de acabar com RESULTADO: OK.

Uso: make -C test/host && python3 test/teste_verificar_bloco.py   (precisa do Node e do pyserial)
"""
import importlib.util
import json
import os
import subprocess
import sys
import tty

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.normpath(os.path.join(AQUI, "..", ".."))
SCRIPT = os.path.join(RAIZ, "firmware", "tools", "verificar_bloco.py")
FW = os.path.join(AQUI, "host", "fw_host")

sys.dont_write_bytecode = True               # não deixar __pycache__ em tools/
spec = importlib.util.spec_from_file_location("verificar_bloco", SCRIPT)
vb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vb)

COMPILAR = """
const path = require('path'), raiz = process.argv[1];
require(path.join(raiz, 'site/mcu/crietiva-c.js'));
require(path.join(raiz, 'site/mcu/crietiva-bc.js'));
let fonte = '';
process.stdin.on('data', d => fonte += d).on('end', () =>
  process.stdout.write(Buffer.from(globalThis.CrietivaBC.compile(fonte)).toString('hex')));
"""

falhas = 0
gerado = subprocess.run(["node", "-e", COMPILAR, RAIZ], input=vb.FONTE.encode(), capture_output=True, check=True).stdout.decode()
if bytes.fromhex(gerado) == vb.PROGRAMA:
    print("ok   programa de teste igual ao que o editor do site gera (%d B)" % len(vb.PROGRAMA))
else:
    falhas += 1
    print("FALHA o programa de teste do script já não é o que o editor gera; PROGRAMA devia ser:")
    print(json.dumps(gerado))

avisos = ["[E][Preferences.cpp:96] remove(): nvs_erase_key fail: len NOT_FOUND",
          "[  1234][E][Preferences.cpp:50] begin(): nvs_open failed: NOT_FOUND",
          "\x1b[0;31mE (1234) nvs: nvs_open failed\x1b[0m"]
normais = ["passou 1 s", "criETiva: programa de teste a correr", "[E] [x] E (1) y", "valor (12) : 3"]
if all(vb.AVISO.search(a) for a in avisos) and not any(vb.AVISO.search(t) for t in normais):
    print("ok   deteção dos avisos do sistema (Arduino-ESP32 e ESP-IDF)")
else:
    falhas += 1
    print("FALHA deteção dos avisos do sistema")

m, s = os.openpty()
tty.setraw(m)
tty.setraw(s)
fw = subprocess.Popen([FW, "live"], stdin=m, stdout=m)
try:
    r = subprocess.run([sys.executable, SCRIPT, os.ttyname(s)], capture_output=True, text=True, timeout=60)
finally:
    fw.terminate()
    fw.wait()
if r.returncode == 0 and "RESULTADO: OK" in r.stdout:
    print("ok   verificar_bloco.py contra o firmware no PC (PING, LOAD, RUN, texto e delay)")
else:
    falhas += 1
    print("FALHA verificar_bloco.py contra o firmware no PC:\n" + r.stdout + r.stderr)

sys.exit(1 if falhas else 0)
