/* criETiva — protocolo IF-08: receção e envio de tramas (ver proto.h). */
#include "proto.h"
#include "hal.h"

uint16_t crc16_update(uint16_t crc, uint8_t b) {
  crc ^= (uint16_t)b << 8;
  for (uint8_t k = 0; k < 8; k++) crc = (crc & 0x8000) ? (uint16_t)((crc << 1) ^ 0x1021) : (uint16_t)(crc << 1);
  return crc;
}

enum { S_SYNC1, S_SYNC2, S_CMD, S_LEN1, S_LEN2, S_DATA, S_CRC1, S_CRC2 };
static uint8_t st, cmd;
static uint16_t len, pos, crc, rx_crc;
static uint8_t data[PROTO_MAX_DATA];
static uint32_t last;

void proto_init(void) { st = S_SYNC1; last = cet_hal_millis(); }

void proto_feed(uint8_t b) {
  uint32_t now = cet_hal_millis();
  if (st != S_SYNC1 && (uint32_t)(now - last) > PROTO_TIMEOUT_MS) st = S_SYNC1;   /* trama interrompida */
  last = now;
  switch (st) {
    case S_SYNC1: if (b == PROTO_SYNC1) st = S_SYNC2; break;
    case S_SYNC2: st = b == PROTO_SYNC2 ? S_CMD : (b == PROTO_SYNC1 ? S_SYNC2 : S_SYNC1); break;
    case S_CMD: cmd = b; crc = crc16_update(0xFFFF, b); st = S_LEN1; break;
    case S_LEN1: len = b; crc = crc16_update(crc, b); st = S_LEN2; break;
    case S_LEN2:
      len |= (uint16_t)b << 8; crc = crc16_update(crc, b); pos = 0;
      if (len > PROTO_MAX_DATA) { uint8_t s = ST_LENGTH; proto_send(EVT_NAK, &s, 1); st = S_SYNC1; }
      else st = len ? S_DATA : S_CRC1;
      break;
    case S_DATA: data[pos++] = b; crc = crc16_update(crc, b); if (pos == len) st = S_CRC1; break;
    case S_CRC1: rx_crc = b; st = S_CRC2; break;
    case S_CRC2:
      rx_crc |= (uint16_t)b << 8; st = S_SYNC1;
      if (rx_crc == crc) fw_frame(cmd, data, len);
      else { uint8_t s = ST_CRC; proto_send(EVT_NAK, &s, 1); }
      break;
  }
}

void proto_send(uint8_t c, const uint8_t *d, uint16_t n) {
  uint8_t h[5] = { PROTO_SYNC1, PROTO_SYNC2, c, (uint8_t)(n & 0xFF), (uint8_t)(n >> 8) };
  uint16_t k = 0xFFFF;
  for (uint8_t i = 2; i < 5; i++) k = crc16_update(k, h[i]);
  for (uint16_t i = 0; i < n; i++) k = crc16_update(k, d[i]);
  uint8_t t[2] = { (uint8_t)(k & 0xFF), (uint8_t)(k >> 8) };
  cet_hal_serial_write(h, 5);
  if (n) cet_hal_serial_write(d, n);
  cet_hal_serial_write(t, 2);
}
