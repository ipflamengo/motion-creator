/* =====================================================================
   MOTION KIT — servidor local com controle central (Node, sem dependências)

   - Serve a pasta do kit em http://localhost:8080/ (para o Holyrics, que
     não abre file:///, e para o OBS).
   - Guarda o que está no ar em cada canal (projeção, live) e avisa as
     saídas na hora. Cada saída carrega UMA URL fixa:
        http://localhost:8080/saida.html?canal=projecao   (item URL do Holyrics)
        http://localhost:8080/saida.html?canal=live       (fonte de navegador do OBS)
     e o painel manda os comandos.

   - Com config/local.json, comanda o OBS de cada canal pelo websocket:
     o motion carrega parado na saída, o OBS troca para a cena do motion
     (ou liga a fonte por cima da cena atual, em sobreposições) e só então
     o motion começa. Ao tirar, o OBS volta para a cena anterior.
     Modelo em config/exemplo.json; guia em docs/integracao-obs-holyrics.md.

   Uso:  node tools/servidor.mjs [--porta 8080] [--sem-abrir] [--config arq.json] [--dados pasta]
         (ou dois cliques em iniciar-servidor.bat)

   API (tudo em JSON, só em localhost):
     GET  /api/estado               estado atual
     GET  /api/estado?desde=N       espera (até ~25 s) uma versão maior que N
                                    (long-polling: funciona em navegador antigo)
     POST /api/comando              { canal, acao, url?, nome?, sobreposicao?, valor? }
     GET  /api/comando?canal=..&acao=..&url=..&nome=..   o mesmo, para atalhos
                                    externos (Holyrics, Stream Deck)
     POST /api/relato               a saída informa o estado do motion no ar
     POST /api/itens                itens prontos: { acao: "salvar", item } · { acao: "remover", id }
                                    · { acao: "ordenar", ids: [...] }  (a lista vem em estado.itens)
     exibir também aceita item=<id> no lugar de url/nome (módulo do Holyrics, doca do OBS)
     POST /api/projetor             projetor (projetor/main.cjs, janelas por cima do Holyrics):
                                    { acao: "telas", telas } (o aplicativo informa os monitores, a cada 5 s)
                                    { acao: "mapear", tela, canal } (painel: qual canal cada monitor mostra)
                                    { acao: "identificar", tela } · { acao: "ocultar", valor }
   Ações: exibir (url, nome) · tirar · proxima · pausar · continuar · seguir (valor 1/0, canal live)
   Canal: projecao, live ou ambos. Com a live "seguindo", o que vai para a projeção
   também vai para a live; os comandos manuais da live continuam valendo só para ela.
   ===================================================================== */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";
import { Obs } from "./obs.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (nome, padrao) => { const i = process.argv.indexOf(nome); return i > 0 ? process.argv[i + 1] : padrao; };
const DADOS = path.resolve(RAIZ, arg("--dados", "dados"));
const ARQ_ESTADO = path.join(DADOS, "estado.json");
const ARQ_CONFIG = path.resolve(RAIZ, arg("--config", "config/local.json"));
/* pastas que nunca são servidas (senhas, estado) */
const PRIVADAS = ["config", "dados", "node_modules", ".git", ".claude"];
const PORTA = parseInt(arg("--porta", process.env.PORTA || "8080"), 10);
const ABRIR = !process.argv.includes("--sem-abrir");

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".mp3": "audio/mpeg",
  ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8"
};

/* ------------------------------------------------------------------
   ESTADO
   canais.<id>.atual    o que está no ar ({ id, url, nome, desde }) ou null
   canais.<id>.comando  último comando pontual ({ id, acao }) — a saída
                        executa cada id uma vez (próxima, pausar, continuar)
   canais.<id>.motion   o que o motion no ar aceita, informado pela saída:
                        { id, proxima, pausa, pausado } (null até a saída relatar)
   canais.<id>.saida    true se há uma saída aberta para o canal agora
   canais.live.seguir   true = a live acompanha a projeção
   canais.<id>.exibindo id do motion que o programa (OBS) já colocou na tela;
                        a saída só manda "iniciar" ao motion quando chega aqui
   canais.<id>.integracao  { tipo: "obs", conectado, erro, cena } ou null
   ------------------------------------------------------------------ */
const CANAIS = { projecao: "Projeção", live: "Live" };
let seq = 0;
const estado = { versao: 1, canais: {}, itens: [],
  /* projetor: monitores informados pelo aplicativo e o canal que cada um mostra (mapa: chave → canal ou "") */
  projetor: { conectado: false, telas: [], mapa: {}, identificar: null, oculto: false } };
