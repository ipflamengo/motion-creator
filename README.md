# Motion Kit

Motions em HTML 1920×1080 para telão, **OBS** e **Holyrics**: contagens regressivas, avisos, versículos,
encerramentos e terços inferiores. Funciona **offline** (fontes locais), é editável por um **painel** e
exporta **vídeo** (MP4, ou MOV/WebM com transparência).

## Estrutura

```
core/              motor genérico (não muda por evento)
  motion.js        campos, config, relógio, cenas, sequência, transições, exportação
  motion.css       palco, estados, utilitários e keyframes
temas/
  ipf/             identidade da Igreja Presbiteriana no Flamengo
  juntos-2026/     show "Juntos 2026" (letreiro do convite, fundo de palco, flare)
    tema.css       cores, tipografia, fundo assinatura, componentes de texto
    tema.js        fundo procedural, logo, transição "faixa", campos globais
    marca.js       caminhos SVG do logo (cruz + folha)
    fontes/        Archivo, Source Sans 3, Crimson Pro (WOFF2, licença OFL)
    assets/        logo.svg, folha.svg
projetos/
  index.js         lista de projetos do painel
  culto-domingo/   primeiro projeto (telas, cenas, assets)
  juntos-2026/     show Juntos 2026 — Carla Cipriano (04/12/2026)
modelos/
  projeto-base/    ponto de partida para um projeto novo
tools/render.mjs   exportação quadro a quadro (Playwright + ffmpeg)
tools/servidor.mjs servidor local com controle central (Node, sem dependências)
tools/obs.mjs      cliente do obs-websocket v5 · tools/obs-simulado.mjs: OBS falso para testes
config/            exemplo.json (modelo) e local.json (senhas, fora do git)
integracoes/       holyrics/motion-kit.js: módulo do Holyrics com os botões dos itens prontos
projetor/main.cjs  Projetor (Electron): janelas transparentes por cima do Holyrics · iniciar-projetor.bat
painel.html        painel genérico: edita campos, gera o link, prévia ao vivo, envia para as saídas
saida.html         saída de um canal (projeção / live): URL fixa que recebe os motions do painel
docs/              arquitetura e receitas
```

## Uso rápido

1. Abra `painel.html` no navegador (para o Holyrics, use `iniciar-servidor.bat`, veja abaixo), escolha o projeto e a tela, ajuste e clique em **Copiar link**.
2. **OBS:** Fonte › Navegador, desmarque "Arquivo local", cole o link, 1920×1080, FPS 30.
   **Holyrics:** item de mídia do tipo URL.
3. Atalhos na tela (OBS: botão direito › Interagir): **→** próxima cena · **Espaço** pausa · **F** tela cheia.

Também dá para editar direto no arquivo: cada tela/cena tem um bloco `EDITE AQUI` com os campos
e seus valores `padrao`.

## Holyrics (e programas que não abrem `file:///`)

O item URL do Holyrics não abre arquivos locais. Use o servidor local (com Node.js ganha o controle central, abaixo; sem Node, cai num servidor simples em PowerShell):

1. Dê dois cliques em **`iniciar-servidor.bat`**. Abre uma janela preta e o painel no navegador em `http://localhost:8080/painel.html`.
2. Copie o link no painel (agora começa com `http://localhost:8080/...`) e cole no item URL do Holyrics.
3. Deixe a janela do servidor aberta durante o culto (pode minimizar).

Os links `http://localhost` também funcionam no OBS. Se algo não aparecer, abra `http://localhost:8080/diagnostico.html`
no mesmo lugar para ver o que o navegador suporta; erros de script aparecem numa caixa vermelha na tela.

## Controle central (projeção + live)

Com o servidor aberto, o painel vira a mesa de controle: você prepara a tela e manda para a **projeção**, para a
**live** ou para **ambos**, sem copiar link. Cada saída carrega uma URL fixa, colada uma vez só:

| Onde | URL fixa |
|---|---|
| Holyrics (item URL, na projeção) | `http://localhost:8080/saida.html?canal=projecao&fundo=preto` |
| OBS (fonte de navegador, na live) | `http://localhost:8080/saida.html?canal=live` |

1. Dê dois cliques em **`iniciar-servidor.bat`** (usa o Node.js; sem Node, abre o servidor simples sem controle central).
2. No painel, ajuste a tela e clique em **▶ Projeção**, **▶ Live** ou **▶ Ambos**. Cada botão vale só para o seu canal:
   a projeção não mexe na live e vice-versa (um terço inferior vai só para a live, por exemplo).
3. Em cada canal há **Próxima**, **Pausar/Continuar** e **Tirar**. Os botões seguem o estado real: ficam apagados quando
   o motion no ar não tem a ação e **Pausar** vira **Continuar** enquanto está pausado. "Saída fechada" avisa que o
   Holyrics/OBS não está com a `saida.html` aberta naquele canal.
   **Live acompanha a projeção** (desligado por padrão): o que vai para a projeção também entra na live, mas os botões da
   live continuam manuais e valem só para ela; um motion avulso na live (terço inferior) não é afetado pelos controles da projeção.
