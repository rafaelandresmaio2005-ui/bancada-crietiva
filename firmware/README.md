# Firmware do bloco MCU (Puzzle Circuits · criETiva)

Firmware do bloco microcontrolador: recebe o programa do editor do site (`site/programar.html`) pela porta USB, guarda-o e corre-o. Funciona já num **ESP32 DevKit** (protótipo), corre num **Arduino Uno ou Nano normal** (para testar o editor sem PCB) e está preparado para o **bloco MCU da criETiva (ATmega328P)**: para trocar de placa só muda a tabela de pinos e o sítio onde o programa é guardado.

```
blocos (Kit 3) ─┐
                ├─> C (subconjunto) ─> bytecode ─> USB (IF-08, 57 600 baud) ─> máquina virtual no bloco
C (Kit 4) ──────┘        site/mcu/crietiva-bc.js       site/mcu/usb.js          firmware/src/vm.c
```

O subconjunto de C é o do simulador do site (`site/mcu/crietiva-c.js`): os mesmos programas, os mesmos erros com a mesma frase e a mesma linha. O protocolo e o formato do bytecode estão em [PROTOCOLO.md](PROTOCOLO.md).

## Estado

| Placa | Ambiente PlatformIO | Estado |
|---|---|---|
| ESP32 DevKit (ESP32-WROOM-32) | `esp32dev` | Compila no CI (PlatformIO, Arduino-ESP32 4.0): 323 KB de flash e 34 KB de RAM; **ainda não testado numa placa** |
| Bloco MCU criETiva (ATmega328P, 16 MHz, 5 V) | `crietiva_mcu` | Compila no CI (PlatformIO, núcleo Arduino AVR 5.4): 14 118 B de flash (59 % dos 24 064 B disponíveis) e 1 034 B de RAM estática; **ainda não testado numa placa** |
| Arduino Uno ou Nano normal (ATmega328P, bootloader de origem) | `uno`, ou `firmware.ino` no Arduino IDE | Compila no CI como no Arduino IDE, para o Uno e o Nano: 14 090 B de flash (de 32 256 B no Uno) e 910 B de RAM estática (no PlatformIO, 13 872 B); programa do aluno na EEPROM (até 1016 B); 10 testes passam com o binário AVR no simulador simavr; **ainda não testado numa placa** |
| PC (testes) | `test/host` | 36 testes passam (programas iguais ao site + protocolo); 41 com o programa na EEPROM, como no Uno |

## Ligações no protótipo ESP32 (remapeamento)

Os terminais do bloco são sempre D2, D7, D8, D9, D10 e A0. No ESP32 ficam assim (`src/boards/board_esp32_devkit.h`):

| Terminal do bloco | GPIO do ESP32 | Notas |
|---|---|---|
| D2 | 27 | entrada/saída digital |
| D7 | 26 | entrada/saída digital |
| D8 | 25 | entrada/saída digital |
| D9 | 33 | PWM (LEDC, ≈ 1 kHz) |
| D10 | 32 | PWM (LEDC, ≈ 1 kHz) |
| A0 | 34 | entrada analógica (ADC1); sem pull-up interno |
| GND | GND | |
| 5V do bloco | **3V3** | ver aviso |

> **Atenção:** o ESP32 funciona a 3,3 V e os pinos **não toleram 5 V**. No protótipo, alimenta os blocos de teste pelo pino 3V3 do ESP32, não pelo bloco bateria de 5 V. As saídas dão 3,3 V (no bloco final dão 5 V) e o `analogRead(A0)` dá 0–1023 para 0–3,3 V (no bloco final, 0–5 V).

Para usar outros pinos, muda só a tabela `BOARD_PIN` (evitar os GPIO 0, 2, 5, 12 e 15, que contam no arranque, os 6 a 11, da flash, e o 1 e o 3, da USB).

## Gravar e usar (ESP32)