let projetorVisto = 0;
function projetor(c) {
  const P = estado.projetor;
  if (c.acao === "telas") {
    projetorVisto = Date.now();
    const telas = (Array.isArray(c.telas) ? c.telas : []).map(t => ({
      chave: String(t.chave), nome: String(t.nome || "Tela"), largura: +t.largura || 0, altura: +t.altura || 0,
      x: +t.x || 0, y: +t.y || 0, primaria: !!t.primaria }));
    const mudouTelas = JSON.stringify(telas) !== JSON.stringify(P.telas);
    if (!mudouTelas && P.conectado) return null;     // batimento sem novidade: não acorda ninguém
    P.telas = telas; P.conectado = true;
  } else if (c.acao === "mapear") {
    const canal = String(c.canal || "");
    if (canal && !estado.canais[canal]) return "canal desconhecido: " + canal;
    if (canal) P.mapa[c.tela] = canal; else delete P.mapa[c.tela];
  } else if (c.acao === "identificar") {
    P.identificar = { id: ++seq, tela: String(c.tela || "") };
  } else if (c.acao === "ocultar") {
    P.oculto = !/^(0|false|nao|não|off)$/i.test(String(c.valor ?? "1"));
  } else return "ação desconhecida: " + c.acao;
  mudou();
  return null;
}
setInterval(() => {   // o aplicativo do projetor fechou
  if (estado.projetor.conectado && Date.now() - projetorVisto > 12000) { estado.projetor.conectado = false; mudou(); }
}, 3000);
/* itens prontos: { id, nome, url, sobreposicao, projeto, tela, telaNome, atualizado }
   salvos em dados/itens.json; o painel, a doca do OBS e o módulo do Holyrics usam a mesma lista */
const ARQ_ITENS = path.join(DADOS, "itens.json");
try { estado.itens = JSON.parse(fs.readFileSync(ARQ_ITENS, "utf8")).itens || []; } catch { /* sem itens ainda */ }
function gravaItens() {
  try { fs.mkdirSync(DADOS, { recursive: true }); fs.writeFileSync(ARQ_ITENS, JSON.stringify({ itens: estado.itens }, null, 2)); }
  catch (e) { console.error("  Não consegui salvar dados/itens.json:", e.message); }
}
const slug = t => String(t || "item").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "item";
function itens(c) {
  if (c.acao === "salvar") {
    const it = c.item || {};
    const url = limpaUrl(it.url);
    if (!url) return "item sem url válida";
    const nome = String(it.nome || "").trim();
    if (!nome) return "dê um nome ao item";
    let atual = it.id && estado.itens.find(x => x.id === it.id);
    if (!atual) {
      let id = slug(nome), n = 2;
      while (estado.itens.some(x => x.id === id)) id = slug(nome) + "-" + n++;
      atual = { id }; estado.itens.push(atual);
    }
    Object.assign(atual, { nome, url, sobreposicao: !!it.sobreposicao, projeto: String(it.projeto || ""), tela: String(it.tela || ""), telaNome: String(it.telaNome || ""), atualizado: Date.now() });
  } else if (c.acao === "remover") {
    estado.itens = estado.itens.filter(x => x.id !== c.id);
  } else if (c.acao === "ordenar") {
    const ids = Array.isArray(c.ids) ? c.ids : [];
    estado.itens.sort((a, b) => (ids.indexOf(a.id) + 1 || 1e9) - (ids.indexOf(b.id) + 1 || 1e9));
  } else return "ação desconhecida: " + c.acao;
  gravaItens(); mudou();
  return null;
}
for (const id in CANAIS) estado.canais[id] = { id, nome: CANAIS[id], atual: null, comando: null, motion: null, saida: false, seguir: false, exibindo: null, integracao: null };

try {   // volta ao que estava no ar se o servidor reiniciar no meio do culto
  const salvo = JSON.parse(fs.readFileSync(ARQ_ESTADO, "utf8"));
  for (const id in estado.canais) if (salvo.canais && salvo.canais[id]) {
    estado.canais[id].atual = salvo.canais[id].atual || null;
    estado.canais[id].exibindo = estado.canais[id].atual ? estado.canais[id].atual.id : null;
    estado.canais[id].seguir = !!salvo.canais[id].seguir;
  }
  seq = salvo.seq || 0;
  if (salvo.projetor && salvo.projetor.mapa) estado.projetor.mapa = salvo.projetor.mapa;
} catch { /* primeira vez: sem estado salvo */ }

