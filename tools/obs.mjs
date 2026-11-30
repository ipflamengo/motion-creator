/* =====================================================================
   MOTION KIT — cliente do obs-websocket v5 (vem embutido no OBS 28+)
   Sem dependências: usa o WebSocket global do Node (22+) e node:crypto.

   No OBS: Ferramentas › Configurações do servidor WebSocket › Ativar,
   porta (4455) e senha. A senha vai em config/local.json, nunca no código.

   const obs = new Obs({ url, senha, nome }, aoMudar);
   obs.conecta();                       reconecta sozinho se o OBS fechar/abrir
   await obs.pede("SetCurrentProgramScene", { sceneName: "Motion" });
   obs.cena                             cena no programa (atualizada por evento)
   obs.on("cena", nome => ...)          o operador trocou de cena
   ===================================================================== */
import { createHash } from "node:crypto";

const sha = s => createHash("sha256").update(s).digest("base64");

export class Obs {
  constructor(cfg, aoMudar) {
    this.cfg = cfg;
    this.nome = cfg.nome || cfg.id || cfg.url;
    this.aoMudar = aoMudar || (() => {});
    this.conectado = false;
    this.erro = "";
    this.cena = null;
    this.ws = null;
    this.n = 0;
    this.pendentes = new Map();
    this.ouvintes = {};
    this.tentativa = null;
  }
  on(ev, fn) { (this.ouvintes[ev] = this.ouvintes[ev] || []).push(fn); }
  emite(ev, v) { (this.ouvintes[ev] || []).forEach(fn => { try { fn(v); } catch (e) { console.error(e); } }); }

  status(conectado, erro) {
    const mudou = conectado !== this.conectado || (erro || "") !== this.erro;
    this.conectado = conectado; this.erro = erro || "";
    if (mudou) this.aoMudar();
  }

  conecta() {
    clearTimeout(this.tentativa);
    if (typeof WebSocket === "undefined") { this.status(false, "este Node não tem WebSocket (use Node 22 ou mais novo)"); return; }
    let ws;
    try { ws = new WebSocket(this.cfg.url || "ws://127.0.0.1:4455", "obswebsocket.json"); }
    catch (e) { this.status(false, e.message); return this.reagenda(); }
    this.ws = ws;
    ws.onmessage = ev => this.recebe(JSON.parse(String(ev.data)));
    ws.onerror = () => {};
    ws.onclose = ev => {
      if (this.ws !== ws) return;
      this.ws = null;
      for (const [, p] of this.pendentes) p.erro(new Error("conexão com o OBS fechou"));
      this.pendentes.clear();
      const motivo = ev.code === 4009 ? "senha do OBS incorreta" : this.conectado ? "OBS desconectou" : "OBS não encontrado (está aberto, com o WebSocket ativado?)";
      this.status(false, motivo);
      this.reagenda();
    };
  }
  reagenda() { clearTimeout(this.tentativa); this.tentativa = setTimeout(() => this.conecta(), 3000); }

  envia(op, d) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ op, d })); }

  async recebe(m) {
    if (m.op === 0) {           // Hello
      const d = { rpcVersion: 1, eventSubscriptions: 1 << 2 };   // eventos de cenas
      const a = m.d.authentication;
      if (a) d.authentication = sha(sha(String(this.cfg.senha || "") + a.salt) + a.challenge);
      this.envia(1, d);
    } else if (m.op === 2) {    // Identified
      this.status(true, "");
      try { const r = await this.pede("GetCurrentProgramScene"); this.cena = r.sceneName || r.currentProgramSceneName; this.aoMudar(); } catch { /* sem cena */ }
    } else if (m.op === 5) {    // evento
      if (m.d.eventType === "CurrentProgramSceneChanged") {
        this.cena = m.d.eventData.sceneName;
        this.emite("cena", this.cena);
        this.aoMudar();
      }
    } else if (m.op === 7) {    // resposta
      const p = this.pendentes.get(m.d.requestId);
      if (!p) return;
      this.pendentes.delete(m.d.requestId);
      const st = m.d.requestStatus || {};
      if (st.result) p.ok(m.d.responseData || {});
      else p.erro(new Error((st.comment || "falhou") + " (" + m.d.requestType + ")"));
    }
  }

  /** faz um pedido ao OBS e espera a resposta */
  pede(tipo, dados) {
    return new Promise((ok, erro) => {
      if (!this.conectado && tipo !== "GetCurrentProgramScene") return erro(new Error("OBS desconectado"));
      const id = String(++this.n);
      const t = setTimeout(() => { this.pendentes.delete(id); erro(new Error("OBS não respondeu (" + tipo + ")")); }, 5000);
      this.pendentes.set(id, { ok: v => { clearTimeout(t); ok(v); }, erro: e => { clearTimeout(t); erro(e); } });
      this.envia(6, { requestType: tipo, requestId: id, requestData: dados || {} });
    });
  }

  async trocaCena(nome) {
    if (this.cena === nome) return;
    await this.pede("SetCurrentProgramScene", { sceneName: nome });
    this.cena = nome;
  }
  /** liga/desliga uma fonte dentro de uma cena (sobreposição) */
  async fonte(cena, fonte, ligada) {
    const { sceneItemId } = await this.pede("GetSceneItemId", { sceneName: cena, sourceName: fonte });
    await this.pede("SetSceneItemEnabled", { sceneName: cena, sceneItemId, sceneItemEnabled: !!ligada });
  }
}
