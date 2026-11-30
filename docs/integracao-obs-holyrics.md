# Integração com OBS e Holyrics

Objetivo: um clique em **▶** no painel (na mesa central ou na estação de cada operador) coloca o motion na tela
**pelo próprio programa**, com a transição dele, e o motion só começa a animar quando já está no ar.

```
painel ──► servidor ──► saída (saida.html) carrega o motion parado no 1º quadro
                   └──► OBS (websocket): troca para a cena do motion / liga a fonte por cima
                   ◄─── OBS confirma ──► saída manda "iniciar" ──► o motion começa
Tirar: o motion faz a saída ──► o OBS volta para a cena que estava antes
```

Sem `config/local.json` tudo continua funcionando como antes (sem comandar o OBS).

## 1. OBS da live

1. **Ativar o WebSocket** (OBS 28 ou mais novo já vem com ele): Ferramentas › Configurações do servidor WebSocket ›
   *Ativar servidor WebSocket*, porta **4455**, marque *Ativar autenticação* e crie uma senha.
2. **Cena do motion**: crie a cena **Motion** com uma *Fonte de navegador* chamada **Motion Kit - live**:
   - URL `http://localhost:8080/saida.html?canal=live`, largura 1920, altura 1080
   - **desmarque** *Desligar fonte quando não estiver visível* e *Atualizar navegador quando a cena ficar ativa*
     (a saída precisa ficar sempre conectada para preparar o motion antes de entrar)
   **Cena própria por tela (opcional):** crie também cenas como **Contagem** e **Final do culto**, cada uma com a
   mesma fonte (*Adicionar › Fonte de navegador › Adicionar existente › Motion Kit - live*) e o que mais quiser
   nelas (ex.: som ambiente, um vídeo de fundo). Em `config/local.json`, o bloco `"cenas"` diz qual cena cada tela
   usa (`"antes-do-culto.html": "Contagem"`); telas fora da lista usam a cena **Motion**.
3. **Sobreposições** (terço inferior): em cada cena de câmera, *Adicionar › Fonte de navegador › Adicionar existente ›*
   **Motion Kit - live**, posicione por cima de tudo e **deixe oculta** (olho fechado). O painel liga e desliga sozinho.
   Telas marcadas com `sobreposicao: true` em `projeto.js` usam esse modo; as outras trocam para a cena **Motion**.
4. **Configuração**: copie `config/exemplo.json` para `config/local.json` e preencha o bloco `live`
   (`url`, `senha`, `cena`, `fonte`). Apague o bloco `projecao` se a projeção não usar OBS.
5. Abra o `iniciar-servidor.bat`. A janela mostra *OBS configurado para: live* e o painel mostra **OBS conectado**
   na linha da Live. Se o OBS for aberto depois, o servidor conecta sozinho em alguns segundos.

Comportamentos:
- Se o operador trocar de cena no OBS enquanto um motion de tela cheia está no ar, o painel entende que o motion saiu.
- Se o OBS estiver fechado ou der erro, o motion entra mesmo assim na saída (o painel mostra "OBS: erro" com o motivo
  ao passar o mouse).

## 2. Projeção (Holyrics)

O Holyrics não exibe uma página web direto pela API e não recebe NDI (só envia). O item URL abre um navegador a cada
vez e depende de confirmação. Por isso há dois caminhos:

### Caminho recomendado: Projetor do Motion Kit (por cima do Holyrics)

Um aplicativo (Electron) abre, em cada monitor escolhido, uma janela **sem bordas, transparente, que não recebe
cliques e fica sempre no topo**, por cima da projeção do Holyrics. Sem motion no ar ela é invisível; no ▶ Projeção
o motion entra com fade por cima do Holyrics, e no Tirar sai e o Holyrics reaparece.

1. Na **estação da projeção** (a que tem o telão e o retorno), abra o `iniciar-servidor.bat` (se ainda não estiver
   aberto) e o **`iniciar-projetor.bat`**. Na primeira vez ele instala o Electron (`npm install`, uns 100 MB).
