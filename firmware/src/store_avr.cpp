/* criETiva — programa do aluno no ATmega328P (ver store.h).
 *
 * Programa: flash 005E00h–007DFFh (8 KB, 64 páginas de 128 B), logo abaixo do Optiboot, escrita
 * com a função do_spm do Optiboot (o firmware corre na secção de aplicação e não pode executar SPM
 * diretamente). Decisão de 3-12-2026: o D2.a tinha 004000h–005FFFh, que só deixava 16 KB para o
 * firmware; assim ficam 24 064 B (000000h–005DFFh).
 * As páginas de 007000h a 007DFFh estão na secção NRWW: enquanto são escritas o CPU fica parado
 * (alguns ms), o que não faz mal porque as interrupções já estão desligadas durante a escrita.
 * Registo de programa válido: 5 bytes na EEPROM (marca, comprimento, CRC), escritos só depois de o
 * CRC do programa completo ser verificado. [proposta: o D2.a não diz onde fica o registo]
 *
 * Requisitos: Optiboot 8 ou mais recente com do_spm, com a secção de arranque de 512 B em 7E00h
 * (fusível alto 0xDE), e bits de bloqueio que deixem a aplicação ler a secção de arranque (0x2F:
 * o Optiboot fica protegido contra escrita; com o 0x0F do Uno, o firmware não consegue ler a
 * versão do Optiboot). O Optiboot 4.4 do Arduino Uno não tem do_spm. Em qualquer destes casos
 * store_begin() falha e o site mostra a mensagem correspondente. Para um Arduino Uno ou Nano com o
 * bootloader de origem há o ambiente "uno", que guarda o programa na EEPROM (store_eeprom.c).
 */
#include "config.h"
#if defined(__AVR__) && !defined(CET_STORE_EEPROM)   /* no Arduino Uno/Nano normal: store_eeprom.c */
#include <avr/io.h>
#include <avr/pgmspace.h>
#include <avr/eeprom.h>
#include <avr/boot.h>
#include <avr/interrupt.h>
#include <string.h>
#include "store.h"
#include "proto.h"
#include "config.h"

#define PROG_BASE 0x5E00u                     /* 005E00h–007DFFh */
#define PAGE SPM_PAGESIZE                     /* 128 B no ATmega328P */
#define BOOT_START (FLASHEND + 1u - 512u)     /* Optiboot: 7E00h */

static_assert(PROG_BASE % PAGE == 0, "a zona do programa tem de começar numa página");
static_assert(PROG_BASE + PROG_MAX <= BOOT_START, "a zona do programa não pode entrar no Optiboot");

/* do_spm do Optiboot: "rjmp do_spm" no 2.º endereço da secção de arranque (512 B em 7E00h) */
typedef void (*do_spm_t)(uint16_t address, uint8_t command, uint16_t data);
#ifndef OPTIBOOT_DO_SPM_WORD
#  define OPTIBOOT_DO_SPM_WORD ((FLASHEND - 511 + 2) >> 1)
#endif
static const do_spm_t do_spm = (do_spm_t)OPTIBOOT_DO_SPM_WORD;

/* EEPROM: [0] marca, [1..2] comprimento, [3..4] CRC */
#define EE_MAGIC ((uint8_t *)0)
#define EE_LEN ((uint16_t *)1)
#define EE_CRC ((uint16_t *)3)
#define MAGIC 0xC7

static uint8_t page[PAGE];
static uint16_t page_addr = 0xFFFF;          /* deslocamento da página em memória (0xFFFF = nenhuma) */

static bool optiboot_has_spm(void) {
  /* o Optiboot guarda a versão na última palavra da flash: (major << 8) | minor */
  uint16_t v = pgm_read_word(FLASHEND - 1);
  uint8_t major = (uint8_t)(v >> 8);
  return v != 0xFFFF && major >= 8;
}

static void spm(uint16_t addr, uint8_t cmd, uint16_t data) {
  uint8_t sreg = SREG;
  cli();
  eeprom_busy_wait();
  do_spm(addr, cmd, data);
  SREG = sreg;
}

static bool write_page(void) {
  if (page_addr == 0xFFFF) return true;
  uint16_t a = (uint16_t)(PROG_BASE + page_addr);
  spm(a, __BOOT_PAGE_ERASE, 0);
  for (uint16_t i = 0; i < PAGE; i += 2) spm((uint16_t)(a + i), __BOOT_PAGE_FILL, (uint16_t)(page[i] | ((uint16_t)page[i + 1] << 8)));
  spm(a, __BOOT_PAGE_WRITE, 0);
  bool ok = memcmp_P(page, (const void *)a, PAGE) == 0;
  page_addr = 0xFFFF;
  return ok;
}

bool store_begin(void) {
  if (!optiboot_has_spm()) return false;
  eeprom_update_byte(EE_MAGIC, 0xFF);        /* invalida o programa guardado */
  page_addr = 0xFFFF;
  return true;
}

bool store_write(uint16_t off, const uint8_t *data, uint16_t n) {
  if ((uint32_t)off + n > PROG_MAX) return false;
  while (n--) {
    uint16_t pa = (uint16_t)(off & ~(PAGE - 1));
    if (pa != page_addr) {
      if (!write_page()) return false;
      memset(page, 0xFF, PAGE);
      page_addr = pa;
    }
    page[off & (PAGE - 1)] = *data++;
    off++;
  }
  return true;
}

bool store_flush(void) { return write_page(); }

bool store_commit(uint16_t len, uint16_t crc) {
  eeprom_update_word(EE_LEN, len);
  eeprom_update_word(EE_CRC, crc);
  eeprom_update_byte(EE_MAGIC, MAGIC);       /* por último */
  return eeprom_read_byte(EE_MAGIC) == MAGIC && eeprom_read_word(EE_LEN) == len && eeprom_read_word(EE_CRC) == crc;
}

bool store_saved(uint16_t *len) {
  if (eeprom_read_byte(EE_MAGIC) != MAGIC) return false;
  uint16_t n = eeprom_read_word(EE_LEN), crc = eeprom_read_word(EE_CRC);
  if (n == 0 || n > PROG_MAX) return false;
  uint16_t c = 0xFFFF;
  for (uint16_t i = 0; i < n; i++) c = crc16_update(c, pgm_read_byte(PROG_BASE + i));
  if (c != crc) return false;
  *len = n;
  return true;
}

uint8_t store_byte(uint16_t addr) { return addr < PROG_MAX ? pgm_read_byte(PROG_BASE + addr) : 0; }
#endif
