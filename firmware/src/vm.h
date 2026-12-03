/* criETiva — máquina virtual do bloco MCU (interpretador de bytecode).
 *
 * Código portátil (C99): não depende do Arduino nem do microcontrolador. Fala com o hardware só
 * através de hal.h (pinos, tempo, porta série) e store.h (onde está guardado o programa).
 *
 * O bytecode é gerado no browser por site/mcu/crietiva-bc.js. Os códigos de operação (OP_*) e de
 * sistema (SYS_*) têm de ser iguais aos de lá. Formato completo em firmware/PROTOCOLO.md.
 */
#ifndef CRIETIVA_VM_H
#define CRIETIVA_VM_H

#include <stdint.h>
#include <stdbool.h>
#include "config.h"

#ifdef __cplusplus
extern "C" {
#endif

#define VM_BC_VERSION 1
#define VM_HEADER 12

/* Pinos lógicos do bloco MCU (iguais em todas as placas; a placa traduz para o pino físico) */
#define VM_NPINS 6
#define VM_PIN_A0 14
extern const uint8_t VM_PIN_NUM[VM_NPINS];      /* 2, 7, 8, 9, 10, 14 */

enum { PM_INPUT = 0, PM_OUTPUT = 1, PM_INPUT_PULLUP = 2 };

enum {
  OP_NOP = 0x00, OP_PUSH8 = 0x01, OP_PUSH16 = 0x02, OP_PUSH32 = 0x03, OP_POP = 0x04, OP_DUP = 0x05,
  OP_LDG = 0x06, OP_STG = 0x07, OP_LDL = 0x08, OP_STL = 0x09,
  OP_ADD = 0x10, OP_SUB = 0x11, OP_MUL = 0x12, OP_DIV = 0x13, OP_MOD = 0x14, OP_AND = 0x15, OP_OR = 0x16, OP_XOR = 0x17,
  OP_SHL = 0x18, OP_SHR = 0x19, OP_NEG = 0x1A, OP_BNOT = 0x1B, OP_LNOT = 0x1C,
  OP_EQ = 0x1D, OP_NE = 0x1E, OP_LT = 0x1F, OP_GT = 0x20, OP_LE = 0x21, OP_GE = 0x22,
  OP_FADD = 0x28, OP_FSUB = 0x29, OP_FMUL = 0x2A, OP_FDIV = 0x2B, OP_FNEG = 0x2C,
  OP_FEQ = 0x2D, OP_FNE = 0x2E, OP_FLT = 0x2F, OP_FGT = 0x30, OP_FLE = 0x31, OP_FGE = 0x32,
  OP_I2F = 0x33, OP_F2I = 0x34, OP_FBOOL = 0x35,
  OP_W8S = 0x38, OP_W8U = 0x39, OP_W16S = 0x3A, OP_W16U = 0x3B, OP_BOOL = 0x3C,
  OP_JMP = 0x40, OP_JZ = 0x41, OP_JNZ = 0x42, OP_CALL = 0x43, OP_ENTER = 0x44, OP_RET = 0x45,
  OP_LINE = 0x46, OP_PRINTS = 0x47,
  OP_SYS = 0x50
};

enum {
  SYS_PINMODE = 1, SYS_DIGITALWRITE = 2, SYS_DIGITALREAD = 3, SYS_ANALOGREAD = 4, SYS_ANALOGWRITE = 5,
  SYS_DELAY = 6, SYS_DELAYUS = 7, SYS_MILLIS = 8, SYS_MICROS = 9, SYS_MAP = 10, SYS_FMAP = 11,
  SYS_RANDOM1 = 12, SYS_RANDOM2 = 13, SYS_RANDOMSEED = 14, SYS_POW = 15, SYS_SQRT = 16,
  SYS_ABS = 17, SYS_FABS = 18, SYS_MIN = 19, SYS_MAX = 20, SYS_FMIN = 21, SYS_FMAX = 22,
  SYS_CONSTRAIN = 23, SYS_FCONSTRAIN = 24, SYS_PRINTI = 25, SYS_PRINTU = 26, SYS_PRINTF = 27
};

/* Erros em tempo de execução (o site traduz para as mesmas frases do interpretador do browser) */
enum {
  VM_OK = 0,
  ERR_DIV0 = 1, ERR_MOD0 = 2, ERR_SQRT_NEG = 3, ERR_PIN = 4, ERR_A0_OUT = 5, ERR_ADC_PIN = 6,
  ERR_PWM_PIN = 7, ERR_MODE = 8, ERR_MAP = 9, ERR_CALLS = 10, ERR_STACK = 11, ERR_CODE = 12, ERR_PROGRAM = 13
};

typedef enum { VM_IDLE = 0, VM_RUNNING = 1, VM_STOPPED = 2, VM_ERROR = 3 } vm_state_t;

typedef struct {
  uint8_t mode, level, duty;     /* duty: 0 = sem PWM; 1..254 = PWM ativo */
  uint8_t hw_ok;                 /* o hardware já foi configurado para este modo */
} vm_pin_t;

typedef struct {
  vm_state_t state;
  uint16_t len, pc, line;
  uint8_t sp, fp, csp;
  uint16_t nglobals;
  uint8_t err;
  int16_t err_arg;
  bool err_sent;
  bool waiting, wait_in_us;
  uint32_t wait_start, wait_len; /* delay(): espera não bloqueante, para a porta série continuar a ser lida */
  uint32_t t0_ms, t0_us;         /* millis() e micros() contam desde o início do programa, como no site */
  uint32_t seed;
  vm_pin_t pins[VM_NPINS];
  int32_t stack[VM_STACK];
  int32_t globals[VM_GLOBALS];
  struct { uint16_t ret; uint8_t fp; uint8_t pad; } calls[VM_CALLS];
} vm_t;

extern vm_t vm;

/* Prepara o programa guardado (len bytes). Devolve VM_OK ou ERR_PROGRAM. */
uint8_t vm_check(uint16_t len);
/* Arranca o programa guardado (já verificado com vm_check). */
void vm_start(uint16_t len);
/* Para o programa e põe todos os pinos em entrada. */
void vm_stop(void);
/* Corre até `budget` instruções (ou até ficar à espera de um delay). */
void vm_run(uint16_t budget);

#ifdef __cplusplus
}
#endif
#endif
