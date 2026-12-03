/* criETiva — programa do aluno no ESP32 (ver store.h).
 *
 * O programa recebido fica numa cópia em RAM (a VM lê-o daí) e, depois de o CRC ser verificado, é
 * gravado na NVS (memória não volátil do ESP32, biblioteca Preferences). O registo (comprimento +
 * CRC) é escrito por último; no arranque o CRC volta a ser verificado antes de o programa correr.
 */
#if defined(ESP32)
#include <Arduino.h>
#include <Preferences.h>
#include <string.h>
#include "store.h"
#include "proto.h"
#include "config.h"

static uint8_t prog[PROG_MAX];
static Preferences prefs;
static const char *NS = "crietiva";

bool store_begin(void) { return true; }   /* o programa anterior continua na NVS até ao commit */

bool store_write(uint16_t off, const uint8_t *data, uint16_t n) {
  if ((uint32_t)off + n > PROG_MAX) return false;
  memcpy(prog + off, data, n);
  return true;
}

bool store_flush(void) { return true; }

bool store_commit(uint16_t len, uint16_t crc) {
  if (!prefs.begin(NS, false)) return false;
  /* isKey() antes do remove(): apagar uma chave que não existe (na 1.ª gravação) faz o núcleo escrever
   * um erro na porta série, que é a mesma do protocolo, e o texto ia parar ao monitor do site */
  if (prefs.isKey("len")) prefs.remove("len");    /* invalida primeiro: se faltar a energia a meio, não fica lixo válido */
  if (prefs.isKey("prog")) prefs.remove("prog");  /* liberta espaço antes de gravar o novo */
  bool ok = prefs.putBytes("prog", prog, len) == len;
  ok = ok && prefs.putUShort("crc", crc) == 2;
  ok = ok && prefs.putUShort("len", len) == 2;
  prefs.end();
  return ok;
}

bool store_saved(uint16_t *len) {
  if (!prefs.begin(NS, true)) return false;              /* ainda não há nada gravado */
  uint16_t n = prefs.getUShort("len", 0), crc = prefs.getUShort("crc", 0);
  bool ok = n > 0 && n <= PROG_MAX && prefs.getBytes("prog", prog, n) == n;
  prefs.end();
  if (!ok) return false;
  uint16_t c = 0xFFFF;
  for (uint16_t i = 0; i < n; i++) c = crc16_update(c, prog[i]);
  if (c != crc) return false;
  *len = n;
  return true;
}

uint8_t store_byte(uint16_t addr) { return addr < PROG_MAX ? prog[addr] : 0; }
#endif
