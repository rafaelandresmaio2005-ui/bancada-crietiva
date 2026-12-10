/* criETiva — Arduino Uno ou Nano normal (ATmega328P a 16 MHz, 5 V, bootloader de origem).
 *
 * Serve para testar o editor do site e o firmware antes de haver PCB do bloco MCU. Os terminais do
 * bloco são os pinos do Arduino com o mesmo nome (D2, D7, D8, D9, D10 e A0), por isso a tabela é a
 * identidade, como no bloco MCU.
 *
 * O bootloader de origem do Uno (Optiboot 4.4) e o do Nano antigo não têm do_spm e não deixam o
 * firmware gravar na flash: aqui o programa do aluno fica na EEPROM do ATmega328P (store_eeprom.c),
 * com o máximo de 1016 B em vez de 8 KB. Chega para os exemplos do editor (o maior, o semáforo, tem
 * 208 B).
 */
#ifndef CRIETIVA_BOARD_ARDUINO_UNO_H
#define CRIETIVA_BOARD_ARDUINO_UNO_H

#define BOARD_ID 3
#define BOARD_NAME "Arduino Uno/Nano (programa na EEPROM)"

/*                                    D2  D7  D8  D9  D10  A0 */
static const uint8_t BOARD_PIN[6] = { 2,  7,  8,  9,  10,  14 };

#define BOARD_A0_HAS_PULLUP 1
/* analogRead nativo do ATmega328P: 10 bits, referência AVcc = 5 V */

#endif
