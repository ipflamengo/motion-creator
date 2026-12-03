/* =====================================================================
   MOTION KIT — core/motion.js   (window.M)
   Motor genérico dos motions HTML 1920×1080. Não edite por evento:
   identidade visual fica em temas/<tema>/, conteúdo em projetos/<projeto>/.

   Peças principais
   - Campos (schema): cada tela/cena declara seus campos UMA vez, com tipo,
     padrão e rótulo. Daí saem: a config, a leitura da URL e o painel.
   - Cascata: padrões do core < tema < tela/cena < URL (?chave=valor).
   - Relógio: M.tempo(), M.agora(), M.depois(), M.cada(). Em ?render=1 o
     relógio é virtual e controlado por window.__motionSeek(t) (exportação).
   - Ciclo de vida: M.tela() / M.cena() montam palco, fundo, fontes e
     respondem ao painel (schema) e à tela mãe (sair).
   - Sequência de cenas com pré-carga em dois iframes e transições.
   ===================================================================== */
(function () {
  "use strict";
  /* erro de script aparece na tela (útil em navegadores embutidos sem console, ex.: Holyrics) */
  window.addEventListener("error", e => {
    const d = document.createElement("pre");
    d.style.cssText = "position:fixed;left:10px;bottom:10px;z-index:99999;max-width:90vw;white-space:pre-wrap;background:#300;color:#fdd;font:14px monospace;padding:10px;border:2px solid #f55";
    d.textContent = "Erro no motion: " + e.message + "\n" + (e.filename || "").split("/").pop() + ":" + e.lineno;
    (document.body || document.documentElement).appendChild(d);
    document.documentElement.classList.remove("carregando");
  });
  /* navegadores embutidos antigos (ex.: Holyrics): URLSearchParams mínimo */
  if (typeof URLSearchParams === "undefined") {
    window.URLSearchParams = function (q) {
      const m = []; String(q || "").replace(/^\?/, "").split("&").forEach(p => { if (!p) return; const i = p.indexOf("="); const d = x => decodeURIComponent(x.replace(/\+/g, " ")); m.push([d(i < 0 ? p : p.slice(0, i)), i < 0 ? "" : d(p.slice(i + 1))]); });
      this.get = k => { const e = m.find(x => x[0] === k); return e ? e[1] : null; };
      this.has = k => m.some(x => x[0] === k);
      this.forEach = fn => m.forEach(x => fn(x[1], x[0]));
    };
  }
  const H = document.documentElement, Q = new URLSearchParams(location.search);
  const M = window.M = window.M || {};
  M.Q = Q;
  M.render = Q.get("render") === "1";
  M.embed = Q.get("embed") === "1";
  /* canal onde o motion está sendo exibido (a saida.html passa ?canal=projecao|live).
     Vazio = aberto sozinho, na prévia ou no OBS por link direto: mostra tudo. */
  M.canal = Q.get("canal") || "";
  if (M.embed) H.classList.add("embed");
  if (Q.get("fundo") === "0") H.classList.add("transparente");
  if (Q.get("painel") === "1") H.classList.add("previa");
  H.classList.add("carregando");
  if (M.render) H.classList.add("render");

  /* ------------------------------------------------------------------
     RELÓGIO (real ou virtual)
     ------------------------------------------------------------------ */
  const t0 = performance.now();
  const base = Q.get("agora") ? (isNaN(+Q.get("agora")) ? Date.parse(Q.get("agora")) : +Q.get("agora")) : Date.now();
  let vt = 0, offset = null, seq = 0;
  const fila = [];
  /** segundos desde o início da página */
  M.tempo = () => M.render ? vt : (performance.now() - t0) / 1000;
  /** "agora" em ms (Date.now() no modo normal; base + tempo virtual no render) */
  M.agora = () => M.render ? base + vt * 1000 : Date.now();
  /** executa fn depois de s segundos. Retorna função que cancela. */
  M.depois = (s, fn) => {
    if (!M.render) { const id = setTimeout(fn, s * 1000); return () => clearTimeout(id); }
    const it = { t: vt + s, fn, id: ++seq }; fila.push(it); return () => { it.fn = null; };
  };
  /** executa fn a cada s segundos. Retorna função que cancela. */
  M.cada = (s, fn) => {
    if (!M.render) { const id = setInterval(fn, s * 1000); return () => clearInterval(id); }
    let parar = false, cancela = null;
    const loop = () => { if (parar) return; fn(); cancela = M.depois(s, loop); };
    cancela = M.depois(s, loop);
    return () => { parar = true; cancela && cancela(); };
  };
  /* render: congela todas as animações (CSS e WAAPI) e posiciona no instante t */
  const nasc = new WeakMap();
  const prende = () => (document.getAnimations ? document.getAnimations() : []).forEach(a => { if (!nasc.has(a)) { nasc.set(a, vt); a.pause(); } });
  window.__motionSeek = M.seek = function (tGlobal) {
    if (!M.render) return;
    if (offset === null) offset = M.embed ? tGlobal : 0;   // cenas em iframe começam no próprio zero
    const t = Math.max(vt, tGlobal - offset);
    prende();                                          // o que já roda nasce no instante atual
    for (;;) {
      fila.sort((a, b) => a.t - b.t || a.id - b.id);
      const n = fila[0]; if (!n || n.t > t) break;
      fila.shift(); vt = n.t; prende(); n.fn && n.fn(); prende();
    }
    vt = t; prende();
    (document.getAnimations ? document.getAnimations() : []).forEach(a => { a.pause(); a.currentTime = Math.max(0, (vt - nasc.get(a)) * 1000); });
    return vt;
  };

  /* ------------------------------------------------------------------
     DOM / TEXTO
     ------------------------------------------------------------------ */
  M.$ = id => document.getElementById(id);
  M.el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  M.svg = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e; };
  /** "linha 1|linha 2" → linhas com revelação por máscara (classe .revela no pai anima) */
  M.linhas = (e, txt, mascara = true) => {
    e.textContent = "";
    String(txt == null ? "" : txt).split("|").forEach((p, i) => {
      if (!mascara) { if (i) e.append(document.createElement("br")); e.append(p); return; }
      const l = M.el("span", "ln"), s = M.el("span", "", p); l.style.setProperty("--i", i); l.append(s); e.append(l);
    });
    return e;
  };
  /** texto → palavras que surgem uma a uma (ritmo em s) */
  M.palavras = (e, txt, ritmo = .09, atraso = 0) => {
    e.textContent = ""; e.classList.add("pal");
    e.style.setProperty("--ritmo", ritmo + "s"); e.style.setProperty("--atraso", atraso + "s");
    const ws = String(txt == null ? "" : txt).trim().split(/\s+/);
    ws.forEach((w, i) => { const s = M.el("span", "", w); s.style.setProperty("--i", i); e.append(s); if (i < ws.length - 1) e.append(" "); });
    return ws.length;
  };
  /** "x,y,escala" → [x, y, escala] com padrões */
  M.pos = (txt, padrao = [0, 0, 1]) => {
    if (!txt) return padrao.slice();
    const p = String(txt).split(",").map(v => parseFloat(v));
    return padrao.map((d, i) => isNaN(p[i]) ? d : p[i]);
  };
  /** posiciona um .bloco: [x, y, escala, opacidade] */
  M.poe = (e, [x, y, s = 1, o = 1]) => {
    e.style.setProperty("--x", x + "px"); e.style.setProperty("--y", y + "px"); e.style.setProperty("--sc", s); e.style.opacity = o;
  };
  /** el.animate com proteção: sem Web Animations (navegador antigo) não anima, mas não quebra */
  M.anima = (e, kf, op) => {
    if (e && e.animate) return e.animate(kf, op);
    return { onfinish: null, cancel() {} };
  };
  /** caminho de arquivo do projeto (aceita URL absoluta / data:) */
  M.url = p => String(p || "").replace(/"/g, "%22");

  /* ------------------------------------------------------------------
     CAMPOS / CONFIG
     tipos: texto, textarea, numero, bool, cor, opcao, data, hora, lista
   lista com porCanal: true → cada item escolhe "Exibir em" (projeção, live ou ambos)
     ------------------------------------------------------------------ */
  M.camposCore = {
    "Avançado": {
      velocidade: { tipo: "numero", padrao: 1, rotulo: "Velocidade dos efeitos de fundo" },
      leve: { tipo: "bool", padrao: false, rotulo: "Modo leve (PC mais fraco)" }
    }
  };
  const achata = grupos => {
    const o = {};
    for (const g in grupos || {}) for (const k in grupos[g]) o[k] = Object.assign({ grupo: g, chave: k }, grupos[g][k]);
    return o;
  };
  const conv = (v, campo) => {
    const t = campo.tipo;
    if (t === "numero") { const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? campo.padrao : n; }
    if (t === "bool") return !/^(0|false|nao|não|off|)$/i.test(String(v));
    if (t === "lista") { try { return JSON.parse(v); } catch (e) { return campo.padrao; } }
    return String(v);
  };
  const clone = v => (v && typeof v === "object") ? JSON.parse(JSON.stringify(v)) : v;
  /** junta campos (core < tema < página) e aplica a URL */
  /* listas com porCanal: true ganham o subcampo "exibir" (projeção, live ou ambos) e,
     quando o motion sabe o seu canal (M.canal), os itens de outro canal saem da lista. */
  const OPCOES_CANAL = [["ambos", "Projeção e live"], ["projecao", "Só projeção"], ["live", "Só live"]];
  const marcaCanal = grupos => {
    for (const g in grupos || {}) for (const k in grupos[g]) {
      const c = grupos[g][k];
      if (c.tipo === "lista" && c.porCanal && c.itens && !c.itens.exibir)
        c.itens.exibir = { tipo: "opcao", rotulo: "Exibir em", opcoes: OPCOES_CANAL };
    }
  };
  /** o item de lista vale para este canal? (sem marca ou "ambos" = vale para todos) */
  M.noCanal = it => !M.canal || !it || !it.exibir || it.exibir === "ambos" || it.exibir === M.canal;
  M.config = function (camposPagina, padroes) {
    marcaCanal(camposPagina);
    const todos = Object.assign({}, achata(M.camposCore), achata(M.temaAtual && M.temaAtual.campos), achata(camposPagina));
    const C = {};
    for (const k in todos) C[k] = clone(todos[k].padrao);
    for (const k in padroes || {}) if (todos[k]) { C[k] = clone(padroes[k]); todos[k] = Object.assign({}, todos[k], { padrao: padroes[k] }); }
    Q.forEach((v, k) => { if (todos[k]) C[k] = conv(v, todos[k]); });
    for (const k in todos) if (todos[k].porCanal && Array.isArray(C[k])) C[k] = C[k].filter(M.noCanal);
    M.camposAtivos = todos;
    return C;
  };
  /** grupos de campos prontos para o painel */
  const exportaGrupos = grupos => Object.keys(grupos || {}).map(g => ({
    nome: g, campos: Object.keys(grupos[g]).map(k => Object.assign({ chave: k }, grupos[g][k]))
  }));

  /* ------------------------------------------------------------------
     TEMA
     ------------------------------------------------------------------ */
  M.transicoes = {
    corte(o, dur, meio) {
      const c = o.querySelector(".m-corte") || o.appendChild(M.el("div", "m-corte"));
      M.anima(c, [{ opacity: 0 }, { opacity: 1, offset: .45 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: dur * 1000 });
      M.depois(dur / 2, meio);
    },
    suave(o, dur, meio) { M.depois(0, meio); }
  };
  /** registra o tema: { id, campos, aplicar(C), fundo(C, bg), marca(C), transicoes } */
  M.tema = function (t) {
    M.temaAtual = t;
    Object.assign(M.transicoes, t.transicoes || {});
  };
  /** executa uma transição: M.transicao("faixa", 1.2, () => troca()) */
  M.transicao = function (tipo, dur, meio) {
    const st = M.$("stage");
    let o = M.$("m-trans"); if (!o) { o = M.el("div"); o.id = "m-trans"; st.append(o); }
    (M.transicoes[tipo] || M.transicoes.corte)(o, dur || 1.2, meio || (() => {}));
  };

  /* ------------------------------------------------------------------
     PALCO
     ------------------------------------------------------------------ */
  function encaixa() {
    const st = M.$("stage");
    const f = () => st.style.setProperty("--s", Math.min(innerWidth / 1920, innerHeight / 1080));
    f(); addEventListener("resize", f);
  }
  function prepara(def, opcoes) {
    const C = M.config(def.campos, def.padroes);
    M.C = C; M.def = def;
    const st = M.$("stage");
    st.style.setProperty("--vel", C.velocidade || 1);
    encaixa();
    const tm = M.temaAtual;
    if (tm && tm.aplicar) tm.aplicar(C, st);
    const sozinho = !M.embed && !H.classList.contains("transparente");
    if (sozinho && tm && tm.fundo && opcoes.fundo !== false) {
      let bg = st.querySelector(".bg"); if (!bg) { bg = M.el("div", "bg"); st.prepend(bg); }
      M.fundo = tm.fundo(C, bg) || {};
    }
    if (sozinho && opcoes.marca && tm && tm.marcaMini) st.append(tm.marcaMini(C));
    // painel pedindo o schema (enviado depois do montar, para incluir os controles remotos)
    if (Q.get("schema") === "1" && parent !== window) {
      M._schema = () => parent.postMessage({
        motion: "schema", id: def.id, nome: def.nome || def.id, tipo: opcoes.tipo,
        grupos: exportaGrupos(def.campos),
        tema: exportaGrupos(tm && tm.campos).concat(exportaGrupos(M.camposCore)).map(g => Object.assign(g, { campos: g.campos.map(c => (def.padroes && c.chave in def.padroes) ? Object.assign({}, c, { padrao: def.padroes[c.chave] }) : c) })),
        controles: M.estado()      // { proxima, pausa }: o painel habilita os botões mesmo sem saída aberta
      }, "*");
    }
    return C;
  }
  /* ?espera=1 (controle central com OBS/Holyrics): o motion carrega e mostra o primeiro
     quadro parado (fundo visível durante a transição do programa) e só começa a animar
     quando recebe { motion: "iniciar" } — ou seja, quando já está de fato na tela. */
  M.esperando = Q.get("espera") === "1" && !M.render;
  function pronto(fn) {
    const comeca = () => { H.classList.remove("esperando"); M.esperando = false; fn && fn(); };
    const go = () => {
      H.classList.remove("carregando");
      if (!M.esperando) return comeca();
      H.classList.add("esperando");
      M._resolvePronto();      // a saída já pode exibir o primeiro quadro
      addEventListener("message", function ouve(e) {
        if (e.data && e.data.motion === "iniciar") { removeEventListener("message", ouve); comeca(); }
      });
      // cena dentro de uma tela: avisa que está pronta (a tela reenvia "iniciar" se já tiver liberado)
      if (M.embed && parent !== window) parent.postMessage({ motion: "esperando" }, "*");
    };
    const fontes = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fontes, new Promise(r => setTimeout(r, 1500))]).then(go);
  }
  M.pronto = new Promise(r => { M._resolvePronto = r; });

  /** Tela principal (orquestra cenas): M.tela({ id, nome, campos, montar(C) }) */
  M.tela = function (def) {
    const C = prepara(def, { tipo: "tela", marca: false, fundo: def.fundo });
    let api = null;
    try { api = def.montar ? def.montar(C) : null; } finally { M._schema && M._schema(); }
    pronto(() => { api && api.iniciar && api.iniciar(); M._resolvePronto(); });
    atalhosBase();
    return C;
  };
  /** Cena (roda sozinha ou dentro de uma tela): M.cena({ id, nome, campos, montar(C, el), sair() }) */
  M.cena = function (def) {
    const C = prepara(def, { tipo: "cena", marca: true });
    const st = M.$("stage");
    let api = null;
    try { api = def.montar ? def.montar(C, st) : null; } finally { M._schema && M._schema(); }
    addEventListener("message", e => {
      if (e.data && e.data.motion === "sair") { st.classList.add("saindo"); def.sair && def.sair(C); }
    });
    pronto(() => { api && api.iniciar && api.iniciar(); M._resolvePronto(); });
    atalhosBase();
    return C;
  };

  /* ------------------------------------------------------------------
     SEQUÊNCIA DE CENAS (tela mãe)
     itens: [{ cena: "local" | "arquivo.html", segundos }]
     aoMudar(ehLocal, item): a tela muda o próprio layout
     cortina(info): opcional; usado quando a transição do tema é "cortina" (ver tema)
     ------------------------------------------------------------------ */
  M.sequencia = function (o) {
    const st = M.$("stage");
    const fr = [0, 1].map(() => { const f = M.el("iframe", "m-cena"); f.title = "cena"; f.setAttribute("allowtransparency", "true"); st.append(f); return f; });
    fr.forEach(f => Object.assign(f.style, { position: "absolute", left: 0, top: 0, width: "1920px", height: "1080px", border: 0, background: "transparent", opacity: 0, zIndex: o.z || 10, transition: "opacity .4s" }));
    let ativo = -1, idx = -1, cancel = null, pausado = false, parado = false, r = 0, atual = o.local || "local";
    /* cena carregada em espera que já foi liberada pela cortina: manda "iniciar" de novo */
    addEventListener("message", e => {
      if (!e.data || e.data.motion !== "esperando") return;
      fr.forEach(f => { if (f.contentWindow === e.source && f._liberado) try { f.contentWindow.postMessage({ motion: "iniciar" }, "*"); } catch (er) {} });
    });
    const ehLocal = c => c === (o.local || "local");
    const params = c => {
      const n = c.replace(/\.html$/, "").replace(/^cena-/, "") + ".", gl = Object.keys(achata(M.temaAtual && M.temaAtual.campos)).concat(Object.keys(achata(M.camposCore)));
      let s = "?embed=1&r=" + (++r) + (M.render ? "&render=1" : "");
      Q.forEach((v, k) => {
        if (k.startsWith(n)) s += "&" + encodeURIComponent(k.slice(n.length)) + "=" + encodeURIComponent(v);
        else if (gl.includes(k)) s += "&" + encodeURIComponent(k) + "=" + encodeURIComponent(v);
      });
      return s;
    };
    function mostra(c, primeiro) {
      if (c === atual && !primeiro) return;
      const anterior = atual; atual = c;
      const livre = fr[ativo === 0 ? 1 : 0];
      const emCortina = !primeiro && o.cortina && M.transicoes[o.transicao] && M.transicoes[o.transicao].cortina;
      if (!ehLocal(c) && livre._pre !== c) { livre._liberado = false; livre.src = c + params(c) + (emCortina ? "&espera=1" : ""); }
      livre._pre = null;   // pré-carrega no iframe livre
      const troca = () => {
        if (parado) return;
        fr.forEach(f => { if (f !== livre) { f.style.opacity = 0; const ff = f; M.depois(.5, () => { if (ff.style.opacity === "0") ff.removeAttribute("src"); }); } });
        if (!ehLocal(c)) { livre.style.opacity = 1; ativo = fr.indexOf(livre); } else ativo = -1;
        o.aoTrocar && o.aoTrocar(ehLocal(c), c);
      };
      /* transição "cortina" (a faixa é o corte): o antigo fica na tela até a faixa passar e o novo
         aparece atrás dela. A tela recebe as camadas e chama fim() quando a faixa termina. */
      const tr = M.transicoes[o.transicao];
      if (!primeiro && o.cortina && tr && tr.cortina) {
        const velho = !ehLocal(anterior) && ativo >= 0 ? fr[ativo] : null, novo = !ehLocal(c) ? livre : null;
        if (novo) { novo.style.transition = "none"; novo.style.opacity = 1; }
        o.cortina({
          de: anterior, para: c, deLocal: ehLocal(anterior), paraLocal: ehLocal(c), velho, novo,
          iniciar() { if (!novo) return; novo._liberado = true; try { novo.contentWindow.postMessage({ motion: "iniciar" }, "*"); } catch (e) {} },
          fim() {
            if (parado) return;
            fr.forEach(f => { if (f !== novo) { f.style.transition = "none"; f.style.opacity = 0; const ff = f; M.depois(.5, () => { if (ff.style.opacity === "0" && !ff._pre) ff.removeAttribute("src"); }); } });
            M.depois(.05, () => fr.forEach(f => { f.style.transition = "opacity .4s"; }));
            ativo = novo ? fr.indexOf(novo) : -1;
            o.aoTrocar && o.aoTrocar(ehLocal(c), c, true);
          }
        });
        return;
      }
      if (!ehLocal(anterior) && ativo >= 0) try { fr[ativo].contentWindow.postMessage({ motion: "sair" }, "*"); } catch (e) {}
      o.aoMudar && o.aoMudar(ehLocal(c), c);
      if (primeiro) troca();
      else M.depois(ehLocal(anterior) ? 0 : .35, () => M.transicao(o.transicao, o.duracao, troca));
    }
    function proxima() {
      if (parado || pausado || !o.itens.length) return;
      idx = (idx + 1) % o.itens.length;
      const it = o.itens[idx];
      mostra(it.cena, idx === 0 && r === 0 && ativo === -1 && ehLocal(it.cena));
      const seg = Math.max(2, +it.segundos || 10);
      cancel = M.depois(seg, proxima);
      /* cortina: a próxima cena carrega antes (parada no 1º quadro) para entrar pronta atrás da faixa */
      const prox = o.itens[(idx + 1) % o.itens.length], tr = M.transicoes[o.transicao];
      if (o.cortina && tr && tr.cortina && seg >= 5 && prox && !ehLocal(prox.cena) && prox.cena !== it.cena)
        M.depois(seg - 2.5, () => {
          if (parado || pausado) return;
          const livre = fr[ativo === 0 ? 1 : 0];
          if (livre._pre === prox.cena) return;
          livre._pre = prox.cena; livre._liberado = false; livre.src = prox.cena + params(prox.cena) + "&espera=1";
        });
    }
    const api = {
      iniciar() { proxima(); },
      proxima() { cancel && cancel(); pausado = false; proxima(); },
      pausa() { pausado = !pausado; cancel && cancel(); if (!pausado) proxima(); return pausado; },
      parar() { parado = true; cancel && cancel(); fr.forEach(f => { f.style.opacity = 0; M.depois(.5, () => f.removeAttribute("src")); }); atual = o.local || "local"; },
      get local() { return ehLocal(atual); },
      get quadro() { return ativo >= 0 ? fr[ativo] : null; },
      get pausado() { return pausado; }
    };
    /* controle remoto (saida.html): ações explícitas, para o painel mostrar o estado certo */
    M.comandos.proxima = () => api.proxima();
    M.comandos.pausar = () => { if (!pausado) api.pausa(); };
    M.comandos.continuar = () => { if (pausado) api.pausa(); };
    M.estadoRemoto = () => ({ pausado: pausado && !parado, podePausar: !parado });
    return api;
  };

  /* ------------------------------------------------------------------
     ATALHOS
     ------------------------------------------------------------------ */
  M.teclas = {};
  /* comandos remotos (saida.html / controle central): { motion: "comando", acao }.
     Ações: proxima, pausar, continuar. M.sequencia registra as três; uma tela pode
     registrar as suas em M.comandos[acao] (e informar o estado em M.estadoRemoto).
     Sem registro, "proxima" usa o atalho → e pausar/continuar alternam com Espaço. */
  M.comandos = {};
  const teclaDoComando = { proxima: "ArrowRight", pausar: " ", continuar: " " };
  /** o que este motion aceita agora e se está pausado (lido pela saida.html) */
  M.estado = function () {
    const ex = M.estadoRemoto ? M.estadoRemoto() : {};
    const pode = a => !!(M.comandos[a] || M.teclas[teclaDoComando[a]]);
    return {
      proxima: pode("proxima"),
      pausa: (pode("pausar") || pode("continuar")) && ex.podePausar !== false,
      pausado: !!ex.pausado,
      esperando: !!M.esperando   // carregado, aguardando "iniciar"
    };
  };
  function atalhosBase() {
    if (atalhosBase.ok) return; atalhosBase.ok = true;
    addEventListener("keydown", e => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (M.teclas[k]) { e.preventDefault(); M.teclas[k](e); return; }
      if (k === "f") document.fullscreenElement ? document.exitFullscreen() : H.requestFullscreen();
    });
    addEventListener("message", e => {
      const d = e.data;
      if (!d || d.motion !== "comando" || !d.acao) return;
      if (M.comandos[d.acao]) M.comandos[d.acao](d);
      else if (M.teclas[teclaDoComando[d.acao]]) M.teclas[teclaDoComando[d.acao]]();
    });
  }
})();
