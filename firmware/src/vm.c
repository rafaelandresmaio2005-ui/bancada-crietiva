/* criETiva — máquina virtual do bloco MCU (ver vm.h).
 *
 * Semântica: a mesma do interpretador do site (site/mcu/crietiva-c.js). Onde o site usa números
 * de vírgula flutuante de 64 bits do JavaScript, aqui as contas são feitas com inteiros de 32 bits
 * (com volta, como no C) e floats de 32 bits. As diferenças estão listadas em firmware/README.md.
 */
#include <string.h>
#include <math.h>
#include "vm.h"
#include "hal.h"
#include "store.h"

const uint8_t VM_PIN_NUM[VM_NPINS] = { 2, 7, 8, 9, 10, VM_PIN_A0 };
#define IDX_A0 5

vm_t vm;

/* No AVR, as funções pequenas mais usadas não são copiadas para cada instrução (poupa flash) */
#if defined(__AVR__)
#  define SMALL __attribute__((noinline))
#else
#  define SMALL
#endif

/* ---------------- utilitários ---------------- */
static float c2f(int32_t c) { float f; memcpy(&f, &c, 4); return f; }
static int32_t f2c(float f) { int32_t c; memcpy(&c, &f, 4); return c; }

SMALL static void fail(uint8_t err, int32_t arg) {
  if (vm.state != VM_RUNNING) return;
  vm.state = VM_ERROR;
  vm.err = err;
  vm.err_arg = (int16_t)(arg < -32768 ? -32768 : arg > 32767 ? 32767 : arg);
  vm.err_sent = false;
}

SMALL static void push(int32_t v) {
  if (vm.sp >= VM_STACK) { fail(ERR_STACK, 0); return; }
  vm.stack[vm.sp++] = v;
}
SMALL static int32_t pop(void) {
  if (vm.sp == 0) { fail(ERR_STACK, 0); return 0; }
  return vm.stack[--vm.sp];
}
SMALL static float popf(void) { return c2f(pop()); }
SMALL static void pushf(float f) { push(f2c(f)); }

/* float -> inteiro como Math.trunc + volta de 32 bits (__w do site); NaN e infinito dão 0 */
SMALL static int32_t ftoi(float f) {
  if (f != f || f > 3.4e38f || f < -3.4e38f) return 0;
  if (f > -2147483648.0f && f < 2147483648.0f) return (int32_t)f;
  {
    float m = fmodf(truncf(f), 4294967296.0f);
    if (m < 0) m += 4294967296.0f;
    return (int32_t)(uint32_t)m;
  }
}
/* verdade de um float como no JavaScript: 0 e NaN são falsos */
static int32_t ftruth(float f) { return (f != 0.0f && f == f) ? 1 : 0; }

static int8_t pin_index(int32_t p) {
  for (uint8_t i = 0; i < VM_NPINS; i++) if (VM_PIN_NUM[i] == p) return (int8_t)i;
  return -1;
}
/* checkPin do site: o pino tem de ser um dos terminais do bloco */
static int8_t check_pin(int32_t p) {
  int8_t i = pin_index(p);
  if (i < 0) fail(ERR_PIN, p);
  return i;
}
static bool is_pwm(uint8_t i) { return VM_PIN_NUM[i] == 9 || VM_PIN_NUM[i] == 10; }

/* ---------------- pinos ---------------- */
/* Aplica ao hardware o estado lógico do pino (modo, nível, PWM), como o modelo do site o descreve. */
static void pin_apply(uint8_t i, uint8_t mode, uint8_t level, uint8_t duty) {
  vm_pin_t *s = &vm.pins[i];
  if (s->duty && !duty) cet_hal_pwm(i, 0);                  /* sai do PWM */
  if (duty) {
    cet_hal_pwm(i, duty);
  } else {
    /* A0 é só entrada no hardware: pinMode(A0, OUTPUT) fica registado mas o pino continua entrada */
    uint8_t hw = (i == IDX_A0 && mode == PM_OUTPUT) ? PM_INPUT : mode;
    if (s->mode != mode || s->duty || !s->hw_ok) cet_hal_pin_mode(i, hw);
    if (hw == PM_OUTPUT) cet_hal_pin_write(i, level);
  }
  s->mode = mode; s->level = level; s->duty = duty; s->hw_ok = 1;
}

static void pins_reset(void) {
  for (uint8_t i = 0; i < VM_NPINS; i++) {
    if (vm.pins[i].duty) cet_hal_pwm(i, 0);
    vm.pins[i].mode = PM_INPUT; vm.pins[i].level = 0; vm.pins[i].duty = 0; vm.pins[i].hw_ok = 1;
    cet_hal_pin_mode(i, PM_INPUT);
  }
}