function grava() {
  try {
    fs.mkdirSync(DADOS, { recursive: true });
    const o = { seq, canais: {}, projetor: { mapa: estado.projetor.mapa } };
    for (const id in estado.canais) o.canais[id] = { atual: estado.canais[id].atual, seguir: estado.canais[id].seguir };
    fs.writeFileSync(ARQ_ESTADO, JSON.stringify(o, null, 2));
  } catch (e) { console.error("  Não consegui salvar dados/estado.json:", e.message); }
}

const esperando = new Set();   // respostas de long-polling aguardando mudança
function mudou() {
  estado.versao++;
  grava();
  for (const w of esperando) w();
}

/** aplica uma ação num canal; devolve mensagem de erro ou null */
function aplica(canal, c) {
  const k = estado.canais[canal];
  if (!k) return "canal desconhecido: " + canal;
  switch (c.acao) {
    case "exibir": {
      if (c.item) {   // item pronto: url, nome e sobreposição vêm dele
        const it = estado.itens.find(x => x.id === c.item);
        if (!it) return "item não encontrado: " + c.item;
        c = Object.assign({}, c, { url: it.url, nome: it.nome, sobreposicao: it.sobreposicao ? 1 : 0 });
      }
      const url = limpaUrl(c.url);
      if (!url) return "exibir precisa de uma url de arquivo do kit (ex.: projetos/x/tela.html?...)";
      k.atual = { id: ++seq, url, nome: String(c.nome || url.split("?")[0].split("/").pop()), desde: Date.now(), sobreposicao: /^(1|true|sim)$/i.test(String(c.sobreposicao || "")), item: c.item || null };
      k.motion = null;
      integra.exibir(canal);
      return null;
    }
    case "tirar":
      if (k.atual) integra.tirar(canal);
      k.atual = null; k.motion = null; k.exibindo = null;
      return null;
    case "proxima": case "pausar": case "continuar":
      if (!k.atual) return null;   // nada no ar: ignora
      k.comando = { id: ++seq, acao: c.acao };
      // mostra o novo estado já (a saída confirma em seguida)
      if (k.motion) { if (c.acao === "pausar") k.motion.pausado = true; else k.motion.pausado = false; }
      return null;
    case "seguir":
      if (canal === "projecao") return "a projeção não segue outro canal";
      k.seguir = !/^(0|false|nao|não|off)$/i.test(String(c.valor ?? "1"));
      return null;
    default: return "ação desconhecida: " + c.acao;
  }
}
/** só caminhos relativos dentro do kit (nada de http://outro-site) */
function limpaUrl(u) {
  u = String(u || "").trim().replace(/^\/+/, "");
  try { const x = new URL(u); if (x.host && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(x.host)) return ""; u = x.pathname.replace(/^\/+/, "") + x.search; } catch { /* já é relativo */ }
  if (!u || u.includes("..") || /^[a-z]+:/i.test(u)) return "";
  return u;
}
function comando(c) {
  const canal = String(c.canal || "");
  const alvos = canal === "ambos" ? Object.keys(estado.canais) : [canal];
  // live "seguindo": recebe o que vai para a projeção. Exibir sempre; tirar/próxima/pausa só se
  // a live estiver mostrando o mesmo motion (um terço inferior manual na live não é afetado).
  if (canal === "projecao" && c.acao !== "seguir") {
    const p = estado.canais.projecao.atual;
    for (const id in estado.canais) {
      const k = estado.canais[id];
      if (id === "projecao" || !k.seguir) continue;
      if (c.acao === "exibir" || (p && k.atual && k.atual.url === p.url)) alvos.push(id);
    }
  }
  for (const a of alvos) { const erro = aplica(a, c); if (erro) return erro; }
  mudou();
  return null;
}

/* ------------------------------------------------------------------
   INTEGRAÇÕES (OBS por canal)
   config/local.json: { "obs": { "live": { url, senha, cena, fonte }, "projecao": {...} } }
     cena   cena do OBS que mostra o motion em tela cheia (com a fonte saida.html?canal=X)
     cenas  (opcional) cena própria por tela: { "antes-do-culto.html": "Contagem", ... }
            cada uma com a mesma fonte da saída (Adicionar › Fonte existente)
     fonte  nome da fonte de navegador da saída, para sobreposições (terço inferior):
            ela é ligada por cima da cena que estiver no programa
   ------------------------------------------------------------------ */
