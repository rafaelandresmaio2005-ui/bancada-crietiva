/* criETiva — bloco MCU da criETiva (ATmega328P a 16 MHz, 5 V, Optiboot), esquemático de 2-11-2026.
 *
 * Os terminais do bloco têm o mesmo número que os pinos do Arduino Uno (D2, D7, D8, D9, D10, A0),
 * por isso a tabela é a identidade. Também serve para testar num Arduino Uno com o Optiboot 8
 * (ver README.md: o Optiboot original do Uno não tem do_spm e não consegue gravar o programa).
 */
#ifndef CRIETIVA_BOARD_CRIETIVA_MCU_H
#define CRIETIVA_BOARD_CRIETIVA_MCU_H

#define BOARD_ID 2
#define BOARD_NAME "Bloco MCU criETiva (ATmega328P)"

/*                                    D2  D7  D8  D9  D10  A0 */
static const uint8_t BOARD_PIN[6] = { 2,  7,  8,  9,  10,  14 };

#define BOARD_A0_HAS_PULLUP 1
/* analogRead nativo do ATmega328P: 10 bits, referência AVcc = 5 V */

#endif