2. No painel aparece **Telas da projeção** com cada monitor. **Identificar** mostra o nome em letras grandes
   naquela tela por 3 s. Escolha *Mostra: Projeção* no telão (e no retorno, se quiser que o altar veja o motion);
   deixe *Desligada* nas outras. A escolha fica salva.
3. Pronto: ▶ Projeção (no painel, na doca ou no módulo do Holyrics) aparece por cima do Holyrics nas telas escolhidas.
   O módulo do Holyrics tira o motion sozinho quando o operador projeta uma música/versículo.

Segurança: **Ctrl+Alt+Shift+H** (em qualquer programa) esconde/mostra todas as janelas do projetor; o painel tem o
mesmo botão (*Esconder projetor*). Ctrl+Alt+Shift+R recarrega as janelas. Fechar a janela preta do projetor encerra.

**Roteiro do primeiro teste no culto** (com o Holyrics projetando uma letra no telão):
- [ ] O painel mostra "projetor conectado" e lista os monitores **da estação da projeção** (Aster).
- [ ] Identificar acende no monitor certo; telão = *Projeção*, retorno = como preferir.
- [ ] Sem motion no ar, o Holyrics aparece normal e responde a cliques.
- [ ] ▶ Projeção de uma contagem: entra com fade por cima da letra. Tirar: sai e a letra volta.
- [ ] Terço inferior na projeção: aparece por cima da letra, com o Holyrics visível atrás.
- [ ] Com o motion no ar, o operador avança um slide no Holyrics: o motion **continua por cima** (não perde o topo).
      Se o Holyrics "ganhar" o topo, me avise (há como reforçar).
- [ ] Projetar uma música com o módulo ativo tira o motion sozinho.
- [ ] Contagem rodando 5 min por cima do Holyrics sem travar (placa de vídeo).

### Alternativa: projeção passando por um OBS (Holyrics via NDI)

O telão passa a mostrar um **OBS em projetor de tela cheia**, que compõe o Holyrics e os motions. O operador continua
usando o Holyrics normalmente.

1. Instale o **NDI Runtime** e o plugin **DistroAV** (antigo obs-ndi) no OBS.
2. No Holyrics, ative a **saída NDI** da tela de projeção (Configurações de exibição / NDI) e deixe o Holyrics sem
   ocupar o monitor do telão (só NDI).
3. Abra uma **segunda instância do OBS** para a projeção (instalação portátil numa pasta própria, ou `--multi`), com
   WebSocket na porta **4456** e outra senha.
4. Cenas nesse OBS: **Holyrics** (fonte *NDI Source* do Holyrics em tela cheia) e **Motion**
   (fonte de navegador **Motion Kit - projeção** com `http://localhost:8080/saida.html?canal=projecao`, mesmas
   opções do item 2 da live). Clique com o botão direito no programa › *Projetor em tela cheia* › monitor do telão.
5. Preencha o bloco `projecao` em `config/local.json`.
6. **Voltar ao Holyrics sozinho**: no Holyrics, crie um gatilho (*Gatilhos*) para quando *exibir* qualquer
   música/texto/versículo, do tipo requisição **GET** para
   `http://localhost:8080/api/comando?canal=projecao&acao=tirar`.
   Assim, se o operador do Holyrics projetar algo, o motion sai e o OBS volta para a cena **Holyrics**.
   (Os nomes exatos dos menus podem variar com a versão do Holyrics; confira no primeiro teste.)

Resultado: ▶ Projeção no painel → o OBS da projeção faz a transição para o motion; Tirar (ou o Holyrics exibindo algo)
→ volta ao Holyrics. Nenhum navegador abre e nada precisa ser confirmado.

### Caminho simples: item URL do Holyrics (sem OBS na projeção)