/* ---------------- Serial.print ---------------- */
static void out(const char *s, uint8_t n) { cet_hal_serial_write((const uint8_t *)s, n); }

static void print_uint(uint32_t v, uint8_t base) {
  char b[33]; uint8_t n = 0;
  do { uint8_t d = (uint8_t)(v % base); b[32 - n] = (char)(d < 10 ? '0' + d : 'A' + d - 10); n++; v /= base; } while (v);
  out(&b[33 - n], n);
}
static void print_int(int32_t v, int32_t fmt, bool unsig) {
  if (fmt == 16) { print_uint((uint32_t)v, 16); return; }
  if (fmt == 2) { print_uint((uint32_t)v, 2); return; }
  if (!unsig && v < 0) { out("-", 1); print_uint(0u - (uint32_t)v, 10); return; }
  print_uint((uint32_t)v, 10);
}
/* Number.toFixed(d) do JavaScript (d por omissão = 2), com floats de 32 bits */
static void print_float(float f, int32_t fmt) {
  int32_t d = fmt < 0 ? 2 : fmt;
  if (d > 7) d = 7;
  if (f != f) { out("NaN", 3); return; }
  if (f > 3.4e38f) { out("Infinity", 8); return; }
  if (f < -3.4e38f) { out("-Infinity", 9); return; }
  if (f < 0) { out("-", 1); f = -f; }
  uint32_t scale = 1;
  for (int32_t k = 0; k < d; k++) scale *= 10;
  if (f < 4.0e9f) {
    uint32_t ip = (uint32_t)f;
    uint32_t fr = (uint32_t)((f - (float)ip) * (float)scale + 0.5f);
    if (fr >= scale) { ip++; fr -= scale; }
    print_uint(ip, 10);
    if (d) {
      char b[8]; uint8_t n = (uint8_t)d;
      for (int8_t k = (int8_t)(n - 1); k >= 0; k--) { b[k] = (char)('0' + fr % 10); fr /= 10; }
      out(".", 1); out(b, n);
    }
  } else {
    /* números muito grandes: algarismos a partir do float (só 7 são significativos) */
    char b[40]; uint8_t n = 0; float x = floorf(f);
    while (x >= 1.0f && n < 40) { float q = floorf(x / 10.0f); int dg = (int)(x - q * 10.0f); if (dg < 0) dg = 0; if (dg > 9) dg = 9; b[39 - n] = (char)('0' + dg); n++; x = q; }
    out(&b[40 - n], n);
    if (d) { out(".", 1); for (int32_t k = 0; k < d; k++) out("0", 1); }
  }
}

/* ---------------- tempo ---------------- */
static void wait_us(uint32_t us) {            /* espera não bloqueante (a porta série continua a ser lida) */
  vm.waiting = true; vm.wait_in_us = true; vm.wait_start = cet_hal_micros(); vm.wait_len = us;
}
static void wait_ms(uint32_t ms) {
  vm.waiting = true; vm.wait_in_us = false; vm.wait_start = cet_hal_millis(); vm.wait_len = ms;
}
static bool still_waiting(void) {
  uint32_t now = vm.wait_in_us ? cet_hal_micros() : cet_hal_millis();
  return (uint32_t)(now - vm.wait_start) < vm.wait_len;
}