function leConfig() {
  try { return JSON.parse(fs.readFileSync(ARQ_CONFIG, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") console.error("  config inválida (" + ARQ_CONFIG + "):", e.message); return {}; }
}
const CONFIG = leConfig();
const ctl = {};   // por canal: { obs, cfg, modo: "cena"|"fonte"|null, cenaAnterior, cenaFonte, pendente, trocando }

const integra = {
  /** um motion novo entrou no estado: espera a saída ficar pronta (ou 4 s) e coloca na tela */
  exibir(canal) {
    const k = estado.canais[canal], c = ctl[canal];
    if (!c || !c.obs.conectado) { k.exibindo = k.atual.id; return; }
    k.exibindo = null;
    const id = k.atual.id;
    clearTimeout(c.pendente && c.pendente.t);
    c.pendente = { id, t: setTimeout(() => integra.efetiva(canal, id), 4000) };
  },
  pronto(canal, id) {
    const c = ctl[canal];
    if (c && c.pendente && c.pendente.id === id) integra.efetiva(canal, id);
  },
  async efetiva(canal, id) {
    const k = estado.canais[canal], c = ctl[canal];
    if (!c || !c.pendente || c.pendente.id !== id) return;
    clearTimeout(c.pendente.t); c.pendente = null;
    if (!k.atual || k.atual.id !== id) return;
    const { obs, cfg } = c;
    c.trocando = true;
    try {
      if (k.atual.sobreposicao && cfg.fonte) {
        // sobreposição: volta da cena do motion (se estava nela) e liga a fonte por cima da cena atual
        if (c.modo === "cena" && c.cenaAnterior && obs.cena === c.cenaAtiva) await obs.trocaCena(c.cenaAnterior);
        const alvo = obs.cena;
        if (c.modo === "fonte" && c.cenaFonte && c.cenaFonte !== alvo) await obs.fonte(c.cenaFonte, cfg.fonte, false).catch(() => {});
        await obs.fonte(alvo, cfg.fonte, true);
        c.modo = "fonte"; c.cenaFonte = alvo;
      } else if (cenaDe(cfg, k.atual)) {
        const cena = cenaDe(cfg, k.atual);
        if (c.modo === "fonte" && c.cenaFonte) { await obs.fonte(c.cenaFonte, cfg.fonte, false).catch(() => {}); c.cenaFonte = null; }
        // só lembra a cena "de origem" se ela não for uma cena de motion (troca motion → motion mantém a origem)
        if (obs.cena !== cena && !(c.modo === "cena" && obs.cena === c.cenaAtiva)) c.cenaAnterior = obs.cena;
        await obs.trocaCena(cena);
        c.modo = "cena"; c.cenaAtiva = cena;
      }
      erroIntegracao(canal, "");
    } catch (e) {
      erroIntegracao(canal, e.message);
    } finally { c.trocando = false; }
    if (k.atual && k.atual.id === id) { k.exibindo = id; mudou(); }   // começa mesmo se o OBS falhar
  },
  /** saiu do ar: dá tempo da animação de saída e devolve o OBS ao que estava */
  tirar(canal) {
    const c = ctl[canal];
    if (!c) return;
    clearTimeout(c.pendente && c.pendente.t); c.pendente = null;
    const modo = c.modo, cenaFonte = c.cenaFonte, anterior = c.cenaAnterior, cenaAtiva = c.cenaAtiva;
    c.modo = null; c.cenaFonte = null;
    if (!c.obs.conectado || !modo) return;
    setTimeout(async () => {
      if (estado.canais[canal].atual) return;    // entrou outro motion nesse meio-tempo
      c.trocando = true;
      try {
        if (modo === "fonte" && cenaFonte) await c.obs.fonte(cenaFonte, c.cfg.fonte, false);
        else if (modo === "cena" && anterior && c.obs.cena === cenaAtiva) await c.obs.trocaCena(anterior);
        erroIntegracao(canal, "");
      } catch (e) { erroIntegracao(canal, e.message); }
      finally { c.trocando = false; }
    }, 650);
  }
};
/** cena do OBS para um motion de tela cheia: "cenas" por arquivo de tela (opcional) ou a "cena" padrão */
function cenaDe(cfg, atual) {
  const arq = String(atual.url || "").split("?")[0].split("/").pop();
  return (cfg.cenas && cfg.cenas[arq]) || cfg.cena;
}
function erroIntegracao(canal, msg) {
  const i = estado.canais[canal].integracao;
  if (msg) console.error(`  ${hora()}  OBS (${canal}): ${msg}`);
  if (i && i.erro !== msg) { i.erro = msg; mudou(); }
}
function resumoIntegracao(canal) {
  const c = ctl[canal], k = estado.canais[canal];
  const novo = { tipo: "obs", conectado: c.obs.conectado, erro: c.obs.conectado ? (k.integracao && k.integracao.erro) || "" : c.obs.erro, cena: c.obs.cena };
  if (JSON.stringify(novo) !== JSON.stringify(k.integracao)) { k.integracao = novo; mudou(); }
}
for (const canal in (CONFIG.obs || {})) {
  if (!estado.canais[canal]) { console.error("  config: canal desconhecido em obs: " + canal); continue; }
  const cfg = CONFIG.obs[canal];
  const obs = new Obs(Object.assign({ nome: "OBS " + canal }, cfg), () => resumoIntegracao(canal));
  ctl[canal] = { obs, cfg, modo: null, cenaAnterior: null, cenaFonte: null, pendente: null, trocando: false };
  // o operador saiu da cena do motion por conta própria: o motion sai do ar no painel também
  obs.on("cena", nome => {
    const c = ctl[canal], k = estado.canais[canal];
    if (c.trocando || c.modo !== "cena" || nome === c.cenaAtiva || !k.atual) return;
    console.log(`  ${hora()}  ${canal} · operador trocou o OBS para "${nome}": motion saiu do ar`);
    c.modo = null; k.atual = null; k.motion = null; k.exibindo = null; mudou();
  });
  resumoIntegracao(canal);
  obs.conecta();
}

/* ------------------------------------------------------------------
   HTTP
   ------------------------------------------------------------------ */
function json(res, status, o) {
  const b = Buffer.from(JSON.stringify(o));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "Content-Length": b.length });
  res.end(b);
}
function corpo(req) {
  return new Promise(ok => {
    let s = ""; req.on("data", d => { s += d; if (s.length > 1e6) req.destroy(); });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { ok(null); } });
  });
}