Continua funcionando: o item URL com `saida.html?canal=projecao&fundo=preto` mostra o que estiver no ar na projeção.
O motion começa assim que o Holyrics abre o item (sem a espera de transição).

## 3. Painel dentro dos programas

Tudo parte dos **itens prontos**: no painel completo, ajuste uma tela e clique em **＋ Salvar esta tela como item**
(ex.: "Abertura 19h", "Aviso EBD", "Terço · Pr. João"). Os itens ficam no servidor (`dados/itens.json`) e aparecem
iguais no painel, na doca do OBS e no módulo do Holyrics. ✎ abre o item no formulário para ajustar (salvar com o
mesmo nome atualiza o item); ↑ ↓ ordenam; ✕ apaga.

### Doca no OBS (sem plugin)

No OBS: **Docas › Docas de navegador personalizadas**. Nome *Motion Kit*, URL:

- OBS da live: `http://localhost:8080/painel.html?compacto=1&estacao=live`
- OBS da projeção: `http://localhost:8080/painel.html?compacto=1&estacao=projecao`
- mesa com os dois canais: `http://localhost:8080/painel.html?compacto=1`

O modo compacto mostra só o estado do canal (Próxima, Pausar/Continuar, Tirar) e os itens prontos com ▶.
Encaixe a doca onde preferir (ao lado de Cenas/Fontes). Para criar ou editar itens, use o painel completo
(`http://localhost:8080/painel.html`) no navegador.

### Módulo do Holyrics

O arquivo `integracoes/holyrics/motion-kit.js` é um módulo JavaScript do Holyrics (2.24+, feito para a 2.30).
Ele mostra, no **painel de módulos abaixo da barra de favoritos**:

- um botão por item pronto (clique → Projeção / Live / Projeção + Live), aceso em vermelho quando está no ar;
- **Tirar**, **Próxima** e **Pausar/Continuar** de cada canal, acesos quando há motion no ar (Pausar vira ▶ amarelo
  quando pausado);
- e, se marcado nas configurações do módulo, **tira o motion da projeção quando o Holyrics exibe** uma música,
  texto, versículo ou aviso (dispensa o gatilho manual do item 2.6).

Instalação:
1. Libere o servidor para scripts: **Arquivo › Configurações › Avançado › JavaScript › Configurações ›
   Requisições permitidas** e adicione `http://localhost:8080`.
2. Adicione o módulo nos módulos JavaScript do Holyrics (área de JavaScript/Módulos das configurações avançadas),
   colando o conteúdo de `integracoes/holyrics/motion-kit.js`, e ative-o.
3. Nas configurações do módulo, confira o endereço do servidor (`http://localhost:8080`).
4. Com o `iniciar-servidor.bat` aberto, os botões aparecem; com ele fechado aparece "Motion Kit: servidor fechado".

Ainda não testado num Holyrics real (foi testado num ambiente que simula a API de módulos). No primeiro teste,
confira: o módulo carrega sem erro (log em `logs/module/motion_kit.txt`), os botões aparecem e o gatilho de música
tira o motion. Se o Holyrics reclamar de algum tipo de gatilho, apague da lista em `triggers()` os que não existirem
(`any_text`, `any_verse`, `any_announcement`).

## 4. Disparar de um lugar só ou de cada estação

- **Mesa central**: painel com *Estação: Todas* mostra ▶ Projeção, ▶ Live e ▶ Ambos.
- **Cada computador**: escolha *Estação: Projeção* ou *Live* no topo do painel (fica salvo naquele navegador, ou use
  `painel.html?estacao=live`). Aparecem só os botões daquele canal.
- **Live acompanha a projeção**: o que vai para a projeção também entra na live; os botões da live continuam manuais.

## 5. Testar sem OBS

`node tools/obs-simulado.mjs --porta 4455 --senha teste` simula um OBS (cenas *Câmera*, *Motion*, *Louvor*) e mostra
no terminal cada troca de cena e de fonte. Aponte o `config/local.json` para ele e use o painel normalmente.