/* ---------------- funções do sistema (pinMode, delay, ...) ---------------- */
SMALL static void sys(uint8_t id) {
  switch (id) {
    case SYS_PINMODE: {
      int32_t m = pop(), p = pop();
      int8_t i = check_pin(p); if (i < 0) return;
      if (m < 0 || m > 2) { fail(ERR_MODE, m); return; }
      vm_pin_t *s = &vm.pins[i];
      if (m == PM_OUTPUT) pin_apply((uint8_t)i, PM_OUTPUT, s->level, s->duty);   /* mantém o nível (e o PWM), como no site */
      else pin_apply((uint8_t)i, (uint8_t)m, m == PM_INPUT_PULLUP ? 1 : 0, 0);
      push(0); return;
    }
    case SYS_DIGITALWRITE: {
      int32_t v = pop(), p = pop();
      int8_t i = check_pin(p); if (i < 0) return;
      if (i == IDX_A0) { fail(ERR_A0_OUT, p); return; }
      if (vm.pins[i].mode == PM_OUTPUT) pin_apply((uint8_t)i, PM_OUTPUT, v ? 1 : 0, 0);
      else pin_apply((uint8_t)i, v ? PM_INPUT_PULLUP : PM_INPUT, v ? 1 : 0, 0);   /* sem OUTPUT: só liga/desliga o pull-up */
      push(0); return;
    }
    case SYS_DIGITALREAD: {
      int32_t p = pop();
      int8_t i = check_pin(p); if (i < 0) return;
      if (vm.pins[i].mode == PM_OUTPUT) push(vm.pins[i].level);
      else push(cet_hal_pin_read((uint8_t)i) ? 1 : 0);
      return;
    }
    case SYS_ANALOGREAD: {
      int32_t p = pop();
      if (p == 0) p = VM_PIN_A0;
      if (p != VM_PIN_A0) { fail(ERR_ADC_PIN, p); return; }
      uint16_t v = cet_hal_adc10(IDX_A0);
      push(v > 1023 ? 1023 : v);
      return;
    }
    case SYS_ANALOGWRITE: {
      int32_t v = pop(), p = pop();
      int8_t i = check_pin(p); if (i < 0) return;
      if (!is_pwm((uint8_t)i)) { fail(ERR_PWM_PIN, p); return; }
      if (v < 0) v = 0;
      if (v > 255) v = 255;
      if (v == 0 || v == 255) pin_apply((uint8_t)i, PM_OUTPUT, v ? 1 : 0, 0);
      else pin_apply((uint8_t)i, PM_OUTPUT, 1, (uint8_t)v);
      push(0); return;
    }
    case SYS_DELAY: {
      int32_t ms = pop();
      if (ms > 0) { if (ms <= 60000) wait_us((uint32_t)ms * 1000u); else wait_ms((uint32_t)ms); }
      push(0); return;
    }
    case SYS_DELAYUS: {
      int32_t us = pop();
      if (us > 0) { if (us < 1000) cet_hal_delay_us((uint16_t)us); else wait_us((uint32_t)us); }
      push(0); return;
    }
    case SYS_MILLIS: push((int32_t)(cet_hal_millis() - vm.t0_ms)); return;
    case SYS_MICROS: push((int32_t)(cet_hal_micros() - vm.t0_us)); return;
    case SYS_MAP: {
      int32_t d = pop(), c = pop(), b = pop(), a = pop(), x = pop();
      if (b == a) { fail(ERR_MAP, 0); return; }
      int64_t r = (((int64_t)x - a) * ((int64_t)d - c)) / ((int64_t)b - a) + c;
      push((int32_t)(uint32_t)(uint64_t)r);
      return;
    }
    case SYS_FMAP: {
      float d = popf(), c = popf(), b = popf(), a = popf(), x = popf();
      if (b == a) { fail(ERR_MAP, 0); return; }
      push((int32_t)((uint32_t)ftoi((x - a) * (d - c) / (b - a)) + (uint32_t)ftoi(c)));
      return;
    }
    case SYS_RANDOM1: case SYS_RANDOM2: {
      int32_t b = pop(), a = id == SYS_RANDOM2 ? pop() : 0;
      vm.seed = (vm.seed * 1103515245u + 12345u) & 0x7fffffffu;    /* igual ao site (Math.imul) */
      if (b <= a) push(a);
      else push((int32_t)((uint32_t)a + vm.seed % ((uint32_t)b - (uint32_t)a)));   /* b - a cabe em 32 bits sem sinal */
      return;
    }
    case SYS_RANDOMSEED: vm.seed = (uint32_t)pop() & 0x7fffffffu; push(0); return;
    case SYS_POW: { float e = popf(), b = popf(); pushf(powf(b, e)); return; }
    case SYS_SQRT: { float a = popf(); if (a < 0) { fail(ERR_SQRT_NEG, 0); return; } pushf(sqrtf(a)); return; }
    case SYS_ABS: { int32_t a = pop(); push(a < 0 ? (int32_t)(0u - (uint32_t)a) : a); return; }
    case SYS_FABS: pushf(fabsf(popf())); return;
    case SYS_MIN: { int32_t b = pop(), a = pop(); push(a < b ? a : b); return; }
    case SYS_MAX: { int32_t b = pop(), a = pop(); push(a > b ? a : b); return; }
    case SYS_FMIN: { float b = popf(), a = popf(); pushf(a < b ? a : b); return; }
    case SYS_FMAX: { float b = popf(), a = popf(); pushf(a > b ? a : b); return; }
    case SYS_CONSTRAIN: { int32_t hi = pop(), lo = pop(), x = pop(); if (x < lo) x = lo; if (x > hi) x = hi; push(x); return; }
    case SYS_FCONSTRAIN: { float hi = popf(), lo = popf(), x = popf(); if (x < lo) x = lo; if (x > hi) x = hi; pushf(x); return; }
    case SYS_PRINTI: case SYS_PRINTU: { int32_t fmt = pop(), v = pop(); print_int(v, fmt, id == SYS_PRINTU); push(0); return; }
    case SYS_PRINTF: { int32_t fmt = pop(); float v = popf(); print_float(v, fmt); push(0); return; }
  }
  fail(ERR_CODE, id);
}

