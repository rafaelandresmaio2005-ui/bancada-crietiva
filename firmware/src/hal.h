/* criETiva — camada de abstração do hardware (HAL).
 *
 * Os pinos são sempre os 6 terminais lógicos do bloco MCU, por índice:
 *   0 = D2, 1 = D7, 2 = D8, 3 = D9 (PWM), 4 = D10 (PWM), 5 = A0
 * Cada placa traduz o índice para o pino físico na sua tabela (boards/board_*.h). Para mudar do
 * ESP32 para a placa da criETiva só muda a tabela e a implementação do armazenamento (store.h).
 *
 * Implementações: hal_arduino.cpp (ESP32 e ATmega328P, com o núcleo Arduino) e
 * test/host/hal_host.c (PC, para os testes).
 * O prefixo cet_ evita colisões com as bibliotecas do ESP-IDF (que já têm, por exemplo, hal_init).
 */
#ifndef CRIETIVA_HAL_H
#define CRIETIVA_HAL_H

#include <stdint.h>
#include <stdbool.h>

#ifdef __cplusplus
extern "C" {
#endif

void cet_hal_init(void);

/* Porta série (USB) */
int cet_hal_serial_read(void);                               /* -1 se não houver byte */
void cet_hal_serial_write(const uint8_t *buf, uint16_t n);

/* Tempo */
uint32_t cet_hal_millis(void);
uint32_t cet_hal_micros(void);
void cet_hal_delay_us(uint16_t us);                          /* espera ativa curta (< 1 ms) */

/* Pinos (índice lógico 0..5) */
void cet_hal_pin_mode(uint8_t idx, uint8_t mode);            /* PM_INPUT, PM_OUTPUT, PM_INPUT_PULLUP */
void cet_hal_pin_write(uint8_t idx, uint8_t level);
uint8_t cet_hal_pin_read(uint8_t idx);
uint16_t cet_hal_adc10(uint8_t idx);                         /* 0..1023, proporcional à tensão de referência da placa */
void cet_hal_pwm(uint8_t idx, uint8_t duty);                 /* 1..254 liga o PWM; 0 desliga-o (o pino fica como estava) */

/* EEPROM (só nas placas que guardam lá o programa: Arduino Uno/Nano, ver store_eeprom.c) */
uint8_t cet_hal_ee_read(uint16_t addr);
void cet_hal_ee_write(uint16_t addr, uint8_t v);             /* só escreve se o byte mudar */

/* Identificação da placa (resposta ao PING) */
extern const uint8_t cet_hal_board_id;
extern const char cet_hal_board_name[];

#ifdef __cplusplus
}
#endif
#endif
