# Arquitetura

## Camadas

| Camada | Onde | Muda quando |
|---|---|---|
| Motor | `core/` | quase nunca; mudanças valem para todos os projetos |
| Tema | `temas/<tema>/` | muda a identidade visual (cores, fontes, fundo, logo, transição) |
| Projeto | `projetos/<projeto>/` | cada evento/série: telas, cenas, textos e assets |

Cada HTML de projeto carrega, nesta ordem: `core/motion.css`, `temas/x/tema.css`, `core/motion.js`,
`temas/x/marca.js`, `temas/x/tema.js` e, no fim do `<body>`, chama `M.tela({...})` ou `M.cena({...})`.

## Campos (schema) — fonte única

Cada tela/cena declara os campos uma vez:

```js
campos: {
  "Textos": {
    titulo: { tipo: "texto", padrao: "Silencie|o celular.", rotulo: "Título", ajuda: "| quebra a linha" }
  }
}
```

Tipos: `texto`, `textarea`, `numero`, `bool`, `cor`, `opcao` (`opcoes: [[valor, rótulo]]` ou `"@cenas+contagem"`),
`data`, `hora`, `lista` (`itens: {...}`; vai na URL como JSON).

**Listas por canal:** uma `lista` com `porCanal: true` ganha em cada item o subcampo **Exibir em**
(projeção e live / só projeção / só live). A `saida.html` passa `?canal=projecao|live` ao motion (`M.canal`) e o core
remove da lista os itens de outro canal antes do `montar` (`M.noCanal(item)` para usos próprios). Sem `canal`
(prévia, link direto) aparecem todos; a prévia do painel tem "Prévia como projeção/live". Assim um mesmo projeto
serve aos dois canais.

Daí saem automaticamente: o objeto de config `C`, a leitura da URL (`?titulo=...`) e o formulário do painel
(o painel abre cada arquivo com `?schema=1` e recebe os campos por `postMessage`).

**Cascata:** padrão do core < campos do tema < `padroes` da página (ex.: foto de fundo do projeto) < campos da página < URL.

## Relógio e exportação

Nunca use `setTimeout`, `setInterval` ou `Date.now()` direto. Use:

- `M.depois(s, fn)` / `M.cada(s, fn)` — retornam função para cancelar
- `M.agora()` — "agora" em ms (contagens)
- `M.tempo()` — segundos desde o início

No modo `?render=1` o relógio é virtual: `window.__motionSeek(t)` dispara os timers até `t` e posiciona
**todas** as animações CSS/WAAPI (`document.getAnimations()`) no instante exato. Por isso a exportação
quadro a quadro é determinística, inclusive dentro dos iframes das cenas. Partículas e fundos usam
posições calculadas (sem `Math.random`), então são iguais em toda exibição.

## Telas, cenas e sequência

- **Cena** (`M.cena`): conteúdo isolado. Aberta sozinha mostra fundo, logo mini e faixa; dentro de uma tela
  recebe `?embed=1` e fica transparente. Ao receber `{motion:"sair"}` ganha a classe `.saindo` (animação de saída).
- **Tela** (`M.tela`): orquestra. `M.sequencia({ itens, local, transicao, duracao, aoMudar, aoTrocar })`
  alterna a tela local e as cenas em **dois iframes** (a próxima pré-carrega enquanto a transição cobre a tela).
- Parâmetros da cena via tela mãe: `celulares.titulo=...` vira `titulo=...` na cena `cena-celulares.html`.
  Campos globais do tema (cores, fundo) são repassados automaticamente.

## Controle central (servidor + saídas)

`tools/servidor.mjs` (Node, sem dependências, só em `localhost`) serve o kit e guarda o estado de cada canal:

```
canais.projecao | canais.live
  atual    { id, url, nome, desde } ou null      o que está no ar
  comando  { id, acao }                          último comando pontual (proxima, pausar, continuar)
  motion   { id, proxima, pausa, pausado }       o que o motion no ar aceita (relatado pela saída)
  saida    true se há uma saída aberta no canal
  seguir   (live) true = acompanha a projeção
```

Cada comando vale só para o canal indicado (`ambos` = os dois). Com `live.seguir`, `exibir` na projeção também vai
para a live; `tirar`, `proxima`, `pausar` e `continuar` só a acompanham se ela estiver mostrando o mesmo motion.
Comandos enviados para a live valem só para a live.

