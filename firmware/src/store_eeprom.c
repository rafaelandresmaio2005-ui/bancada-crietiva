/* criETiva — programa do aluno na EEPROM (Arduino Uno ou Nano normal; ver store.h e config.h).
 *
 * O bootloader de origem destas placas não tem do_spm, por isso o firmware não pode gravar na flash
 * como no bloco MCU (store_avr.cpp). A EEPROM do ATmega328P (1024 B) chega para os programas do
 * editor e não precisa de mudar o bootloader.
 *
 * EEPROM: [0] marca, [1..2] comprimento, [3..4] CRC (little-endian), [5..7] livres,
 *         [8..1023] programa (PROG_MAX = 1016 B).
 * A marca é apagada no início de cada transferência e só volta a ser escrita depois de o CRC do
 * programa completo ser verificado (regra do D2.a); no arranque o CRC é verificado outra vez.
 * A marca é diferente da do store_avr.cpp (0xC7), para que um registo de uma versão não seja lido
 * pela outra se o mesmo chip passar de uma para a outra.
 * Cada byte que muda demora ≈ 3,4 ms a gravar: uma trama LOAD de 62 B demora até ≈ 0,2 s a
 * responder (o site espera 1 s). Só se gravam os bytes que mudam, o que poupa a EEPROM
 * (100 000 escritas por byte, segundo a folha de dados).
 */
#include "config.h"
#if defined(CET_STORE_EEPROM)
#include "store.h"
#include "proto.h"
#include "hal.h"

#define EE_MAGIC 0
#define EE_LEN 1
#define EE_CRC 3
#define MAGIC 0xE7

static uint16_t ee_read16(uint16_t a) { return (uint16_t)(cet_hal_ee_read(a) | ((uint16_t)cet_hal_ee_read((uint16_t)(a + 1)) << 8)); }
static void ee_write16(uint16_t a, uint16_t v) { cet_hal_ee_write(a, (uint8_t)(v & 0xFF)); cet_hal_ee_write((uint16_t)(a + 1), (uint8_t)(v >> 8)); }

bool store_begin(void) {
  cet_hal_ee_write(EE_MAGIC, 0xFF);           /* invalida o programa guardado */
  return cet_hal_ee_read(EE_MAGIC) == 0xFF;
}

bool store_write(uint16_t off, const uint8_t *data, uint16_t n) {
  if ((uint32_t)off + n > PROG_MAX) return false;
  for (uint16_t i = 0; i < n; i++) {
    uint16_t a = (uint16_t)(EE_PROG + off + i);
    cet_hal_ee_write(a, data[i]);
    if (cet_hal_ee_read(a) != data[i]) return false;
  }
  return true;
}

bool store_flush(void) { return true; }       /* a EEPROM é escrita byte a byte: não há nada pendente */

bool store_commit(uint16_t len, uint16_t crc) {
  ee_write16(EE_LEN, len);
  ee_write16(EE_CRC, crc);
  cet_hal_ee_write(EE_MAGIC, MAGIC);          /* por último */
  return cet_hal_ee_read(EE_MAGIC) == MAGIC && ee_read16(EE_LEN) == len && ee_read16(EE_CRC) == crc;
}

bool store_saved(uint16_t *len) {
  if (cet_hal_ee_read(EE_MAGIC) != MAGIC) return false;
  uint16_t n = ee_read16(EE_LEN), crc = ee_read16(EE_CRC);
  if (n == 0 || n > PROG_MAX) return false;
  uint16_t c = 0xFFFF;
  for (uint16_t i = 0; i < n; i++) c = crc16_update(c, cet_hal_ee_read((uint16_t)(EE_PROG + i)));
  if (c != crc) return false;
  *len = n;
  return true;
}

uint8_t store_byte(uint16_t addr) { return addr < PROG_MAX ? cet_hal_ee_read((uint16_t)(EE_PROG + addr)) : 0; }
#endif
