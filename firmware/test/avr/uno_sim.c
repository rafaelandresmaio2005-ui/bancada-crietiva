/* Arduino Uno simulado (simavr): corre o firmware compilado e liga a UART a uma sessão de teste.
 *
 *   uno_sim <firmware.elf>
 *
 * stdin, uma ordem por linha:
 *   W <ms>        corre <ms> de tempo simulado
 *   S <hex ...>   envia bytes para a UART (um byte a cada 10 bits a 57 600 baud, como num cabo real)
 *   R             reset externo (como o DTR do Uno ao abrir a porta); a EEPROM mantém-se
 * stdout: "O <us> <byte>" por cada byte que o Arduino envia e "P <us> D7 <0|1>" quando o D7 muda.
 * Simula só o firmware: o bootloader do Uno (Optiboot) não está no simulador.
 * Compilar: gcc -O2 -o uno_sim uno_sim.c -I/usr/include/simavr -lsimavr   (apt install libsimavr-dev)
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "sim_avr.h"
#include "sim_elf.h"
#include "avr_uart.h"
#include "avr_ioport.h"
#include "sim_irq.h"

static avr_t *avr;
static avr_irq_t *uart_in;
static uint8_t q[1 << 16];
static unsigned qh, qt;
static avr_cycle_count_t next_tx;
#define F_CPU 16000000ull
#define BYTE_CYCLES 2778ull                 /* 10 bits a 57 600 baud = 173,6 µs */
static unsigned long long us(void) { return avr->cycle * 1000000ull / F_CPU; }

static void uart_out(struct avr_irq_t *irq, uint32_t value, void *param) { (void)irq; (void)param; printf("O %llu %u\n", us(), value & 0xFF); }
static void pin_d7(struct avr_irq_t *irq, uint32_t value, void *param) { (void)irq; (void)param; printf("P %llu D7 %u\n", us(), value ? 1 : 0); }

static void run_until(avr_cycle_count_t end) {
  while (avr->cycle < end) {
    if (qh != qt && avr->cycle >= next_tx) { avr_raise_irq(uart_in, q[qh++ & 0xFFFF]); next_tx = avr->cycle + BYTE_CYCLES; }
    int st = avr_run(avr);
    if (st == cpu_Done || st == cpu_Crashed) { printf("X %llu estado %d\n", us(), st); fflush(stdout); exit(3); }
  }
}

static void reset_externo(void) {
  avr_reset(avr);
  avr->data[0x54] = 1 << 1;                 /* MCUSR: EXTRF (reset pelo pino, como o DTR do Uno) */
}

int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "uso: uno_sim firmware.elf\n"); return 2; }
  elf_firmware_t f;
  memset(&f, 0, sizeof f);
  if (elf_read_firmware(argv[1], &f)) { fprintf(stderr, "não li %s\n", argv[1]); return 2; }
  strcpy(f.mmcu, "atmega328p");
  f.frequency = F_CPU;
  avr = avr_make_mcu_by_name(f.mmcu);
  avr_init(avr);
  avr_load_firmware(avr, &f);
  uint32_t fl = 0;
  avr_ioctl(avr, AVR_IOCTL_UART_GET_FLAGS('0'), &fl);
  fl &= ~AVR_UART_FLAG_STDIO;
  avr_ioctl(avr, AVR_IOCTL_UART_SET_FLAGS('0'), &fl);
  avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_OUTPUT), uart_out, NULL);
  uart_in = avr_io_getirq(avr, AVR_IOCTL_UART_GETIRQ('0'), UART_IRQ_INPUT);
  avr_irq_register_notify(avr_io_getirq(avr, AVR_IOCTL_IOPORT_GETIRQ('D'), 7), pin_d7, NULL);

  char line[1 << 16];
  while (fgets(line, sizeof line, stdin)) {
    if (line[0] == 'W') run_until(avr->cycle + (avr_cycle_count_t)(atof(line + 1) * (F_CPU / 1000)));
    else if (line[0] == 'S') { char *p = line + 1, *e; for (;;) { long v = strtol(p, &e, 16); if (e == p) break; q[qt++ & 0xFFFF] = (uint8_t)v; p = e; } }
    else if (line[0] == 'R') reset_externo();
    fflush(stdout);
  }
  return 0;
}
