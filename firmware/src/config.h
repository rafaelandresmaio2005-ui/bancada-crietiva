/* criETiva — limites da máquina virtual e versão do firmware, por família de microcontrolador. */
#ifndef CRIETIVA_CONFIG_H
#define CRIETIVA_CONFIG_H

#define FW_VERSION_MAJOR 0
#define FW_VERSION_MINOR 1

#define PROTO_VERSION 1
#define PROG_MAX 8192            /* 8 KB de programa (D2.a: flash 004000h–005FFFh no ATmega328P) */
#define SERIAL_BAUD 57600        /* D2.a: 57 600 baud 8N1 */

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
