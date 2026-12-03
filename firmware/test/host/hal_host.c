/* criETiva — HAL e armazenamento de teste, para correr o firmware num PC (gcc).
 *
 * Tempo virtual: quando a VM está num delay(), o relógio salta para o fim da espera, por isso um
 * programa de minutos corre em milissegundos. A porta série é o stdin/stdout.
 * Entradas simuladas: digitalRead devolve 1 só com pull-up; analogRead(A0) devolve HOST_ADC (512).
 */
#define _DEFAULT_SOURCE
#include <stdio.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <errno.h>
#include "hal.h"
#include "store.h"
#include "proto.h"
#include "config.h"
#include "vm.h"

uint64_t host_now_us = 0;
int host_live = 0;                 /* 1 = relógio real e stdin não bloqueante (modo "live") */
static uint64_t live_us(void) { struct timespec ts; clock_gettime(CLOCK_MONOTONIC, &ts); return (uint64_t)ts.tv_sec * 1000000u + (uint64_t)ts.tv_nsec / 1000u; }
static uint64_t live_t0;
static uint64_t now_us(void) { if (!host_live) return host_now_us; if (!live_t0) live_t0 = live_us(); return live_us() - live_t0; }
int host_adc = 512;
FILE *host_in = NULL;
FILE *host_out = NULL;

const uint8_t cet_hal_board_id = 99;
const char cet_hal_board_name[] = "PC (teste)";

static uint8_t mode[VM_NPINS];

void cet_hal_init(void) {}
int cet_hal_serial_read(void) {
  if (host_live) { unsigned char c; ssize_t r = read(0, &c, 1); return r == 1 ? c : -1; }
  if (!host_in) return -1;
  int c = fgetc(host_in); return c == EOF ? -1 : c;
}
void cet_hal_serial_write(const uint8_t *buf, uint16_t n) {
  if (host_live) { while (n) { ssize_t w = write(1, buf, n); if (w <= 0) { if (errno == EAGAIN) continue; return; } buf += w; n -= (uint16_t)w; } return; }
  fwrite(buf, 1, n, host_out ? host_out : stdout);
}
uint32_t cet_hal_millis(void) { return (uint32_t)(now_us() / 1000u); }
uint32_t cet_hal_micros(void) { return (uint32_t)now_us(); }
void cet_hal_delay_us(uint16_t us) { if (host_live) usleep(us); else host_now_us += us; }
void cet_hal_pin_mode(uint8_t idx, uint8_t m) { mode[idx] = m; }
void cet_hal_pin_write(uint8_t idx, uint8_t level) { (void)idx; (void)level; }
uint8_t cet_hal_pin_read(uint8_t idx) { return mode[idx] == PM_INPUT_PULLUP; }
uint16_t cet_hal_adc10(uint8_t idx) { (void)idx; return (uint16_t)host_adc; }
void cet_hal_pwm(uint8_t idx, uint8_t duty) { (void)idx; (void)duty; }

/* armazenamento em memória; "saved" simula a memória não volátil */
static uint8_t prog[PROG_MAX];
static uint16_t saved_len, saved_crc;
static int saved_ok;
bool store_begin(void) { saved_ok = 0; return true; }
bool store_write(uint16_t off, const uint8_t *d, uint16_t n) { if ((uint32_t)off + n > PROG_MAX) return false; memcpy(prog + off, d, n); return true; }
bool store_flush(void) { return true; }
bool store_commit(uint16_t len, uint16_t crc) { saved_len = len; saved_crc = crc; saved_ok = 1; return true; }
bool store_saved(uint16_t *len) { if (!saved_ok) return false; *len = saved_len; return true; }
uint8_t store_byte(uint16_t a) { return a < PROG_MAX ? prog[a] : 0; }

/* usado pelo programa de teste para carregar o bytecode diretamente */
void host_store_set(const uint8_t *d, uint16_t n) { memcpy(prog, d, n); saved_len = n; saved_ok = 1; }
