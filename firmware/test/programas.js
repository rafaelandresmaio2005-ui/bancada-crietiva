/* criETiva — programas de teste do firmware (ver run_tests.js).
 * Cada um corre no interpretador do site e no firmware; o texto do monitor série e o erro têm de
 * ser iguais. `esperado` (opcional) fixa também o resultado do site.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const P = [];
const t = (nome, src, extra) => P.push(Object.assign({ nome, src }, extra || {}));

/* exemplos do editor (site/mcu/blocos.js), copiados do próprio ficheiro */
const blocos = fs.readFileSync(path.join(__dirname, '../../site/mcu/blocos.js'), 'utf8');
const re = /nome: '([^']+)',[\s\S]*?c: `([\s\S]*?)`/g;
let m;
while ((m = re.exec(blocos))) t('exemplo: ' + m[1], m[2], { ms: 5250 });

t('tipos com o tamanho do AVR', `
int a = 32767; byte b = 250; char c = 200; word w = -1; long l = 2147483647; bool f = 5;
unsigned long u = -1; unsigned int ui = 70000; int8_t s8 = 130; uint16_t u16 = 65537;
void setup() {
  a++; b += 10; l++;
  Serial.println(a); Serial.println(b); Serial.println(c); Serial.println(w);
  Serial.println(l); Serial.println(f); Serial.println(u); Serial.println(ui);
  Serial.println(s8); Serial.println(u16);
  int x = 300 * 300; Serial.println(x);
  long y = 300L * 300; Serial.println(y);
  byte z = -1; Serial.println(z);
}
void loop() {}
`, { esperado: '-32768\n4\n-56\n65535\n-2147483648\n1\n4294967295\n4464\n-126\n1\n24464\n90000\n255\n' });

t('vírgula flutuante', `
float x = 1.5;
void setup() {
  Serial.println(x * 2);
  Serial.println(x, 4);
  Serial.println(7 / 2);
  Serial.println(7 / 2.0);
  Serial.println((int)3.99);
  Serial.println(sqrt(2));
  Serial.println(pow(2, 10));
  Serial.println(-2.5);
  float v = analogRead(A0) * 5.0 / 1023;
  Serial.println(v, 3);
  int i = 7; float h = i / 2; Serial.println(h);
  float r = (i > 2) ? 1 : 0.5; Serial.println(r);
  Serial.println(!0.5); Serial.println(!0.0);
  int k = 2.7; Serial.println(k);
  bool bb = 0.5; Serial.println(bb);
  Serial.println(abs(-3.25));
  Serial.println(min(2, 3.5)); Serial.println(max(2, 3.5));
  Serial.println(constrain(5.5, 0, 3));
  float acc = 0; for (int n = 0; n < 10; n++) acc += 0.1; Serial.println(acc);
  Serial.println(1.0 / 3, 6);
}
void loop() {}
`, { esperado: '3.00\n1.5000\n3\n3.50\n3\n1.41\n1024.00\n-2.50\n2.502\n3.00\n1.00\n0\n1\n2\n1\n3.25\n2.00\n3.50\n3.00\n1.00\n0.333333\n' });

t('Serial.print em hexadecimal e binário', `
void setup() {
  Serial.println(255, 16); Serial.println(5, 2); Serial.println(-1, 16); Serial.println(10, 10);
  Serial.print("a"); Serial.print(1); Serial.print(" "); Serial.println();
  Serial.println("Olá, criETiva — ç ✓");
}
void loop() {}
`, { esperado: 'FF\n101\nFFFFFFFF\n10\na1 \nOlá, criETiva — ç ✓\n' });

t('funções e recursão', `
long fatorial(int n) { if (n <= 1) return 1; return n * fatorial(n - 1); }
int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
void escreve(int a, float b) { Serial.print(a); Serial.print(" "); Serial.println(b); }
int duplo(int v);
int duplo(int v) { return v * 2; }
void setup() { Serial.println(fatorial(10)); Serial.println(fib(15)); escreve(3, 2); escreve(2.9, 1); Serial.println(duplo(21)); }
void loop() {}
`, { esperado: '3628800\n610\n3 2.00\n2 1.00\n42\n' });

t('ciclos, break, continue, ternário, && e ||', `
int conta = 0;
bool lado(int v) { conta++; return v; }
void setup() {
  for (int i = 0; i < 10; i++) { if (i == 2) continue; if (i == 6) break; Serial.print(i); }
  Serial.println();
  int j = 0; while (j < 3) { j++; Serial.print(j); } Serial.println();
  int k = 5; do { Serial.print(k); k--; } while (k > 3); Serial.println();
  for (int a = 0; a < 3; a++) for (int b = 0; b < 2; b++) Serial.print(a * 10 + b);
  Serial.println();
  if (lado(0) && lado(1)) Serial.println("x"); Serial.println(conta);
  if (lado(1) || lado(1)) Serial.println("y"); Serial.println(conta);
  Serial.println(3 > 2 ? 10 : 20);
  int i = 100; { int i = 1; Serial.println(i); } Serial.println(i);
  for (;;) { conta++; if (conta > 5) break; }
  Serial.println(conta);
}
void loop() {}
`, { esperado: '01345\n123\n54\n0110112021\n1\ny\n2\n10\n1\n100\n6\n' });

