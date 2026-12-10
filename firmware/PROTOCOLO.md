# Protocolo IF-08 e formato do bytecode (v1)

Especificação da ligação entre o editor do site (`site/programar.html`) e o firmware do bloco MCU.
Parte do que aqui está já vinha do D2.a v1.0 (trama, comandos, 57 600 baud, 64 B por trama, cabeçalho escrito só depois de verificar o CRC); o resto é **proposta** desta versão do firmware e está marcado com *(proposta)*.

## 1. Ligação física

- USB → UART: CP2102/CH340 no ESP32 DevKit; MCP2221A no bloco MCU da criETiva; ATmega16U2 (Uno R3) ou CH340/FT232RL (Nano e cópias) num Arduino Uno ou Nano normal.
- **57 600 baud, 8N1**, sem controlo de fluxo. O site usa a Web Serial API (Chrome/Edge, HTTPS).
- O site põe DTR e RTS inativos ao abrir a porta (no ESP32 DevKit isso evita o modo de gravação). O ESP32 pode reiniciar ao abrir a porta: o site repete o PING durante cerca de 3 s.
- O Arduino Uno e o Nano reiniciam quando a porta abre (o DTR liga ao RESET por um condensador) e o bootloader fica com a porta até cerca de 1 s. Os PING que lhe chegam não são comandos do STK500, por isso o bootloader passa ao firmware e a repetição de 3 s chega *(visto no código do bootloader; a confirmar numa placa)*.

## 2. Trama

```
0x55 0xAA | CMD (1 B) | LEN (2 B, LE) | DATA (LEN B, LEN ≤ 64) | CRC (2 B, LE)
```

- CRC-16/CCITT-FALSE *(proposta)*: polinómio 0x1021, valor inicial 0xFFFF, sem reflexão nem XOR final, calculado sobre CMD, LEN e DATA. Valor de verificação: CRC("123456789") = 0x29B1.
- Se passarem mais de 250 ms entre dois bytes da mesma trama, o bloco descarta-a *(proposta)*.
- O texto escrito pelo programa (`Serial.print`) é enviado **fora das tramas**, como texto UTF-8 *(proposta)*. A sequência 0x55 0xAA nunca aparece em UTF-8 válido (0xAA só pode vir depois de um byte ≥ 0xC2), por isso o site separa o texto das tramas sem ambiguidade. Num monitor série comum (Arduino IDE, PuTTY) vê-se o texto do programa e algum lixo das tramas.

## 3. Comandos (computador → bloco)

A resposta tem o código do comando com o bit 7 ligado (0x01 → 0x81) e o 1.º byte de DATA é o estado (§5).

| CMD | Nome | DATA enviado | Resposta (DATA) |
|---|---|---|---|
| 0x01 | PING | — | 0x81: informação do bloco (§4) |
| 0x02 | STOP | — | 0x82: estado. Para o programa e põe os 6 pinos em entrada |
| 0x03 | LOAD | deslocamento (2 B, LE) + até 62 B do programa | 0x83: estado + próximo deslocamento esperado (2 B) |
| 0x04 | RUN | comprimento (2 B) + CRC do programa completo (2 B) | 0x84: estado. Verifica o CRC, grava o registo de programa válido e arranca |
| 0x04 | RUN | — (vazio) | 0x84: estado. Volta a arrancar o programa guardado |

Regras do LOAD/RUN:
- O LOAD com deslocamento 0 começa uma transferência nova: para o programa e invalida o programa guardado (no ESP32 o anterior só é substituído no RUN).
- Os LOAD seguintes têm de vir por ordem (deslocamento = fim do anterior); caso contrário a resposta é 3 e o site recomeça do 0.
- O registo "programa válido" (comprimento + CRC) só é escrito depois de o CRC do programa completo ser verificado (D2.a). No arranque, o bloco volta a verificar o CRC antes de correr o programa.

## 4. Mensagens do bloco

| Código | Quando | DATA |
|---|---|---|
| 0x81 PONG | resposta ao PING | ver tabela abaixo |
| 0x92 HELLO | no arranque (reset ou ligação) | igual ao PONG |
| 0x90 ERRO | o programa parou por erro | código (1 B), linha (2 B), argumento (2 B, com sinal) |
| 0xFF NAK | trama com CRC errado (estado 5) ou LEN > 64 (estado 2) | estado (1 B) |

Conteúdo do PONG/HELLO *(proposta)*:

| Byte | Campo |
|---|---|
| 0 | estado (0) |
| 1 | versão do protocolo (1) |
| 2–3 | versão do firmware (maior, menor) |
| 4 | versão do bytecode aceite (1) |
| 5 | estado do programa: 0 sem programa, 1 a correr, 2 parado, 3 parado por erro |
| 6 | placa: 1 ESP32 DevKit, 2 bloco MCU criETiva, 3 Arduino Uno/Nano normal (programa na EEPROM), 99 PC (testes) |
| 7–8 | tamanho máximo do programa (8192; 1016 no Arduino Uno/Nano normal) |
| 9–10 | tamanho do programa carregado |
| 11–15 | último erro: código, linha (2 B), argumento (2 B) |
| 16–18 | limites da máquina: variáveis globais, células da pilha, chamadas encadeadas |
| 19… | nome da placa (ASCII) |

## 5. Estados

| Valor | Significado |
|---|---|
| 0 | OK |
| 1 | comando desconhecido |
| 2 | LEN errado |
| 3 | LOAD/RUN fora de ordem |
| 4 | programa maior do que o máximo do PONG (8 KB; 1016 B no Arduino Uno/Nano normal) |
| 5 | CRC errado (trama ou programa) |
| 6 | programa inválido (cabeçalho, versão ou limites) |
| 7 | não foi possível gravar (no bloco MCU: Optiboot sem `do_spm`; no Arduino Uno/Nano normal: a EEPROM não ficou com o valor escrito) |
| 8 | não há programa guardado |

