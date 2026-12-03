# Site criETiva — rascunho v2 (2026-12-03)

Site estático da criETiva (rascunho v2). Abre `index.html`; PT por defeito, botão EN.

## O que mudou face ao v1
- **Kits corrigidos pelo D2.a v1.0:** no v1 o MCU estava no Kit 4 e o Kit 3 tinha "sensores"; agora Kit 3 = condensador, díodos, zener, NPN e MCU com programação por blocos; Kit 4 = sensores e programação em C. Conteúdos dos Kits 1 e 2 completos.
- **Especificações:** bateria 2×1 e MCU 2×2; caixa PLA com parafusos; bateria Li-Po/USB-C com limite ≈ 0,5 A e rearranque; pinos do MCU com resistência em série; programação no browser (Chrome/Edge) sem instalar nada.
- **Nova secção "Em que ponto estamos"** (linha temporal D1 → D2 → protótipos → 2.º semestre), para as atualizações do D4.
- **Equipa:** nomes e papéis (Equipa 1/2, CTO, MCM), sem contactos. No v1 estavam "WP1/WP2" como marcadores.
- Exemplo de código coerente com os blocos (pisca D7); quadro do topo com MCU 2×2; logótipo sem espaços; menu visível em telemóvel.

## Passagem para o WordPress (crietiva.web.ua.pt)
Opção mais simples: uma página com o bloco "HTML personalizado" a conter o `<main>` do `index.html`, o CSS em Aparência → Personalizar → CSS adicional e as imagens na Biblioteca multimédia (atualizar os `src`). O botão PT/EN depende do `script.js`; no WordPress é mais limpo fazer duas páginas (PT e EN).
