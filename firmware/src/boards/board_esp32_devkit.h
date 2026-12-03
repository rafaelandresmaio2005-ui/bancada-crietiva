/* criETiva — protótipo com ESP32 DevKit (ESP32-WROOM-32, 30 ou 38 pinos).
 *
 * Remapeamento dos terminais do bloco MCU para GPIO do ESP32. Para usar outros pinos, muda só
 * esta tabela (a ordem é sempre D2, D7, D8, D9, D10, A0).
 *
 * Escolha dos GPIO: evitam-se os pinos de arranque (0, 2, 5, 12, 15), os da flash (6 a 11) e os da
 * UART0/USB (1 e 3). D9 e D10 (PWM) usam o LEDC, que funciona em qualquer GPIO de saída.
 * A0 = GPIO34 (ADC1_CH6; o ADC2 não funciona com o Wi-Fi ligado). O GPIO34 é só entrada e não
 * tem pull-up interno: pinMode(A0, INPUT_PULLUP) fica sem pull-up nesta placa.
 *
 * ATENÇÃO: o ESP32 funciona a 3,3 V e os pinos NÃO toleram 5 V. Com o ESP32, alimenta os blocos
 * de teste a partir do pino 3V3 da placa, não do bloco bateria de 5 V. As saídas dão 3,3 V
 * (no bloco final dão 5 V).
 */
#ifndef CRIETIVA_BOARD_ESP32_DEVKIT_H
#define CRIETIVA_BOARD_ESP32_DEVKIT_H

#define BOARD_ID 1
#define BOARD_NAME "ESP32 DevKit (prototipo)"

/*                                    D2  D7  D8  D9  D10  A0 */
static const uint8_t BOARD_PIN[6] = { 27, 26, 25, 33, 32,  34 };

#define BOARD_A0_HAS_PULLUP 0
/* analogRead: 0..1023 proporcional a 0..BOARD_ADC_MV (no bloco final é 0..5 V) */
#define BOARD_ADC_MV 3300

#endif
