# Site criETiva (rascunho v3, 2026-12-03)

Site estático da criETiva, com o ambiente de simulação: a **Bancada** (simulador de circuitos) e o **editor do bloco MCU** (blocos e C). Tudo corre no browser, sem servidor.

| Página | Ficheiro | O que é |
|---|---|---|
| Site | `site/index.html` | Apresentação da empresa e do kit (PT por defeito, botão EN) |
| Editor do MCU | `site/programar.html` | Programação por blocos (Kit 3) e em C (Kit 4), placa de teste, monitor série |
| Bancada | `index.html` (raiz do repositório) | Simulador de circuitos com os blocos do kit |

Com o GitHub Pages ativo: `https://rafaelandresmaio2005-ui.github.io/bancada-crietiva/site/` (site), `.../site/programar.html` (editor) e `.../` (Bancada).

## Como funciona o editor

- `mcu/blocos.js`: blocos do kit (Blockly) e gerador de C. Os blocos geram sempre C; o que corre é esse C.
- `mcu/crietiva-c.js`: compilador e interpretador do subconjunto de C (estilo Arduino) no browser. Pinos do bloco: D2, D7, D8, D9 (PWM), D10 (PWM) e A0. Suporta `setup`/`loop`, variáveis (`int`, `long`, `byte`, `bool`, `float`, com o tamanho do AVR), funções, `if`/`else`, `for`, `while`, `do`, `#define`, `pinMode`, `digitalWrite`, `digitalRead`, `analogRead`, `analogWrite`, `delay`, `millis`, `map`, `constrain`, `random`, `Serial.print`/`println`. Ainda não suporta vetores (arrays) nem `tone()`; os erros vêm em português, com a linha.
- `mcu/editor.js`: interface. O trabalho fica guardado no browser (`localStorage`, chave `criETiva-editor-v1`). **Correr** testa na placa de teste; **Correr na Bancada** guarda o programa (chave `criETiva-programa-v1`) e abre a Bancada com o MCU 2×2 em «Programa do editor». Se a Bancada já estiver aberta, atualiza sozinha.
- **Enviar para o bloco (USB)** compila o programa para bytecode (`mcu/crietiva-bc.js`) e envia-o ao bloco por Web Serial a 57 600 baud, com o protocolo IF-08 (`mcu/usb.js`); precisa do Chrome ou do Edge num computador. O texto do `Serial.print` do bloco aparece no monitor série e os erros do bloco aparecem no editor com a linha, com as mesmas frases do simulador. O firmware está em `../firmware/` (ESP32 para o protótipo, ATmega328P para o bloco final); o protocolo e o bytecode estão em `../firmware/PROTOCOLO.md`.
- O interpretador deste site continua a ser o modelo de comportamento: os testes do firmware (`../firmware/test/`) correm os mesmos programas nos dois e comparam o resultado.
- `vendor/blockly/`: Blockly 11.2.2 (Apache 2.0), copiado para não depender de uma CDN.

## Bancada: alterações para ficar coerente com o D2.a v1.0

- Quadrícula de 40 × 40 mm (régua em mm), bateria 80 × 40 mm.
- Bateria por omissão = bloco bateria criETiva: 5,04 V, limitação a 0,494 A e rearranque ao fim de 0,39 s (valores de projeto, por confirmar em ensaio). As baterias dos exemplos passaram todas a este bloco.
- Pinos do MCU com 245 Ω (220 Ω no bloco + ≈ 25 Ω do pino); saídas só a 5 V (saiu a opção de 3,3 V).
- MCU 2×2 com a opção «Programa do editor».
- LDR PDV-P8103 (16–33 kΩ a 10 lx; o modelo usa 23 kΩ). O expoente 0,7 e os limites de 100 Ω e 1 MΩ vêm do modelo anterior e ainda não foram confirmados na folha de dados.

Por resolver na Bancada: o LED do kit tem 150 Ω no próprio bloco (a Bancada modela o LED sozinho), e os exemplos com 555, LM386, altifalante, lâmpada e motor usam componentes que não estão nos kits.

## Passagem para o WordPress (crietiva.web.ua.pt)

Página de apresentação: uma página com o bloco «HTML personalizado» a conter o `<main>` do `index.html`, o CSS em Aparência → Personalizar → CSS adicional e as imagens na Biblioteca multimédia (atualizar os `src`). O botão PT/EN depende do `script.js`; no WordPress é mais limpo fazer duas páginas (PT e EN).

A Bancada e o editor são aplicações com vários ficheiros: o mais simples é deixá-las no GitHub Pages e pôr no WordPress ligações (ou um `<iframe>`) para elas.