## 6. Erros em execução (mensagem 0x90)

As frases são as mesmas do interpretador do site (`site/mcu/crietiva-c.js`); a tradução está em `site/mcu/usb.js`.

| Código | Mensagem | Argumento |
|---|---|---|
| 1 | divisão por zero | — |
| 2 | divisão por zero (resto) | — |
| 3 | raiz quadrada de um número negativo | — |
| 4 | o pino N não existe no bloco MCU | pino |
| 5 | A0 é só entrada analógica no bloco MCU | — |
| 6 | analogRead só funciona em A0 | pino |
| 7 | analogWrite (PWM) só funciona em D9 e D10 | pino |
| 8 | modo inválido em pinMode | modo |
| 9 | map com intervalo de entrada vazio | — |
| 10 | demasiadas chamadas encadeadas (recursão sem fim?) | — |
| 11 | a memória do bloco acabou | — |
| 12 | programa corrompido (instrução inválida) | endereço |
| 13 | programa inválido para esta versão | — |

## 7. Formato do bytecode v1 *(proposta)*

Gerado por `site/mcu/crietiva-bc.js` a partir do mesmo subconjunto de C do editor (os blocos geram sempre C). Máquina de pilha com células de 32 bits (inteiro com sinal ou float IEEE 754 de 32 bits; o tipo é resolvido na compilação).

Cabeçalho (12 B, little-endian):

| Byte | Campo |
|---|---|
| 0–2 | `c` `E` `T` |
| 3 | versão (1) |
| 4–5 | comprimento total (com o cabeçalho) |
| 6–7 | número de variáveis globais |
| 8–9 | endereço de entrada (12) |
| 10–11 | reservado (0) |

O código de entrada inicia as variáveis globais, chama `setup()` uma vez e `loop()` para sempre. Os endereços são absolutos a partir do início do programa.

Instruções (`op` = 1 B; `i8/i16/i32/u8/u16` = operando a seguir):

| Código | Instrução | Efeito |
|---|---|---|
| 0x01 / 0x02 / 0x03 | PUSH8 i8 / PUSH16 i16 / PUSH32 i32 | empilha uma constante (os floats vão em PUSH32) |
| 0x04 / 0x05 | POP / DUP | |
| 0x06 / 0x07 | LDG u8 / STG u8 | lê / escreve uma variável global |
| 0x08 / 0x09 | LDL u8 / STL u8 | lê / escreve uma variável local (relativa ao início da chamada) |
| 0x10–0x19 | ADD SUB MUL DIV MOD AND OR XOR SHL SHR | inteiros de 32 bits com volta; DIV e MOD truncam para zero |
| 0x1A–0x1C | NEG BNOT LNOT | |
| 0x1D–0x22 | EQ NE LT GT LE GE | comparações com sinal; dão 0 ou 1 |
| 0x28–0x2C | FADD FSUB FMUL FDIV FNEG | floats de 32 bits |
| 0x2D–0x32 | FEQ FNE FLT FGT FLE FGE | |
| 0x33 / 0x34 / 0x35 | I2F / F2I / FBOOL | conversões; F2I trunca; FBOOL dá 0 para 0 e NaN |
| 0x38–0x3C | W8S W8U W16S W16U BOOL | tamanho dos tipos do AVR (`char`, `byte`, `int`, `word`, `bool`) |
| 0x40 / 0x41 / 0x42 | JMP u16 / JZ u16 / JNZ u16 | saltos |
| 0x43 | CALL u16 u8 | chama a função no endereço, com n argumentos já na pilha |
| 0x44 | ENTER u8 | reserva n variáveis locais (além dos argumentos) |
| 0x45 | RET | devolve o valor no topo (as funções `void` devolvem 0) |
| 0x46 | LINE u16 | linha do C (para as mensagens de erro) |
| 0x47 | PRINTS u8 bytes | escreve texto UTF-8 (até 255 B) |
| 0x50 | SYS u8 | função do Arduino (tabela abaixo); deixa sempre 1 valor na pilha |

Funções do sistema (`SYS`):

| N.º | Função | N.º | Função |
|---|---|---|---|
| 1 | pinMode(p, m) | 15 | pow (float) |
| 2 | digitalWrite(p, v) | 16 | sqrt (float) |
| 3 | digitalRead(p) | 17 / 18 | abs (int / float) |
| 4 | analogRead(p) | 19 / 20 | min / max (int) |
| 5 | analogWrite(p, v) | 21 / 22 | min / max (float) |
| 6 | delay(ms) | 23 / 24 | constrain (int / float) |
| 7 | delayMicroseconds(us) | 25 | Serial.print de inteiro (valor, base ou −1) |
| 8 / 9 | millis() / micros() | 26 | Serial.print de `unsigned long` |
| 10 / 11 | map (int / float) | 27 | Serial.print de float (valor, casas ou −1 → 2) |
| 12 / 13 | random(b) / random(a, b) | | |
| 14 | randomSeed(s) | | |

`random` usa o gerador congruente `s = (s × 1103515245 + 12345) mod 2³¹` com semente inicial 12345, igual no site e no bloco, por isso a sequência é a mesma.

## 8. Compatibilidade

A versão do bytecode (byte 3 do cabeçalho) e a do PONG (byte 4) têm de coincidir. Uma mudança incompatível nas instruções sobe a versão; o site recusa enviar para um firmware com outra versão e pede para o atualizar.