- **Saída** (`saida.html?canal=X`): URL fixa no Holyrics/OBS. Consulta `GET /api/estado?desde=versao`
  (long-polling: o servidor segura a resposta até algo mudar; funciona no navegador antigo do Holyrics).
  Quando `atual.id` muda, carrega o motion no iframe livre, espera `M.pronto` e faz o fade sobre o anterior
  (que recebe `{motion:"sair"}`). Cada `comando.id` novo é repassado ao motion como `{motion:"comando", acao}`.
  A cada segundo (e logo após cada comando) a saída lê `M.estado()` do motion e envia `POST /api/relato`
  quando muda; o painel usa isso para habilitar os botões e trocar Pausar ↔ Continuar.
- **Motions**: o core escuta `{motion:"comando", acao}`. `M.sequencia` registra `proxima`, `pausar` e `continuar`
  em `M.comandos` e informa o estado em `M.estadoRemoto`. Sem registro, `proxima` usa `M.teclas["ArrowRight"]`
  e pausar/continuar alternam `M.teclas[" "]`. `M.estado()` resume o que o motion aceita; ele também vai no
  schema (`controles`), para o painel habilitar os botões mesmo com a saída fechada.
- **Painel**: `POST /api/comando { canal, acao, url, nome }` com a URL relativa à raiz do kit
  (`projetos/<projeto>/<tela>.html?...`). Também aceita `GET` com os mesmos parâmetros, para atalhos externos.
- **OBS** (`tools/obs.mjs`, `config/local.json`): por canal, `exibir` deixa `exibindo = null`; a saída carrega o motion
  com `?espera=1` (o core mostra o 1º quadro parado, classe `html.esperando`, e resolve `M.pronto`). No primeiro relato
  da saída (ou em 4 s) o servidor troca o OBS para `cena` — ou liga `fonte` na cena atual se `atual.sobreposicao` — e
  marca `exibindo = id`; a saída então manda `{motion:"iniciar"}`. `tirar` espera a animação de saída (0,65 s) e volta
  à cena anterior / desliga a fonte. Se o operador sair da cena do motion no OBS, o canal fica vazio.
- **Itens prontos** (`estado.itens`, salvos em `dados/itens.json`): `{ id, nome, url, sobreposicao, projeto, tela, telaNome }`.
  `POST /api/itens` salva/remove/ordena; `exibir` aceita `item=<id>` e grava `atual.item`. O painel (completo ou
  `?compacto=1`), a doca do OBS e o módulo do Holyrics (`integracoes/holyrics/motion-kit.js`, que consulta
  `/api/estado` a cada segundo) usam a mesma lista.
- **Projetor** (`projetor/main.cjs`, Electron): informa os monitores em `POST /api/projetor {acao:"telas"}` a cada 5 s
  (`estado.projetor.conectado` cai após 12 s sem notícia) e segue `estado.projetor.mapa` (chave do monitor → canal):
  para cada monitor mapeado abre uma janela transparente, sem foco, que ignora o mouse, `alwaysOnTop("screen-saver")`
  reafirmado a cada 2 s, carregando `saida.html?canal=X&projetor=1`. `identificar` e `oculto` vêm pelo mesmo estado.
- `url` só aceita caminhos do próprio kit. O estado no ar é salvo em `dados/estado.json` (fora do git).

## Layout por modos

Blocos `.bloco` são posicionados por `M.poe(el, [x, y, escala, opacidade])` e a troca entre modos
(`normal`, `alt`, `reta`, `fim`) é uma transição CSS em `transform`. Barato e fácil de ajustar.

## Convenções visuais (tema IPF)

- Área segura: texto começa em `x = 150px` (`--seg-x`); o visual da direita fica centrado em `--vis-x/--vis-y` (1450, 540), sobre a arte geométrica.
- Animações preferencialmente em `transform` e `opacity`; `clip-path` e `filter` animados também funcionam (inclusive na exportação) quando o desenho pede. Entradas `--e-entra`, deslocamentos `--e-move`, saídas `--e-sai`. Escalonamento de 0,12 s.
- Títulos revelados por máscara (`M.linhas` + `.revela`); versículos com aspas em trigo e referência em caixa alta.
- Cores: Azul Noite (fundo), Azul IPF (formas), Verde Broto (destaque), Branco Osso (texto), Trigo (acento raro).
- Versículos sempre com livro, capítulo, versículo e versão.