1. Instalar o [PlatformIO](https://platformio.org/install) (extensão do VS Code ou `pip install platformio`).
2. Ligar o ESP32 por USB e, nesta pasta: `pio run -e esp32dev -t upload`
3. Abrir o editor no Chrome ou no Edge (`.../site/programar.html`, no GitHub Pages), escolher ou escrever um programa e carregar em **Enviar para o bloco (USB)**. O browser pergunta qual é a porta.
4. O programa começa logo a correr e fica guardado: volta a correr sozinho sempre que o bloco é ligado. O texto do `Serial.print` aparece no monitor série do editor.

Ao abrir a porta, o ESP32 pode reiniciar (circuito de reset automático da placa); o site espera por ele.

## Testar num Arduino Uno ou Nano normal

Para experimentar o editor sem a PCB, o firmware corre num Arduino Uno R3 ou Nano (ATmega328P a 16 MHz, 5 V) tal como vem de fábrica. O bootloader de origem (Optiboot 4.4 no Uno) não tem `do_spm` e não deixa o firmware gravar na flash, por isso nesta placa o programa do aluno fica na **EEPROM**: até **1016 B** de bytecode, em vez de 8 KB (o maior exemplo do editor, o semáforo, tem 208 B). O resto é igual ao bloco: os mesmos terminais (D2, D7, D8, D9, D10 e A0, com os números do Arduino), o mesmo protocolo e os mesmos limites da máquina virtual. O Uno R4 e o Nano Every não servem (outro microcontrolador).

1. **Arduino IDE:** abrir `firmware.ino` (a pasta tem de se chamar `firmware`), escolher **Ferramentas › Placa › Arduino Uno** (ou **Arduino Nano**) e a porta, e carregar em **Carregar**. Num Nano que não aceite o carregamento, escolher **Ferramentas › Processador › ATmega328P (Old Bootloader)**. O código está em `src/`: o `firmware.ino` só tem comentários e a placa é escolhida sozinha.
   **PlatformIO:** `pio run -e uno -t upload`.
2. Fechar o Monitor Série do Arduino IDE (o site precisa da porta) e abrir o editor no Chrome ou no Edge. Ao abrir a porta, o Arduino reinicia e o bootloader ocupa-a até cerca de 1 s; o site repete o PING durante cerca de 3 s, por isso espera por ele *(visto no código do bootloader; a confirmar numa placa)*.
3. O programa fica guardado na EEPROM e volta a correr sozinho sempre que o Arduino é ligado. Cada byte que muda demora cerca de 3,4 ms a gravar (até 0,21 s por trama de 62 B; o site espera 1 s). Só se gravam os bytes que mudam: a EEPROM aguenta 100 000 escritas por byte.

Montagem para os exemplos do editor: LED com 220 Ω em série do D7 para o GND (e o mesmo no D8, D9 e D10 para o semáforo), botão entre o D2 e o GND (os exemplos usam `INPUT_PULLUP`) e potenciómetro, ou o divisor com a LDR, no A0.

## Passar para o bloco MCU da criETiva (ATmega328P)

O código está separado em três partes:

| Parte | Ficheiros | Muda com a placa? |
|---|---|---|
| Núcleo portátil (máquina virtual, protocolo, gestão do programa) | `src/vm.c`, `src/proto.c`, `src/fw.c` | não |
| Hardware (pinos, tempo, porta série) | `src/hal.h`, `src/hal_arduino.cpp`, `src/boards/board_*.h` | só a tabela de pinos |
| Onde fica o programa | `src/store.h`, `src/store_esp32.cpp` (NVS), `src/store_avr.cpp` (flash), `src/store_eeprom.c` (EEPROM, Arduino Uno/Nano normal) | sim |

No ATmega328P os terminais têm o número dos pinos do Arduino Uno, por isso a tabela é a identidade.

1. **1.ª gravação (ICSP):** o chip vem sem bootloader e a 1 MHz. Gravar os fusíveis do Uno (low 0xFF, high 0xDE, extended 0xFD) e um **Optiboot 8 ou mais recente**, com um Arduino Uno a correr o ArduinoISP (ou um PICkit 4/5). O Optiboot 4.4 que vem no Uno **não serve**: não tem a função `do_spm`, que o firmware usa para gravar o programa na flash.
   Bits de bloqueio: **0x2F** (o Optiboot fica protegido contra escrita) e não o 0x0F do Uno, que impede o firmware de ler a versão do Optiboot. Se a versão não for ≥ 8 ou não se conseguir ler, o bloco recusa gravar e o site mostra «é preciso o Optiboot 8, com do_spm, e os bits de bloqueio a 0x2F». *(A confirmar na 1.ª gravação.)*
2. **Firmware:** `pio run -e crietiva_mcu -t upload` (o MCP2221A não tem DTR: carregar no reset do bloco quando o upload começar). O PlatformIO recusa compilar se o firmware passar dos 24 064 B (o início da zona do programa).
3. O resto é igual ao ESP32: o site deteta a placa pelo PING.

O ambiente `crietiva_mcu` também corre num Arduino Uno com o Optiboot 8, com o programa na flash como no bloco. Com o bootloader de origem, usa-se o ambiente `uno` (secção «Testar num Arduino Uno ou Nano normal»).

### Memória do ATmega328P

- Programa do aluno: flash **005E00h–007DFFh** (8 KB, 64 páginas de 128 B), logo abaixo do Optiboot (7E00h). Decidido a 3-12-2026; o D2.a tinha 004000h–005FFFh, que só deixava 16 KB para o firmware. O registo de programa válido (marca, comprimento e CRC, 5 B) fica na EEPROM *(proposta: o D2.a não diz onde fica)*.
- O firmware tem de caber abaixo de 005E00h: ocupa 14 118 B dos 24 064 B (sobram 9 946 B). A zona está definida em `PROG_BASE` (`src/store_avr.cpp`) e o limite em `board_upload.maximum_size` (`platformio.ini`); o compilador verifica que a zona não entra no Optiboot.
- Limites da máquina virtual no AVR: 48 variáveis globais, 64 células de pilha (argumentos, variáveis locais e contas) e 16 chamadas encadeadas. No ESP32: 255, 255 e 64. O site avisa antes de enviar um programa com globais a mais.

## Diferenças em relação ao simulador do site

- Contas inteiras em 32 bits, com volta (o site usa números de 64 bits do JavaScript e só dá a volta quando guarda numa variável). Só se nota em contas intermédias acima de 2 147 483 647.
- `float` de 32 bits (no site, 64 bits): as últimas casas decimais podem diferir. O `Serial.print` mostra no máximo 7 casas.
- Comparações de `unsigned long` acima de 2 147 483 647 (por exemplo, `millis()` depois de 24,8 dias) são feitas com sinal.
- Velocidade: o site conta ≈ 4 000 instruções por milissegundo; o bloco real é mais rápido ou mais lento conforme a placa. Programas que dependem da velocidade do `loop()` sem `delay()` comportam-se de forma diferente.
- `Serial.begin(...)` é ignorado: a porta está sempre a 57 600 baud.
- Durante um `delay()` o bloco continua a ouvir a porta série, por isso o site consegue sempre parar ou substituir o programa.
- No ESP32: saídas a 3,3 V, `analogRead` de 0 a 3,3 V, PWM a ≈ 1 kHz (no Uno, 490 Hz) e A0 sem pull-up.

## Testes

```sh
make -C test/host               # firmware compilado para o PC
node test/run_tests.js          # 29 programas (site vs firmware) + 7 testes do protocolo
make -C test/host STORE=eeprom  # o mesmo, com o programa na EEPROM (como no Arduino Uno/Nano)
node test/run_tests.js eeprom   # os 36 testes + 5 da EEPROM
node test/browser_test.js       # editor no Chromium (Playwright) com uma porta série falsa ligada ao firmware
node test/avr/teste_uno.js      # firmware do Uno compilado como no Arduino IDE, a correr no simulador simavr
```

`run_tests.js` corre cada programa no simulador do site e no firmware (com tempo virtual) e compara o texto do monitor série e o erro (mensagem e linha). Os programas estão em `test/programas.js`, incluindo os exemplos do editor. Com `eeprom`, junta o tamanho máximo (1016 B), o programa guardado depois de desligar, a EEPROM alterada (não corre) e o envio interrompido (apaga o programa antigo).

`test/avr/teste_uno.js` compila o firmware com `test/avr/compilar_uno.sh` (as opções do Arduino IDE, com `-Wall -Wextra -Werror`) e corre o binário AVR no simavr (`test/avr/uno_sim.c`) com os exemplos do editor: PING, «Pisca um LED» (D7 a cada 500 ms), «Contador» (o mesmo texto do site), reset com o programa guardado, erro em execução, STOP, o semáforo e um programa de 1017 B, que é recusado. O bootloader não é simulado. Precisa de `sudo apt install gcc-avr avr-libc binutils-avr arduino-core-avr libsimavr-dev` (Ubuntu 24.04). No CI correm também a compilação no Arduino IDE (Uno e Nano) e o ambiente `uno` do PlatformIO.

## Pontos em aberto

1. Testar numa placa ESP32 real (ligar um LED com 220 Ω ao GPIO 26 e enviar o exemplo «Pisca um LED (D7)»).
2. Passar para o D3.a a nova zona do programa (005E00h–007DFFh) em vez da do D2.a (004000h–005FFFh).
3. Confirmar o Optiboot a gravar (versão ≥ 8 com `do_spm`, 16 MHz), os fusíveis e os bits de bloqueio (0x2F).
4. As partes do protocolo marcadas como *proposta* em PROTOCOLO.md (CRC, conteúdo do PING, texto fora das tramas, códigos de erro) têm de passar para o D3.a se forem aceites.
5. Testar num Arduino Uno ou Nano real: o reset e o bootloader quando o site abre a porta, e o tempo de escrita na EEPROM (o simulador não o modela).
