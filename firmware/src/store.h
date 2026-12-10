/* criETiva — onde fica guardado o programa do aluno (bytecode).
 *
 * Regra do D2.a: o registo "programa válido" (comprimento + CRC) só é escrito depois de o CRC do
 * programa completo ser verificado. Se a transferência falhar a meio, no arranque seguinte não há
 * programa válido (ou continua o anterior, conforme a placa) e o bloco não corre lixo.
 *
 * Implementações: store_esp32.cpp (NVS), store_avr.cpp (flash 005E00h–007DFFh via Optiboot),
 * store_eeprom.c (EEPROM, Arduino Uno/Nano normal), test/host/hal_host.c (memória).
 */
#ifndef CRIETIVA_STORE_H
#define CRIETIVA_STORE_H

#include <stdint.h>
#include <stdbool.h>

#ifdef __cplusplus
extern "C" {
#endif

bool store_begin(void);                                           /* nova transferência (invalida o programa guardado) */
bool store_write(uint16_t off, const uint8_t *data, uint16_t n);  /* escritas sequenciais a partir de 0 */
bool store_flush(void);                                           /* termina as escritas pendentes */
bool store_commit(uint16_t len, uint16_t crc);                    /* grava o registo de programa válido */
bool store_saved(uint16_t *len);                                  /* no arranque: há programa válido? */
uint8_t store_byte(uint16_t addr);                                /* lê o programa (para a máquina virtual) */

#ifdef __cplusplus
}
#endif
#endif
