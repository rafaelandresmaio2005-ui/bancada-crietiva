/* criETiva — limites da máquina virtual e versão do firmware, por família de microcontrolador. */
#ifndef CRIETIVA_CONFIG_H
#define CRIETIVA_CONFIG_H

#define FW_VERSION_MAJOR 0
#define FW_VERSION_MINOR 2

#define PROTO_VERSION 1
#define SERIAL_BAUD 57600        /* D2.a: 57 600 baud 8N1 */

/* Placa: no PlatformIO escolhe-se com -DBOARD_... (platformio.ini). O Arduino IDE não tem essa opção:
 * um ATmega328P com o núcleo Arduino e sem placa definida é um Arduino Uno ou Nano normal. */
#if defined(ARDUINO) && defined(__AVR_ATmega328P__) && !defined(BOARD_CRIETIVA_MCU) && !defined(BOARD_ARDUINO_UNO)
#  define BOARD_ARDUINO_UNO
#endif

/* Onde fica o programa do aluno (store.h):
 *   bloco MCU criETiva  flash 005E00h–007DFFh, 8 KB (store_avr.cpp, precisa do Optiboot 8)
 *   ESP32 DevKit        NVS, 8 KB (store_esp32.cpp)
 *   Arduino Uno/Nano    EEPROM, 1016 B (store_eeprom.c): o bootloader de origem não grava na flash
 */
#if defined(BOARD_ARDUINO_UNO) && !defined(CET_STORE_EEPROM)
#  define CET_STORE_EEPROM 1
#endif
#if defined(CET_STORE_EEPROM)
#  define EE_SIZE 1024           /* EEPROM do ATmega328P */
#  define EE_PROG 8              /* o programa começa a seguir ao registo de programa válido */
#  define PROG_MAX (EE_SIZE - EE_PROG)   /* 1016 B */
#else
#  define PROG_MAX 8192          /* 8 KB de programa */
#endif

#if defined(__AVR__)
/* ATmega328P: 2 KB de RAM no total */
#  define VM_STACK 64            /* células de 32 bits na pilha de dados (inclui variáveis locais) */
#  define VM_GLOBALS 48          /* variáveis globais */
#  define VM_CALLS 16            /* chamadas encadeadas */
#  define VM_SLICE 64            /* instruções entre cada leitura da porta série */
#else
#  define VM_STACK 255
#  define VM_GLOBALS 255
#  define VM_CALLS 64
#  define VM_SLICE 512
#endif

#endif
