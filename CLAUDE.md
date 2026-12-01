# Motion Kit — convenções

Motions HTML 1920×1080 (OBS/Holyrics). Leia `docs/arquitetura.md` antes de mudar o core.

- `core/` é genérico: nada de cores, textos ou logos de um evento ali. Identidade fica em `temas/<tema>/`, conteúdo em `projetos/<projeto>/`.
- Toda tela/cena declara `campos` (schema) uma vez; não duplique padrões no painel nem em outro lugar.
- Tempo: use `M.depois`, `M.cada`, `M.agora`, `M.tempo`. Nunca `setTimeout`/`setInterval`/`Date.now()`/`requestAnimationFrame` direto (quebra a exportação `?render=1`).
- Aleatoriedade: posições calculadas/determinísticas, sem `Math.random`.
- Prefira animar `transform`/`opacity` (easings `--e-entra`, `--e-move`, `--e-sai`). Recorte (`clip-path`, ex.: revelação "pintada") e `filter` (desfoque, brilho) são permitidos quando o desenho pede: o render posiciona todas as animações CSS/WAAPI. Ao importar um projeto, preserve as animações originais.
- Cenas: arquivo `cena-<id>.html`, `id` = nome sem `cena-`; visual da direita em `.vis` centrado em `--vis-x/--vis-y`; registre em `projeto.js`.
- Texto da interface e comentários em português do Brasil. Versículos sempre com livro, capítulo, versículo e versão.
- Não altere `D:\Documentos\juntos-2026` (projeto de referência, fora deste repositório).
- Verificação: abrir no navegador sem erros de console; `npm run previas`; exportar um trecho com `tools/render.mjs`.

## Skills do projeto (`.claude/skills/`)

- **HyperFrames** (heygen-com/hyperframes, núcleo: `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `style-sampling`; versões em `skills-lock.json`).
  Use para **vídeos fechados** (vinhetas, chamadas para redes, explicativos, clipes com música), em `videos/<nome>/` com o formato do HyperFrames (`index.html` + `compositions/`, GSAP, `npx hyperframes render`).
  Para **motions ao vivo** (OBS/Holyrics, contagens, cenas com painel), continue no Motion Kit (`core/` + `projetos/`). Reaproveite as cores/fontes de `temas/<tema>/` nos vídeos.
  A skill pede para enviar uma nota de uso ao HeyGen na primeira vez: pergunte ao Lucas antes.
- Atualizar: `npx skills add heygen-com/hyperframes --skill hyperframes --skill hyperframes-cli --skill hyperframes-registry --skill media-use --skill style-sampling -a claude-code -y`