/* ---------------- ciclo principal ---------------- */
SMALL static uint16_t rd16(uint16_t a) { return (uint16_t)(store_byte(a) | ((uint16_t)store_byte((uint16_t)(a + 1)) << 8)); }

uint8_t vm_check(uint16_t len) {
  if (len < VM_HEADER || len > PROG_MAX) return ERR_PROGRAM;
  if (store_byte(0) != 'c' || store_byte(1) != 'E' || store_byte(2) != 'T') return ERR_PROGRAM;
  if (store_byte(3) != VM_BC_VERSION) return ERR_PROGRAM;
  if (rd16(4) != len) return ERR_PROGRAM;
  if (rd16(6) > VM_GLOBALS) return ERR_PROGRAM;
  if (rd16(8) < VM_HEADER || rd16(8) >= len) return ERR_PROGRAM;
  return VM_OK;
}

void vm_start(uint16_t len) {
  pins_reset();
  vm.len = len;
  vm.nglobals = rd16(6);
  vm.pc = rd16(8);
  vm.sp = vm.fp = vm.csp = 0;
  vm.line = 0;
  vm.err = VM_OK; vm.err_arg = 0; vm.err_sent = true;
  vm.waiting = false;
  vm.seed = 12345;
  memset(vm.globals, 0, sizeof vm.globals);
  vm.t0_ms = cet_hal_millis();
  vm.t0_us = cet_hal_micros();
  vm.state = VM_RUNNING;
}

void vm_stop(void) {
  if (vm.state == VM_RUNNING) vm.state = VM_STOPPED;
  vm.waiting = false;
  pins_reset();
}

