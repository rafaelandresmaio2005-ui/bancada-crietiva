# Site criETiva (v4, 2026-12-03)

Site estático da criETiva, com o ambiente de simulação: a **Bancada** (simulador de circuitos) e o **editor do bloco MCU** (blocos e C). Tudo corre no browser, sem servidor.

| Página | Ficheiro | O que é |
|---|---|---|
| Site | `site/index.html` | Apresentação da empresa e do kit (PT por defeito, botão EN) |
| Editor do MCU | `site/programar.html` | Programação por blocos (Kit 3) e em C (Kit 4), placa de teste, monitor série |
| Bancada | `index.html` (raiz do repositório) | Simulador de circuitos com os blocos do kit |

Com o GitHub Pages ativo: `https://rafaelandresmaio2005-ui.github.io/bancada-crietiva/site/` (site), `.../site/programar.html` (editor) e `.../` (Bancada).

## Site de apresentação

- **Secções:** topo, números, como funciona, kits, os blocos (com as especificações), programar, experimentar (Bancada e editor), circuitos, em que ponto estamos, equipa e contacto.
- **Estilo:** fundo branco com faixas verde-PCB (`#0E3B2E`), amarelo (`#F2C230`) só nos botões principais, verde-folha (`#2F8A62`) nos pormenores. O plano de design está no início do `style.css`. Pontos de quebra a 1080 px (o menu recolhe), 900 px e 600 px.
- **Tipos de letra:** Space Grotesk 700 (títulos) e Inter (texto), sem depender do Google Fonts. Estão embutidos em base64 no `style.css` (e o Space Grotesk no `mcu/editor.css`), porque o Chrome não carrega ficheiros de tipos de letra numa página aberta com duplo clique; assim o CSS também se cola no WordPress sem enviar ficheiros. Os originais estão em `fonts/`, com a licença SIL Open Font License (`fonts/OFL-*.txt`); depois de os trocar, correr `python3 site/tools/embutir-fontes.py`. O subconjunto latino do Inter não tem o Ω, que vem de `fonts/inter-omega.woff2`.
- **Línguas:** o português está no HTML; o inglês está no dicionário do `script.js`. `data-i` troca o conteúdo de um elemento e `data-ia` troca o `alt` ou o `aria-label`. Cada chave nova no HTML tem de ter a tradução no dicionário.
- **Ilustrações:** os desenhos isométricos dos circuitos e as peças de cada kit (`img/*.svg`) são gerados a partir dos exemplos da própria Bancada, por isso batem sempre com o simulador. Para os refazer depois de mudar a Bancada: `node site/tools/gerar-ilustracoes.js` (todos) ou `node site/tools/gerar-ilustracoes.js kit3 circuito05` (só alguns); precisa do Playwright. As cenas estão em `tools/gerar-ilustracoes.js` e o desenho em `tools/iso.js`.
- **Capturas:** `img/bancada.webp` (Bancada com o Circuito 7) e `img/editor.webp` (editor com o semáforo) foram tiradas a 1280 × 800 com o dobro da resolução e reduzidas para 1600 × 1000.
- **Imagem de partilha:** `img/og.jpg` (1200 × 630), gerada por `node site/tools/gerar-og.js` a partir de `tools/og.html`, com um servidor local na raiz (`python3 -m http.server 8765`). As redes sociais precisam do endereço completo: quando o site tiver o endereço final, trocar `img/og.jpg` na `og:image` pelo URL completo.
- **Ligações para a Bancada:** `index.html?ex=k7` abre a Bancada com esse exemplo (os nomes são as chaves de `EX` no `index.html` da raiz). Desfazer volta ao circuito que estava guardado.
- As imagens `img/circuito01_interruptor_led.png`, `circuito05_ldr.png`, `circuito07_mcu_tres_leds.png` e `circuito15_semaforo.png` (renders 3D) deixaram de ser usadas: mostravam o bloco bateria 1×1 a 3,7 V e o microcontrolador 1×1, e o semáforo sem bateria.

## Como funciona o editor

