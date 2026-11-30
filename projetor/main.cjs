/* =====================================================================
   MOTION KIT — Projetor (Electron)

   Abre, em cada monitor escolhido no painel, uma janela sem bordas,
   transparente, que não recebe cliques e fica SEMPRE NO TOPO — por cima
   da projeção do Holyrics. Dentro dela roda a saida.html do canal: sem
   motion no ar a janela é invisível (o Holyrics aparece normalmente); no
   ▶ Projeção o motion entra com fade por cima, e no Tirar sai.

   Uso:  iniciar-projetor.bat   (ou: npx electron projetor/main.cjs [--servidor http://localhost:8080])
   O servidor (iniciar-servidor.bat) precisa estar aberto.

   Atalhos (de qualquer programa):
     Ctrl+Alt+Shift+H  esconde/mostra todas as janelas do projetor (emergência)
     Ctrl+Alt+Shift+R  recarrega as janelas
   ===================================================================== */
const { app, BrowserWindow, screen, globalShortcut } = require("electron");

const argv = process.argv;
const iArg = argv.indexOf("--servidor");
const SERVIDOR = String((iArg > 0 && argv[iArg + 1]) || process.env.MOTIONKIT_SERVIDOR || "http://localhost:8080").replace(/\/+$/, "");

if (!app.requestSingleInstanceLock()) { console.log("O projetor já está aberto."); app.quit(); }

const log = (...a) => console.log(new Date().toLocaleTimeString("pt-BR"), ...a);
const janelas = new Map();       // chave do monitor → { win, canal }
let estado = null, versao = 0, identVisto = null;

/* ---------- monitores ---------- */
const chaveDe = d => `${d.bounds.width}x${d.bounds.height}@${d.bounds.x},${d.bounds.y}`;
function listaTelas() {
  const prim = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    chave: chaveDe(d),
    nome: (d.label && d.label.trim()) || `Tela ${i + 1}`,
    largura: Math.round(d.bounds.width * d.scaleFactor), altura: Math.round(d.bounds.height * d.scaleFactor),
    x: d.bounds.x, y: d.bounds.y, primaria: d.id === prim
  }));
}
const displayDa = chave => screen.getAllDisplays().find(d => chaveDe(d) === chave);

/* ---------- servidor ---------- */
async function post(caminho, corpo) {
  try {
    const r = await fetch(SERVIDOR + caminho, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
let semServidor = false;
async function informaTelas() {
  const r = await post("/api/projetor", { acao: "telas", telas: listaTelas() });
  if (!r && !semServidor) { semServidor = true; log("Servidor não encontrado em " + SERVIDOR + " — abra o iniciar-servidor.bat. Tentando de novo…"); }
  if (r && semServidor) { semServidor = false; log("Servidor encontrado."); }
}
async function ouve() {
  for (;;) {
    try {
      const r = await fetch(`${SERVIDOR}/api/estado?desde=${versao}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const est = await r.json();
      versao = est.versao; estado = est; aplica();
    } catch { await new Promise(ok => setTimeout(ok, 2000)); }
  }
}

/* ---------- janelas ---------- */
function criaJanela(d, canal) {
  const b = d.bounds;
  const win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, show: false,
    title: "Motion Kit · projetor",
    webPreferences: { backgroundThrottling: false }
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, "screen-saver");
  win.setMenu(null);
  win.loadURL(`${SERVIDOR}/saida.html?canal=${encodeURIComponent(canal)}&projetor=1`);
  win.once("ready-to-show", () => { win.setBounds(b); if (!oculto()) win.showInactive(); });
  win.webContents.on("did-fail-load", () => setTimeout(() => { if (!win.isDestroyed()) win.reload(); }, 3000));
  win.on("closed", () => { for (const [k, j] of janelas) if (j.win === win) janelas.delete(k); });
  log(`janela aberta: ${d.label || chaveDe(d)} → ${canal}`);
  return win;
}
const oculto = () => !!(estado && estado.projetor && estado.projetor.oculto);
function aplica() {
  if (!estado || !estado.projetor) return;
  const mapa = estado.projetor.mapa || {};
  // fecha janelas de monitores desligados, sumidos ou com canal trocado
  for (const [chave, j] of janelas) {
    if (mapa[chave] !== j.canal || !displayDa(chave)) { log(`janela fechada: ${chave}`); j.win.destroy(); janelas.delete(chave); }
  }
  for (const chave in mapa) {
    const d = displayDa(chave);
    if (d && !janelas.has(chave)) janelas.set(chave, { win: criaJanela(d, mapa[chave]), canal: mapa[chave] });
  }
  for (const [, j] of janelas) if (!j.win.isDestroyed()) { if (oculto()) j.win.hide(); else if (!j.win.isVisible() && j.win.webContents.getURL()) j.win.showInactive(); }
  const id = estado.projetor.identificar;
  if (id && identVisto === null) identVisto = id.id;            // ao abrir, não repete pedido antigo
  else if (id && id.id !== identVisto) { identVisto = id.id; identifica(id.tela); }
}

/* mostra o nome do monitor em letras grandes por 3 s (para saber qual é o telão e qual é o retorno) */
function identifica(chave) {
  const d = displayDa(chave); if (!d) return;
  const t = listaTelas().find(x => x.chave === chave) || { nome: chave };
  const b = d.bounds;
  const w = new BrowserWindow({ x: b.x, y: b.y, width: b.width, height: b.height, frame: false, transparent: true, backgroundColor: "#00000000",
    alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, hasShadow: false });
  w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, "screen-saver");
  const html = `<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);font:700 9vh system-ui,Arial;color:#fff;text-align:center">
    <div>Motion Kit · ${t.nome.replace(/</g, "&lt;")}<div style="font-size:4vh;font-weight:400;margin-top:2vh">${t.largura}×${t.altura}${t.primaria ? " · principal" : ""}</div></div></body></html>`;
  w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  w.once("ready-to-show", () => { w.setBounds(b); w.showInactive(); });
  setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, 3000);
}

app.whenReady().then(() => {
  log(`Motion Kit · projetor — servidor ${SERVIDOR}`);
  log("Escolha os monitores no painel (Telas da projeção). Ctrl+Alt+Shift+H esconde tudo; feche esta janela para sair.");
  informaTelas(); setInterval(informaTelas, 5000);
  for (const ev of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(ev, () => { informaTelas(); aplica(); });
  // reafirma o topo: alguns programas de projeção puxam a própria janela para cima
  setInterval(() => { for (const [, j] of janelas) if (!j.win.isDestroyed() && j.win.isVisible()) { j.win.setAlwaysOnTop(true, "screen-saver"); j.win.moveTop(); } }, 2000);
  globalShortcut.register("Control+Alt+Shift+H", () => {
    const esconder = !oculto();
    log(esconder ? "projetor escondido (atalho)" : "projetor visível (atalho)");
    if (esconder) for (const [, j] of janelas) if (!j.win.isDestroyed()) j.win.hide();   // na hora, mesmo sem servidor
    post("/api/projetor", { acao: "ocultar", valor: esconder ? 1 : 0 });
  });
  globalShortcut.register("Control+Alt+Shift+R", () => { for (const [, j] of janelas) if (!j.win.isDestroyed()) j.win.reload(); log("janelas recarregadas"); });
  ouve();
});
app.on("window-all-closed", () => { /* continua rodando sem janelas: espera o painel escolher monitores */ });
app.on("will-quit", () => globalShortcut.unregisterAll());
