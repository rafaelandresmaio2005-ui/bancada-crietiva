/* criETiva — protocolo IF-08 (porta série USB, 57 600 baud 8N1).
 *
 * Trama: 0x55 0xAA | CMD (1 B) | LEN (2 B, little-endian) | DATA (LEN ≤ 64 B) | CRC (2 B, little-endian)
 * CRC-16/CCITT-FALSE (polinómio 0x1021, valor inicial 0xFFFF) sobre CMD, LEN e DATA.
 * Especificação completa: firmware/PROTOCOLO.md.
 */
#ifndef CRIETIVA_PROTO_H
#define CRIETIVA_PROTO_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define PROTO_SYNC1 0x55
#define PROTO_SYNC2 0xAA
#define PROTO_MAX_DATA 64
#define PROTO_TIMEOUT_MS 250      /* intervalo máximo entre bytes da mesma trama */

/* Comandos (computador -> bloco); a resposta tem o mesmo código com o bit 7 ligado */
enum { CMD_PING = 0x01, CMD_STOP = 0x02, CMD_LOAD = 0x03, CMD_RUN = 0x04 };
/* Mensagens espontâneas (bloco -> computador) */
enum { EVT_NAK = 0xFF, EVT_ERROR = 0x90, EVT_HELLO = 0x92 };
/* Estado na resposta (1.º byte de DATA) */
enum {
  ST_OK = 0, ST_UNKNOWN = 1, ST_LENGTH = 2, ST_SEQUENCE = 3, ST_TOO_BIG = 4, ST_CRC = 5,
  ST_PROGRAM = 6, ST_STORE = 7, ST_NO_PROGRAM = 8
};

uint16_t crc16_update(uint16_t crc, uint8_t b);
void proto_init(void);
void proto_feed(uint8_t b);                                     /* chama fw_frame() quando chega uma trama válida */
void proto_send(uint8_t cmd, const uint8_t *data, uint16_t len);

/* Implementado em fw.c */
void fw_frame(uint8_t cmd, const uint8_t *data, uint16_t len);

#ifdef __cplusplus
}
#endif
#endif
