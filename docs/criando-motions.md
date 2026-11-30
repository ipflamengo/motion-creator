# Receitas

## Nova cena num projeto existente

1. Copie `modelos/projeto-base/cena-exemplo.html` para `projetos/<projeto>/cena-<id>.html`.
2. Ajuste `id` (igual ao nome do arquivo sem `cena-`), `nome` e os `campos`.
3. Monte o conteúdo em `montar(C)`. Visual da direita: elemento `.vis` centrado em `--vis-x/--vis-y`.
4. Registre em `projetos/<projeto>/projeto.js` (lista `cenas`). Ela aparece no painel e nas opções da sequência.

Slides ou sequências que podem variar entre projeção e live: declare a lista com `porCanal: true`
(ex.: `slides: { tipo: "lista", porCanal: true, itens: {...} }`). Cada item ganha "Exibir em" no painel e o core
filtra sozinho pelo canal onde o motion está.

## Novo projeto

1. Copie `modelos/projeto-base` para `projetos/<novo-id>`.
2. Edite `projeto.js` (id, nome, telas, cenas) e adicione o projeto em `projetos/index.js`.
3. Coloque fotos, vídeos e QR codes em `projetos/<novo-id>/assets/` e use caminhos `assets/arquivo.jpg`.

## Novo tema

1. Copie `temas/ipf` para `temas/<novo>`.
2. Em `tema.css`, troque a paleta e as fontes (WOFF2 em `fontes/`); mantenha o mapeamento para os tokens do core
   (`--fundo`, `--texto`, `--destaque`, `--f-titulo`...).
3. Em `tema.js`, ajuste `fundo()`, `marcaMini()`, a transição e os campos globais. Mantenha os nomes das classes de texto
   (`.k`, `.t`, `.x`, `.v`, `.r`, `.selo`) para as cenas funcionarem com qualquer tema.
4. Nos HTML do projeto, aponte os `<link>`/`<script>` para o novo tema.

## Checklist de qualidade

- [ ] Abre sem internet e sem erros no console
- [ ] Texto dentro da área segura, legível sobre o fundo (véu ≥ 0,6 em fotos claras)
- [ ] Testado no painel, em 1920×1080 e no OBS a 30 fps; "Modo leve" ok em PC fraco
- [ ] Nada de `setTimeout`/`Date.now()` direto (use `M.depois`, `M.agora`)
- [ ] `npm run previas` para revisar todas as telas de uma vez
- [ ] Exportação de teste com `tools/render.mjs`

## Exportação

```bash
node tools/render.mjs <arquivo.html> --params "chave=valor&..." --inicio 0 --duracao 20 --fps 30
node tools/render.mjs <arquivo.html> --alfa mov      # ProRes 4444 com transparência (edição em Premiere/DaVinci)
node tools/render.mjs <arquivo.html> --alfa webm     # VP9 com transparência (leve, para web/OBS)
node tools/render.mjs <arquivo.html> --png 4         # um quadro no segundo 4
```
Use `--agora 2026-12-06T17:58:00` para renderizar uma contagem como se fosse aquele instante.
