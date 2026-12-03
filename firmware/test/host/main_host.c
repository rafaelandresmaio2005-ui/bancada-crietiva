/* criETiva — corre o firmware no PC.
 *
 *   fw_host run <programa.bin> <ms>     corre o bytecode durante <ms> de tempo virtual; escreve o
 *                                        texto do Serial.print e, no fim, uma linha "#ERRO código linha arg"
 *   fw_host proto <ms>                  lê tramas IF-08 do stdin (como se viessem do site) e escreve
 *                                        no stdout tudo o que o bloco envia (texto e tramas)
 *   fw_host live                        o mesmo, em tempo real (usado por test/browser_test.js)
 */
#define _DEFAULT_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include "fw.h"
#include "vm.h"
#include "config.h"

extern uint64_t host_now_us;
extern FILE *host_in, *host_out;
void host_store_set(const uint8_t *d, uint16_t n);

static void advance(void) {
  /* sem delay: cada fatia de instruções conta 100 µs; com delay: salta para o fim da espera */
  if (vm.state == VM_RUNNING && vm.waiting) {
    uint64_t start = vm.wait_in_us ? (uint64_t)vm.wait_start : (uint64_t)vm.wait_start * 1000u;
    uint64_t len = vm.wait_in_us ? (uint64_t)vm.wait_len : (uint64_t)vm.wait_len * 1000u;
    /* wait_start está em 32 bits: reconstrói a parte alta a partir do relógio atual */
    uint64_t base = host_now_us - ((uint32_t)host_now_us - (uint32_t)start);
    if (!vm.wait_in_us) base = host_now_us - ((uint32_t)(host_now_us / 1000u) - (uint32_t)start) * 1000u;
    uint64_t end = base + len;
    host_now_us = end > host_now_us ? end : host_now_us + 1;
  } else host_now_us += 100;
}

int main(int argc, char **argv) {
  extern int host_adc;
  const char *adc = getenv("HOST_ADC");
  if (adc) host_adc = atoi(adc);
  if (argc >= 4 && !strcmp(argv[1], "run")) {
    FILE *f = fopen(argv[2], "rb");
    if (!f) { perror(argv[2]); return 2; }
    static uint8_t buf[PROG_MAX + 1];
    size_t n = fread(buf, 1, sizeof buf, f); fclose(f);
    if (n > PROG_MAX) { fprintf(stderr, "programa grande demais\n"); return 2; }
    uint64_t end = (uint64_t)atol(argv[3]) * 1000u;
    host_out = stdout;
    host_store_set(buf, (uint16_t)n);
    if (vm_check((uint16_t)n) != VM_OK) { printf("#PROGRAMA_INVALIDO\n"); return 1; }
    vm_start((uint16_t)n);
    while (host_now_us < end && vm.state == VM_RUNNING) {
      vm_run(VM_SLICE);
      if (vm.state == VM_RUNNING) advance();
    }
    if (vm.state == VM_ERROR) printf("#ERRO %d %d %d\n", vm.err, vm.line, vm.err_arg);
    return 0;
  }
  if (argc >= 3 && !strcmp(argv[1], "proto")) {
    uint64_t end = (uint64_t)atol(argv[2]) * 1000u;
    host_in = stdin; host_out = stdout;
    fw_setup();
    while (host_now_us < end) {
      fw_loop();
      advance();
    }
    return 0;
  }
  if (argc >= 2 && !strcmp(argv[1], "live")) {
    /* tempo real, stdin/stdout como porta série (para o teste do site no browser) */
    extern int host_live;
    host_live = 1;
    fcntl(0, F_SETFL, fcntl(0, F_GETFL) | O_NONBLOCK);
    fw_setup();
    for (;;) { fw_loop(); if (vm.state != VM_RUNNING || vm.waiting) usleep(200); }
  }
  fprintf(stderr, "uso: fw_host run <programa.bin> <ms> | fw_host proto <ms>\n");
  return 2;
}
