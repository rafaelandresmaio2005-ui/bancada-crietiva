#!/usr/bin/env python3
"""Embute os tipos de letra de site/fonts/ nas folhas de estilo, em base64.

Assim o site e o editor mostram os tipos de letra certos mesmo abertos com duplo clique
(o Chrome não carrega ficheiros de tipos de letra a partir de file://) e o CSS pode ser
colado no WordPress sem enviar os .woff2 para a Biblioteca multimédia.

Uso (na raiz do repositório):  python3 site/tools/embutir-fontes.py
Reescreve só o bloco entre os marcadores INICIO e FIM em cada folha de estilo.
"""
import base64
import pathlib
import re

SITE = pathlib.Path(__file__).resolve().parent.parent
INICIO = '/* @font-face: gerado por tools/embutir-fontes.py a partir de fonts/*.woff2 (não editar à mão) */'
FIM = '/* fim dos @font-face gerados */'

FACES = {
    'sg700': ('Space Grotesk', '700', 'space-grotesk-700.woff2', None),
    'inter': ('Inter', '100 900', 'inter-variable.woff2', None),
    # o subconjunto latino do Inter não tem o Ω: vem de um ficheiro à parte, só com esse carácter
    'omega': ('Inter', '100 900', 'inter-omega.woff2', 'U+03A9'),
}
ALVOS = {
    'style.css': ['sg700', 'inter', 'omega'],
    'mcu/editor.css': ['sg700'],
}


def regra(chave):
    familia, peso, ficheiro, intervalo = FACES[chave]
    dados = base64.b64encode((SITE / 'fonts' / ficheiro).read_bytes()).decode()
    extra = f';unicode-range:{intervalo}' if intervalo else ''
    return (f'@font-face{{font-family:"{familia}";font-style:normal;font-weight:{peso};font-display:swap;'
            f'src:url(data:font/woff2;base64,{dados}) format("woff2"){extra}}}')


for alvo, chaves in ALVOS.items():
    p = SITE / alvo
    css = p.read_text(encoding='utf-8')
    bloco = '\n'.join([INICIO, *[regra(c) for c in chaves], FIM])
    novo, n = re.subn(re.escape(INICIO) + r'.*?' + re.escape(FIM), lambda _: bloco, css, flags=re.S)
    if n != 1:
        raise SystemExit(f'{alvo}: marcadores em falta ou repetidos ({n})')
    p.write_text(novo, encoding='utf-8')
    print(f'{alvo}: {len(chaves)} tipo(s) de letra, {len(novo.encode()) // 1024} KB')