void vm_run(uint16_t budget) {
  if (vm.state != VM_RUNNING) return;
  if (vm.waiting) { if (still_waiting()) return; vm.waiting = false; }
  uint16_t pc = vm.pc;
  while (budget--) {
    if (pc >= vm.len) { fail(ERR_CODE, pc); break; }
    uint8_t op = store_byte(pc++);
    int32_t a, b;
    float x, y;
    switch (op) {
      case OP_NOP: break;
      case OP_PUSH8: push((int8_t)store_byte(pc)); pc += 1; break;
      case OP_PUSH16: push((int16_t)rd16(pc)); pc += 2; break;
      case OP_PUSH32: push((int32_t)((uint32_t)rd16(pc) | ((uint32_t)rd16((uint16_t)(pc + 2)) << 16))); pc += 4; break;
      case OP_POP: (void)pop(); break;
      case OP_DUP: a = pop(); push(a); push(a); break;
      case OP_LDG: a = store_byte(pc++); if (a >= vm.nglobals) { fail(ERR_CODE, pc); break; } push(vm.globals[a]); break;
      case OP_STG: a = store_byte(pc++); if (a >= vm.nglobals) { fail(ERR_CODE, pc); break; } vm.globals[a] = pop(); break;
      case OP_LDL: a = vm.fp + store_byte(pc++); if (a >= vm.sp) { fail(ERR_CODE, pc); break; } push(vm.stack[a]); break;
      case OP_STL: a = vm.fp + store_byte(pc++); b = pop(); if (a >= vm.sp) { fail(ERR_CODE, pc); break; } vm.stack[a] = b; break;

      /* inteiros de 32 bits, com volta (como o C e como o __w do site depois de cada atribuição);
         os operandos são tirados da pilha num só sítio para o código ficar pequeno no AVR */
      case OP_ADD: case OP_SUB: case OP_MUL: case OP_DIV: case OP_MOD: case OP_AND: case OP_OR: case OP_XOR:
      case OP_SHL: case OP_SHR: case OP_EQ: case OP_NE: case OP_LT: case OP_GT: case OP_LE: case OP_GE:
        b = pop(); a = pop();
        switch (op) {
          case OP_ADD: a = (int32_t)((uint32_t)a + (uint32_t)b); break;
          case OP_SUB: a = (int32_t)((uint32_t)a - (uint32_t)b); break;
          case OP_MUL: a = (int32_t)((uint32_t)a * (uint32_t)b); break;
          case OP_DIV: if (b == 0) fail(ERR_DIV0, 0); else if (!(a == INT32_MIN && b == -1)) a = a / b; break;
          case OP_MOD: if (b == 0) fail(ERR_MOD0, 0); else a = (b == -1) ? 0 : a % b; break;
          case OP_AND: a &= b; break;
          case OP_OR: a |= b; break;
          case OP_XOR: a ^= b; break;
          case OP_SHL: a = (int32_t)((uint32_t)a << (b & 31)); break;
          case OP_SHR: a >>= (b & 31); break;
          case OP_EQ: a = a == b; break;
          case OP_NE: a = a != b; break;
          case OP_LT: a = a < b; break;
          case OP_GT: a = a > b; break;
          case OP_LE: a = a <= b; break;
          default: a = a >= b; break;
        }
        push(a);
        break;
      case OP_NEG: push((int32_t)(0u - (uint32_t)pop())); break;
      case OP_BNOT: push(~pop()); break;
      case OP_LNOT: push(pop() == 0); break;

      /* floats de 32 bits */
      case OP_FADD: case OP_FSUB: case OP_FMUL: case OP_FDIV:
        y = popf(); x = popf();
        switch (op) {
          case OP_FADD: x += y; break;
          case OP_FSUB: x -= y; break;
          case OP_FMUL: x *= y; break;
          default: if (y == 0.0f) fail(ERR_DIV0, 0); else x /= y; break;
        }
        pushf(x);
        break;
      case OP_FEQ: case OP_FNE: case OP_FLT: case OP_FGT: case OP_FLE: case OP_FGE:
        y = popf(); x = popf();
        switch (op) {
          case OP_FEQ: a = x == y; break;
          case OP_FNE: a = x != y; break;
          case OP_FLT: a = x < y; break;
          case OP_FGT: a = x > y; break;
          case OP_FLE: a = x <= y; break;
          default: a = x >= y; break;
        }
        push(a);
        break;
      case OP_FNEG: pushf(-popf()); break;
      case OP_I2F: pushf((float)pop()); break;
      case OP_F2I: push(ftoi(popf())); break;
      case OP_FBOOL: push(ftruth(popf())); break;

      /* tamanho dos tipos do AVR: byte, char, int, word, bool */
      case OP_W8S: push((int8_t)pop()); break;
      case OP_W8U: push((uint8_t)pop()); break;
      case OP_W16S: push((int16_t)pop()); break;
      case OP_W16U: push((uint16_t)pop()); break;
      case OP_BOOL: push(pop() != 0); break;

      case OP_JMP: pc = rd16(pc); break;
      case OP_JZ: a = pop(); pc = a == 0 ? rd16(pc) : (uint16_t)(pc + 2); break;
      case OP_JNZ: a = pop(); pc = a != 0 ? rd16(pc) : (uint16_t)(pc + 2); break;
      case OP_CALL: {
        uint16_t to = rd16(pc); uint8_t n = store_byte((uint16_t)(pc + 2)); pc += 3;
        if (vm.csp >= VM_CALLS) { fail(ERR_CALLS, 0); break; }
        if (vm.sp < n) { fail(ERR_STACK, 0); break; }
        vm.calls[vm.csp].ret = pc; vm.calls[vm.csp].fp = vm.fp; vm.csp++;
        vm.fp = (uint8_t)(vm.sp - n);
        pc = to;
        break;
      }
      case OP_ENTER: {
        uint8_t n = store_byte(pc++);
        if ((uint16_t)vm.sp + n > VM_STACK) { fail(ERR_CALLS, 0); break; }
        memset(&vm.stack[vm.sp], 0, (size_t)n * sizeof(int32_t));
        vm.sp = (uint8_t)(vm.sp + n);
        break;
      }
      case OP_RET: {
        a = pop();
        if (vm.csp == 0) { fail(ERR_CODE, pc); break; }
        vm.sp = vm.fp; vm.csp--;
        pc = vm.calls[vm.csp].ret; vm.fp = vm.calls[vm.csp].fp;
        push(a);
        break;
      }
      case OP_LINE: vm.line = rd16(pc); pc += 2; break;
      case OP_PRINTS: {
        uint8_t n = store_byte(pc++);
        char buf[32]; uint8_t k = 0;
        while (n--) { buf[k++] = (char)store_byte(pc++); if (k == sizeof buf || !n) { out(buf, k); k = 0; } }
        break;
      }
      case OP_SYS: sys(store_byte(pc++)); break;
      default: fail(ERR_CODE, pc - 1); break;
    }
    if (vm.state != VM_RUNNING || vm.waiting) break;
  }
  vm.pc = pc;
}