t('atribuições compostas e operadores de bits', `
void setup() {
  int x = 10;
  x += 5; Serial.println(x); x -= 2; Serial.println(x); x *= 3; Serial.println(x); x /= 2; Serial.println(x);
  x %= 7; Serial.println(x); x <<= 2; Serial.println(x); x >>= 1; Serial.println(x);
  x &= 0xF; Serial.println(x); x |= 0x30; Serial.println(x); x ^= 0xFF; Serial.println(x);
  Serial.println(~5); Serial.println(-7 / 2); Serial.println(-7 % 3); Serial.println(1 << 20);
  Serial.println(-16 >> 2); Serial.println(0b1010 | 0x01); Serial.println('A');
  int y = 5; int z = y++ + ++y; Serial.println(z); Serial.println(y--); Serial.println(--y);
  float f = 1.5; f++; Serial.println(f); f -= 0.25; Serial.println(f);
}
void loop() {}
`, { esperado: '15\n13\n39\n19\n5\n20\n10\n10\n58\n197\n-6\n-3\n-1\n1048576\n-4\n11\n65\n12\n7\n5\n2.50\n2.25\n' });

t('map, constrain, min, max, abs', `
void setup() {
  Serial.println(map(512, 0, 1023, 0, 255)); Serial.println(map(-5, 0, 10, 100, 0));
  Serial.println(constrain(300, 0, 255)); Serial.println(constrain(-4, 0, 255));
  Serial.println(min(3, -2)); Serial.println(max(3, -2)); Serial.println(abs(-42));
  Serial.println(map(2.5, 0, 10, 0, 100));
}
void loop() {}
`, { esperado: '127\n150\n255\n0\n-2\n3\n42\n25\n' });

t('random e randomSeed (mesma sequência)', `
void setup() {
  for (int i = 0; i < 5; i++) { Serial.print(random(100)); Serial.print(" "); }
  Serial.println();
  randomSeed(42);
  for (int i = 0; i < 5; i++) { Serial.print(random(10, 20)); Serial.print(" "); }
  Serial.println(random(5, 5));
}
void loop() {}
`);

t('analogRead e digitalRead com pull-up', `
void setup() {
  pinMode(2, INPUT_PULLUP);
  Serial.println(digitalRead(2));
  pinMode(2, INPUT);
  Serial.println(digitalRead(2));
  Serial.println(analogRead(A0)); Serial.println(analogRead(0));
  pinMode(7, OUTPUT); digitalWrite(7, HIGH); Serial.println(digitalRead(7));
  digitalWrite(8, HIGH); Serial.println(digitalRead(8));
  analogWrite(9, 128); Serial.println(digitalRead(9));
}
void loop() {}
`, { adc: 777, esperado: '1\n0\n777\n777\n1\n1\n1\n' });

t('millis e micros contam desde o início', `
unsigned long t0;
void setup() { t0 = millis(); }
void loop() { delay(1000); Serial.println((millis() - t0) / 1000); }
`, { ms: 3500, esperado: '1\n2\n3\n' });

t('global iniciada com expressão', `
#define LED 7
#define METADE 1023 / 2
int limite = METADE + 1;
long grande = 100000L * 3;
void setup() { Serial.println(LED); Serial.println(limite); Serial.println(grande); }
void loop() {}
`, { esperado: '7\n512\n300000\n' });

/* erros em execução: a mensagem e a linha têm de ser as do site */
t('erro: divisão por zero', 'void setup() {\n  int z = 0;\n  Serial.println(5 / z);\n}\nvoid loop() {}\n');
t('erro: resto por zero', 'void setup() {\n  int z = 0;\n  Serial.println(5 % z);\n}\nvoid loop() {}\n');
t('erro: divisão de float por zero', 'void setup() {\n  float z = 0;\n  Serial.println(5.0 / z);\n}\nvoid loop() {}\n');
t('erro: pino que não existe', 'void setup() {\n  pinMode(5, OUTPUT);\n}\nvoid loop() {}\n');
t('erro: digitalWrite em A0', 'void setup() {\n  digitalWrite(A0, HIGH);\n}\nvoid loop() {}\n');
t('erro: analogRead fora de A0', 'void setup() {\n  Serial.println(1);\n  analogRead(7);\n}\nvoid loop() {}\n');
t('erro: PWM fora de D9/D10', 'void setup() {\n  analogWrite(7, 100);\n}\nvoid loop() {}\n');
t('erro: modo inválido', 'void setup() {\n  pinMode(7, 4);\n}\nvoid loop() {}\n');
t('erro: raiz de negativo', 'void setup() {\n  float x = -1;\n  Serial.println(sqrt(x));\n}\nvoid loop() {}\n');
t('erro: map vazio', 'void setup() {\n  map(1, 2, 2, 0, 10);\n}\nvoid loop() {}\n');
t('erro: recursão sem fim', 'int f(int n) {\n  return f(n + 1);\n}\nvoid setup() {\n  f(0);\n}\nvoid loop() {}\n');
t('erro no loop depois de algum tempo', 'int n = 3;\nvoid setup() {}\nvoid loop() {\n  Serial.println(10 / n);\n  n--;\n  delay(100);\n}\n', { ms: 1000 });

module.exports = P;