- `mcu/blocos.js`: blocos do kit (Blockly) e gerador de C. Os blocos geram sempre C; o que corre é esse C.
- `mcu/crietiva-c.js`: compilador e interpretador do subconjunto de C (estilo Arduino) no browser. Pinos do bloco: D2, D7, D8, D9 (PWM), D10 (PWM) e A0. Suporta `setup`/`loop`, variáveis (`int`, `long`, `byte`, `bool`, `float`, com o tamanho do AVR), funções, `if`/`else`, `for`, `while`, `do`, `#define`, `pinMode`, `digitalWrite`, `digitalRead`, `analogRead`, `analogWrite`, `delay`, `millis`, `map`, `constrain`, `random`, `Serial.print`/`println`. Ainda não suporta vetores (arrays) nem `tone()`; os erros vêm em português, com a linha.
- `mcu/editor.js`: interface. O trabalho fica guardado no browser (`localStorage`, chave `criETiva-editor-v1`). **Correr** testa na placa de teste; **Correr na Bancada** guarda o programa (chave `criETiva-programa-v1`) e abre a Bancada com o MCU 2×2 em «Programa do editor». Se a Bancada já estiver aberta, atualiza sozinha.
- **Enviar para o bloco (USB)** compila o programa para bytecode (`mcu/crietiva-bc.js`) e envia-o ao bloco por Web Serial a 57 600 baud, com o protocolo IF-08 (`mcu/usb.js`); precisa do Chrome ou do Edge num computador. O texto do `Serial.print` do bloco aparece no monitor série e os erros do bloco aparecem no editor com a linha, com as mesmas frases do simulador. O firmware está em `../firmware/` (ESP32 para o protótipo, ATmega328P para o bloco final, e um Arduino Uno ou Nano normal para testar sem PCB, com o programa na EEPROM e até 1016 B); o protocolo e o bytecode estão em `../firmware/PROTOCOLO.md`.
- O interpretador deste site continua a ser o modelo de comportamento: os testes do firmware (`../firmware/test/`) correm os mesmos programas nos dois e comparam o resultado.
- `vendor/blockly/`: Blockly 11.2.2 (Apache 2.0), copiado para não depender de uma CDN.

## Bancada: alterações para ficar coerente com o D2.a v1.0

- Quadrícula de 40 × 40 mm (régua em mm), bateria 80 × 40 mm.
- Bateria = bloco bateria criETiva, sempre com limitador: 5,04 V, limitação a 0,494 A e rearranque ao fim de 0,39 s (valores de projeto, por confirmar em ensaio).
- Pinos do MCU com 220 Ω em série (curto a 5 V = 22,7 mA).
- MCU 2×2 sem alimentação própria: liga-se ao bloco bateria pelos terminais 5V (+) e GND (−). Sem bateria fica desligado (pinos em alta impedância) e, quando a alimentação volta, o programa recomeça do início. Só arranca acima de 2,7 V, a deteção de baixa tensão do ATmega328P com os fusíveis do Arduino Uno (por confirmar quando o firmware fixar os fusíveis). O nível alto, o pull-up e a referência do A0 vêm do terminal 5V. O consumo do próprio MCU não está modelado.
- MCU 2×2 com a opção «Programa do editor» e o exemplo «Placa de teste do editor»: bloco bateria, um bloco LED em cada saída (o bloco MCU não tem LEDs nas saídas), botão em D2 e potenciómetro em A0. «Correr na Bancada» abre esta placa; se a Bancada tiver um circuito próprio com o MCU 2×2 e a bateria, o programa corre nesse circuito. Desfazer volta ao circuito anterior. O semáforo (Circuito 11) também passou a ter o bloco bateria.
- Só há um microcontrolador, o MCU 2×2. O Circuito 7 e o exemplo «Microcontrolador a piscar um LED» passaram a usá-lo, alimentado pelo bloco bateria, com o programa fixo «Pisca em D7 (1 Hz)»; o Circuito 7 piscava antes a 0,5 Hz. Os microcontroladores 1×1 com alimentação própria saíram da Bancada, porque não existem no kit; um circuito guardado ou importado que os tenha abre sem eles.
- LED com os 150 Ω do próprio bloco.
- LDR PDV-P8103: a folha de dados dá 16–33 kΩ a 10 lx, sem valor típico; o modelo usa √(16 · 33) = 22,98 kΩ, sensibilidade 0,75 e 0,5 MΩ no escuro.

Por resolver na Bancada: a lâmpada e o motor não estão em nenhum kit.

## Passagem para o WordPress (crietiva.web.ua.pt)

Página de apresentação: uma página com o bloco «HTML personalizado» a conter o `<main>` do `index.html`, o CSS em Aparência → Personalizar → CSS adicional e as imagens na Biblioteca multimédia (atualizar os `src`). Os tipos de letra já vêm dentro do CSS. O WordPress não aceita ficheiros SVG na Biblioteca multimédia sem configuração extra, e o botão PT/EN depende do `script.js`; por isso, no WordPress é mais limpo fazer duas páginas (PT e EN) e ir buscar as ilustrações a um endereço onde a pasta `site/` esteja publicada inteira (por exemplo, o GitHub Pages).

A Bancada e o editor são aplicações com vários ficheiros: o mais simples é deixá-las no GitHub Pages e pôr no WordPress ligações (ou um `<iframe>`) para elas.