/* saídas conectadas: cada saída faz long-polling com &saida=<canal> */
const pendentes = {}, visto = {};
for (const id in estado.canais) { pendentes[id] = 0; visto[id] = 0; }
function confereSaidas() {
  let mudouAlgo = false;
  for (const id in estado.canais) {
    const on = pendentes[id] > 0 || Date.now() - visto[id] < 4000;
    if (on !== estado.canais[id].saida) { estado.canais[id].saida = on; mudouAlgo = true; if (!on) estado.canais[id].motion = null; }
  }
  if (mudouAlgo) mudou();
}
setInterval(confereSaidas, 1500);

async function api(req, res, u) {
  if (u.pathname === "/api/relato" && req.method === "POST") {
    const r = await corpo(req), k = r && estado.canais[r.canal];
    if (!k) return json(res, 400, { erro: "relato inválido" });
    // só vale para o motion que está no ar (relato atrasado de um anterior é ignorado)
    if (k.atual && r.id === k.atual.id) {
      const m = { id: r.id, proxima: !!r.proxima, pausa: !!r.pausa, pausado: !!r.pausado };
      if (JSON.stringify(m) !== JSON.stringify(k.motion)) { k.motion = m; mudou(); }
      integra.pronto(r.canal, r.id);     // motion carregado: o OBS já pode colocá-lo na tela
    }
    return json(res, 200, { ok: true });
  }
  if (u.pathname === "/api/estado") {
    const desde = parseInt(u.searchParams.get("desde") || "0", 10);
    const sd = u.searchParams.get("saida");
    if (sd && sd in pendentes) {
      visto[sd] = Date.now(); pendentes[sd]++;
      res.on("close", () => { pendentes[sd]--; visto[sd] = Date.now(); });
      if (!estado.canais[sd].saida) confereSaidas();
    }
    if (!desde || desde < estado.versao) return json(res, 200, estado);
    let fim = null;
    const responde = () => { if (!fim) return; clearTimeout(fim); fim = null; esperando.delete(responde); json(res, 200, estado); };
    fim = setTimeout(responde, 25000);
    esperando.add(responde);
    req.on("close", () => { if (fim) { clearTimeout(fim); fim = null; esperando.delete(responde); } });
    return;
  }
  if (u.pathname === "/api/projetor" && req.method === "POST") {
    const c = await corpo(req);
    if (!c) return json(res, 400, { erro: "JSON inválido" });
    const erro = projetor(c);
    if (erro) return json(res, 400, { erro });
    if (c.acao !== "telas") console.log(`  ${hora()}  projetor · ${c.acao}${c.tela ? " · " + c.tela : ""}${c.canal !== undefined ? " → " + (c.canal || "desligada") : ""}`);
    return json(res, 200, estado);
  }
  if (u.pathname === "/api/itens" && req.method === "POST") {
    const c = await corpo(req);
    if (!c) return json(res, 400, { erro: "JSON inválido" });
    const erro = itens(c);
    if (erro) return json(res, 400, { erro });
    console.log(`  ${hora()}  itens · ${c.acao}${c.item ? " · " + c.item.nome : c.id ? " · " + c.id : ""}`);
    return json(res, 200, estado);
  }
  if (u.pathname === "/api/comando") {
    const c = req.method === "POST" ? await corpo(req) : Object.fromEntries(u.searchParams);
    if (!c) return json(res, 400, { erro: "JSON inválido" });
    const erro = comando(c);
    if (erro) return json(res, 400, { erro });
    console.log(`  ${hora()}  ${c.canal} · ${c.acao}${c.nome || c.url ? " · " + (c.nome || c.url) : ""}`);
    return json(res, 200, estado);
  }
  json(res, 404, { erro: "rota desconhecida" });
}

