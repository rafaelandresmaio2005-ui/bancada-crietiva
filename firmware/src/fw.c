/* criETiva — firmware do bloco MCU: liga o protocolo IF-08 à máquina virtual e ao armazenamento.
 * Portátil: o main.cpp de cada plataforma só chama fw_setup() e fw_loop().
 */
#include <string.h>
#include "fw.h"
#include "config.h"
#include "hal.h"
#include "store.h"
#include "proto.h"
#include "vm.h"

static bool loading;          /* há uma transferência (LOAD) em curso */
static uint16_t expected;     /* próximo deslocamento esperado */

/* PONG / HELLO: estado, versões, placa, tamanho máximo e último erro */
static void send_info(uint8_t code) {
  uint8_t d[PROTO_MAX_DATA];
  uint8_t n = 0;
  d[n++] = ST_OK;
  d[n++] = PROTO_VERSION;
  d[n++] = FW_VERSION_MAJOR;
  d[n++] = FW_VERSION_MINOR;
  d[n++] = VM_BC_VERSION;
  d[n++] = (uint8_t)vm.state;
  d[n++] = cet_hal_board_id;
  d[n++] = (uint8_t)(PROG_MAX & 0xFF); d[n++] = (uint8_t)(PROG_MAX >> 8);
  d[n++] = (uint8_t)(vm.len & 0xFF); d[n++] = (uint8_t)(vm.len >> 8);
  d[n++] = vm.err;
  d[n++] = (uint8_t)(vm.line & 0xFF); d[n++] = (uint8_t)(vm.line >> 8);
  d[n++] = (uint8_t)((uint16_t)vm.err_arg & 0xFF); d[n++] = (uint8_t)((uint16_t)vm.err_arg >> 8);
  d[n++] = (uint8_t)VM_GLOBALS;
  d[n++] = (uint8_t)VM_STACK;
  d[n++] = (uint8_t)VM_CALLS;
  for (const char *s = cet_hal_board_name; *s && n < PROTO_MAX_DATA; s++) d[n++] = (uint8_t)*s;
  proto_send(code, d, n);
}

static void reply(uint8_t cmd, uint8_t status) { proto_send((uint8_t)(cmd | 0x80), &status, 1); }

static uint16_t stored_crc(uint16_t len) {
  uint16_t c = 0xFFFF;
  for (uint16_t i = 0; i < len; i++) c = crc16_update(c, store_byte(i));
  return c;
}

void fw_frame(uint8_t cmd, const uint8_t *data, uint16_t len) {
  switch (cmd) {
    case CMD_PING:
      send_info(CMD_PING | 0x80);
      return;

    case CMD_STOP:
      vm_stop();
      reply(cmd, ST_OK);
      return;

    case CMD_LOAD: {
      if (len < 2) { reply(cmd, ST_LENGTH); return; }
      uint16_t off = (uint16_t)(data[0] | ((uint16_t)data[1] << 8));
      uint16_t n = (uint16_t)(len - 2);
      if (off == 0) {                         /* nova transferência: para o programa e invalida o guardado */
        vm_stop();
        vm.state = VM_IDLE;
        vm.len = 0;
        if (!store_begin()) { loading = false; reply(cmd, ST_STORE); return; }
        loading = true; expected = 0;
      }
      if (!loading || off != expected) { reply(cmd, ST_SEQUENCE); return; }
      if ((uint32_t)off + n > PROG_MAX) { loading = false; reply(cmd, ST_TOO_BIG); return; }
      if (!store_write(off, data + 2, n)) { loading = false; reply(cmd, ST_STORE); return; }
      expected = (uint16_t)(off + n);
      uint8_t r[3] = { ST_OK, (uint8_t)(expected & 0xFF), (uint8_t)(expected >> 8) };
      proto_send(CMD_LOAD | 0x80, r, 3);
      return;
    }

    case CMD_RUN: {
      uint16_t plen;
      if (len == 0) {                         /* volta a correr o programa guardado */
        if (!store_saved(&plen) || vm_check(plen) != VM_OK) { reply(cmd, ST_NO_PROGRAM); return; }
        reply(cmd, ST_OK);
        vm_start(plen);
        return;
      }
      if (len != 4) { reply(cmd, ST_LENGTH); return; }
      plen = (uint16_t)(data[0] | ((uint16_t)data[1] << 8));
      uint16_t pcrc = (uint16_t)(data[2] | ((uint16_t)data[3] << 8));
      if (!loading || plen != expected) { reply(cmd, ST_SEQUENCE); return; }
      loading = false;
      if (!store_flush()) { reply(cmd, ST_STORE); return; }
      if (stored_crc(plen) != pcrc) { reply(cmd, ST_CRC); return; }
      if (vm_check(plen) != VM_OK) { reply(cmd, ST_PROGRAM); return; }
      if (!store_commit(plen, pcrc)) { reply(cmd, ST_STORE); return; }   /* só agora o programa fica válido */
      reply(cmd, ST_OK);
      vm_start(plen);
      return;
    }
  }
  reply(cmd, ST_UNKNOWN);
}

void fw_setup(void) {
  cet_hal_init();
  proto_init();
  memset(&vm, 0, sizeof vm);
  vm.state = VM_IDLE;
  uint16_t len;
  if (store_saved(&len) && vm_check(len) == VM_OK) vm_start(len);
  send_info(EVT_HELLO);
}

void fw_loop(void) {
  int b;
  uint8_t n = 0;
  while (n++ < 64 && (b = cet_hal_serial_read()) >= 0) proto_feed((uint8_t)b);
  vm_run(VM_SLICE);
  if (vm.state == VM_ERROR && !vm.err_sent) {
    uint8_t d[5] = { vm.err, (uint8_t)(vm.line & 0xFF), (uint8_t)(vm.line >> 8),
                     (uint8_t)((uint16_t)vm.err_arg & 0xFF), (uint8_t)((uint16_t)vm.err_arg >> 8) };
    proto_send(EVT_ERROR, d, 5);
    vm.err_sent = true;
    vm_stop();
  }
}
