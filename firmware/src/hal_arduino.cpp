/* criETiva — HAL sobre o núcleo Arduino (ESP32 e ATmega328P). Ver hal.h.
 * A tradução dos terminais lógicos para pinos físicos está em boards/board_*.h.
 */
#include <Arduino.h>
#include "hal.h"
#include "vm.h"
#include "config.h"
#include "boards/board.h"
#if defined(CET_STORE_EEPROM)
#include <avr/eeprom.h>
#endif

const uint8_t cet_hal_board_id = BOARD_ID;
const char cet_hal_board_name[] = BOARD_NAME;

void cet_hal_init(void) {
  Serial.begin(SERIAL_BAUD);
  /* ESP32: o ADC fica com os valores por omissão do núcleo Arduino (12 bits, atenuação de 11 dB) */
  for (uint8_t i = 0; i < VM_NPINS; i++) pinMode(BOARD_PIN[i], INPUT);
}

int cet_hal_serial_read(void) { return Serial.available() > 0 ? Serial.read() : -1; }
void cet_hal_serial_write(const uint8_t *buf, uint16_t n) { Serial.write(buf, n); }

uint32_t cet_hal_millis(void) { return millis(); }
uint32_t cet_hal_micros(void) { return micros(); }
void cet_hal_delay_us(uint16_t us) { delayMicroseconds(us); }

void cet_hal_pin_mode(uint8_t idx, uint8_t mode) {
  uint8_t m = mode == PM_OUTPUT ? OUTPUT : mode == PM_INPUT_PULLUP ? INPUT_PULLUP : INPUT;
#if !BOARD_A0_HAS_PULLUP
  if (idx == 5 && m == INPUT_PULLUP) m = INPUT;
#endif
  pinMode(BOARD_PIN[idx], m);
}

void cet_hal_pin_write(uint8_t idx, uint8_t level) { digitalWrite(BOARD_PIN[idx], level ? HIGH : LOW); }

uint8_t cet_hal_pin_read(uint8_t idx) { return digitalRead(BOARD_PIN[idx]) == HIGH ? 1 : 0; }

uint16_t cet_hal_adc10(uint8_t idx) {
#if defined(ESP32)
  /* tensão calibrada (mV) convertida para a escala de 10 bits do ATmega328P */
  uint32_t mv = analogReadMilliVolts(BOARD_PIN[idx]);
  uint32_t v = mv * 1024u / BOARD_ADC_MV;
  return (uint16_t)(v > 1023 ? 1023 : v);
#else
  return (uint16_t)analogRead(BOARD_PIN[idx]);
#endif
}

#if defined(CET_STORE_EEPROM)
uint8_t cet_hal_ee_read(uint16_t addr) { return eeprom_read_byte((const uint8_t *)addr); }
/* cada byte que muda demora ≈ 3,4 ms a gravar; as interrupções (porta série, millis) continuam a funcionar */
void cet_hal_ee_write(uint16_t addr, uint8_t v) { eeprom_update_byte((uint8_t *)addr, v); }
#endif

void cet_hal_pwm(uint8_t idx, uint8_t duty) {
  if (duty) { analogWrite(BOARD_PIN[idx], duty); return; }
#if defined(__AVR__)
  /* no AVR, o digitalWrite desliga o temporizador do pino; a VM volta a configurar o pino a seguir */
  digitalWrite(BOARD_PIN[idx], LOW);
#endif
  /* no ESP32, o pinMode() que a VM chama a seguir liga o pino de novo à GPIO e larga o LEDC */
}