function arquivo(req, res, u) {
  let rel = decodeURIComponent(u.pathname).replace(/^\/+/, "");
  if (rel === "") rel = "painel.html";
  const arq = path.resolve(RAIZ, rel);
  const primeira = path.relative(RAIZ, arq).split(path.sep)[0].toLowerCase();
  if (PRIVADAS.includes(primeira) || !arq.toLowerCase().startsWith(RAIZ.toLowerCase() + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("404 - não encontrado: " + rel);
  }
  const tipo = TIPOS[path.extname(arq).toLowerCase()] || "application/octet-stream";
  const tam = fs.statSync(arq).size;
  // vídeos: suporte a Range (o navegador pede pedaços para poder avançar)
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  const cab = { "Content-Type": tipo, "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "*", "Accept-Ranges": "bytes" };
  if (range) {
    const ini = range[1] ? +range[1] : 0, fim = range[2] ? Math.min(+range[2], tam - 1) : tam - 1;
    res.writeHead(206, Object.assign(cab, { "Content-Range": `bytes ${ini}-${fim}/${tam}`, "Content-Length": fim - ini + 1 }));
    return fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
  }
  res.writeHead(200, Object.assign(cab, { "Content-Length": tam }));
  fs.createReadStream(arq).pipe(res);
}

const hora = () => new Date().toLocaleTimeString("pt-BR");
function trata(req, res) {
  const u = new URL(req.url, "http://localhost");
  if (req.method === "OPTIONS") { res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET, POST" }); return res.end(); }
  if (u.pathname.startsWith("/api/")) return api(req, res, u).catch(e => json(res, 500, { erro: e.message }));
  try { arquivo(req, res, u); } catch (e) { res.writeHead(500); res.end(); }
}

/* escuta só nesta máquina, em IPv4 e IPv6 ("localhost" pode resolver para qualquer um) */
const principal = http.createServer(trata);
principal.on("error", e => {
  if (e.code === "EADDRINUSE") console.error(`\n  A porta ${PORTA} já está em uso. Talvez o servidor já esteja aberto em outra janela.\n`);
  else console.error(e);
  process.exit(1);
});
principal.listen(PORTA, "127.0.0.1", () => {
  const v6 = http.createServer(trata); v6.on("error", () => {}); v6.listen(PORTA, "::1");
  const b = `http://localhost:${PORTA}`;
  console.log(`
  Motion Kit · controle central rodando em ${b}/

  Painel (mesa de controle):  ${b}/painel.html
  Saída da projeção (Holyrics, item URL):   ${b}/saida.html?canal=projecao
  Saída da live (OBS, fonte de navegador):  ${b}/saida.html?canal=live
${Object.keys(ctl).length ? "\n  OBS configurado para: " + Object.keys(ctl).map(c => c + " (" + (ctl[c].cfg.url || "ws://127.0.0.1:4455") + ")").join(", ") + "\n" : "\n  OBS: sem config/local.json (copie config/exemplo.json para ligar o controle do OBS)\n"}
  Deixe esta janela aberta durante o culto. Feche para parar.
`);
  if (ABRIR && process.platform === "win32") exec(`start "" "${b}/painel.html"`);
});
