/* criETiva — HAL sobre o núcleo Arduino (ESP32 e ATmega328P). Ver hal.h.
 * A tradução dos terminais lógicos para pinos físicos está em boards/board_*.h.
 */
#include <Arduino.h>
#include "hal.h"
#include "vm.h"
#include "config.h"
#include "boards/board.h"

const uint8_t hal_board_id = BOARD_ID;
const char hal_board_name[] = BOARD_NAME;

void hal_init(void) {
  Serial.begin(SERIAL_BAUD);
  /* ESP32: o ADC fica com os valores por omissão do núcleo Arduino (12 bits, atenuação de 11 dB) */
  for (uint8_t i = 0; i < VM_NPINS; i++) pinMode(BOARD_PIN[i], INPUT);
}

int hal_serial_read(void) { return Serial.available() > 0 ? Serial.read() : -1; }
void hal_serial_write(const uint8_t *buf, uint16_t n) { Serial.write(buf, n); }

uint32_t hal_millis(void) { return millis(); }
uint32_t hal_micros(void) { return micros(); }
void hal_delay_us(uint16_t us) { delayMicroseconds(us); }

void hal_pin_mode(uint8_t idx, uint8_t mode) {
  uint8_t m = mode == PM_OUTPUT ? OUTPUT : mode == PM_INPUT_PULLUP ? INPUT_PULLUP : INPUT;
#if !BOARD_A0_HAS_PULLUP
  if (idx == 5 && m == INPUT_PULLUP) m = INPUT;
#endif
  pinMode(BOARD_PIN[idx], m);
}

void hal_pin_write(uint8_t idx, uint8_t level) { digitalWrite(BOARD_PIN[idx], level ? HIGH : LOW); }

uint8_t hal_pin_read(uint8_t idx) { return digitalRead(BOARD_PIN[idx]) == HIGH ? 1 : 0; }

uint16_t hal_adc10(uint8_t idx) {
#if defined(ESP32)
  /* tensão calibrada (mV) convertida para a escala de 10 bits do ATmega328P */
  uint32_t mv = analogReadMilliVolts(BOARD_PIN[idx]);
  uint32_t v = mv * 1024u / BOARD_ADC_MV;
  return (uint16_t)(v > 1023 ? 1023 : v);
#else
  return (uint16_t)analogRead(BOARD_PIN[idx]);
#endif
}

void hal_pwm(uint8_t idx, uint8_t duty) {
  if (duty) { analogWrite(BOARD_PIN[idx], duty); return; }
#if defined(__AVR__)
  /* no AVR, o digitalWrite desliga o temporizador do pino; a VM volta a configurar o pino a seguir */
  digitalWrite(BOARD_PIN[idx], LOW);
#endif
  /* no ESP32, o pinMode() que a VM chama a seguir liga o pino de novo à GPIO e larga o LEDC */
}