4. O que está no ar fica salvo em `dados/estado.json`: se o servidor reiniciar, as saídas voltam ao mesmo motion.
   Ao selecionar o item URL no Holyrics, ele já mostra o que está no ar na projeção.

**OBS e Holyrics no automático:** com `config/local.json`, o ▶ do painel faz o próprio OBS trocar para a cena do motion
(ou ligar a fonte por cima, no terço inferior) e o motion só começa quando já está no ar; Tirar devolve o OBS à cena
anterior. Cada computador pode usar o painel só com o seu canal (*Estação* no topo). Passo a passo, inclusive a projeção
pelo Holyrics via NDI: [docs/integracao-obs-holyrics.md](docs/integracao-obs-holyrics.md).

**Projetor por cima do Holyrics:** `iniciar-projetor.bat` abre janelas transparentes, sempre no topo, nos monitores
escolhidos no painel (*Telas da projeção*). O motion entra com fade por cima da projeção do Holyrics e sai no Tirar;
Ctrl+Alt+Shift+H esconde tudo. Detalhes e roteiro de teste em [docs/integracao-obs-holyrics.md](docs/integracao-obs-holyrics.md).

**Painel dentro do OBS e do Holyrics:** salve cada configuração como **item pronto**. Os itens aparecem numa doca
do OBS (`painel.html?compacto=1&estacao=live`) e como botões no módulo `integracoes/holyrics/motion-kit.js` do
Holyrics, sem sair do programa.

Atalhos externos (Holyrics, Stream Deck): `http://localhost:8080/api/comando?canal=projecao&acao=exibir&url=projetos/culto-domingo/cena-aviso.html&nome=Aviso`
(ações: `exibir`, `tirar`, `proxima`, `pausar`, `continuar`; canal `projecao`, `live` ou `ambos`). Detalhes em [docs/arquitetura.md](docs/arquitetura.md).

## Projeto culto-domingo

| Arquivo | Uso |
|---|---|
| `antes-do-culto.html` | Contagem até o culto com cenas em sequência, reta final de 10 s e tela "Já vamos começar" |
| `final-do-culto.html` | Abertura com o logo e slides em rodízio (recado / versículo) |
| `terco-inferior.html` | Nome de quem prega/canta, fundo transparente para a câmera |
| `cena-celulares.html` | Silencie o celular |
| `cena-oracao.html` | Momento de oração com versículo |
| `cena-versiculo.html` | Versículo com palavras surgindo uma a uma |
| `cena-aviso.html` | Aviso livre (boas-vindas, PIX, programação) com imagem/QR opcional |

## Projeto juntos-2026

Importado do projeto original "Juntos 2026" e adaptado ao Motion Kit (tema `temas/juntos-2026`).

| Arquivo | Uso |
|---|---|
| `antes-do-evento.html` | Contagem até 04/12 às 20:20 com as cenas em sequência; reta final de 10 s com números gigantes e flare que revela o letreiro e "Vamos começar" |
| `final-do-evento.html` | Letreiro grande e slides em rodízio (agradecimento, versículo, redes, endereço, boa noite); slides podem ser só projeção / só live |
| `terco-inferior.html` | Nome da cantora sobre a câmera (sobreposição transparente) |
| `cena-celulares.html` · `cena-redes.html` · `cena-versiculo.html` · `cena-aviso.html` | Silencie o celular · siga nas redes (foto no círculo ou QR) · Salmos 100.4 (ARA) palavra por palavra · aviso livre (PIX, lanchonete, lojinha…) |

## Exportar vídeo

```bash
npm install                 # instala o Playwright (uma vez)
npx playwright install chromium
node tools/render.mjs projetos/culto-domingo/antes-do-culto.html --params "min=1" --duracao 30
node tools/render.mjs projetos/culto-domingo/terco-inferior.html --duracao 8 --alfa mov
npm run previas             # PNG de cada tela e cena em exports/previas/
```

Precisa do **ffmpeg** no PATH (Windows: `winget install ffmpeg`).

## Skills para o Claude

A pasta `.claude/skills/` traz as skills do **HyperFrames** (HTML → vídeo MP4), usadas quando o pedido é um vídeo
fechado (vinheta, chamada para redes) em vez de um motion ao vivo. Qualquer sessão do Claude Code aberta nesta pasta já as encontra.

## Documentação

- [docs/arquitetura.md](docs/arquitetura.md): como o kit funciona por dentro
- [docs/criando-motions.md](docs/criando-motions.md): nova cena, novo projeto, novo tema, exportação
- [docs/integracao-obs-holyrics.md](docs/integracao-obs-holyrics.md): OBS e Holyrics disparados pelo painel
- [docs/ideias.md](docs/ideias.md): melhorias combinadas para depois
- [CLAUDE.md](CLAUDE.md): convenções para quem (ou qual IA) for editar o código
