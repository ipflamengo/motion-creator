/* =====================================================================
   MOTION KIT — OBS simulado (para testar o controle central sem o OBS)
   Fala o mesmo protocolo do obs-websocket v5, só com o básico: cenas,
   troca de cena e liga/desliga fonte. Mostra no terminal cada pedido.

   Uso: node tools/obs-simulado.mjs [--porta 4455] [--senha teste]
        e aponte config/local.json para ws://127.0.0.1:4455 com a mesma senha.
   Cenas simuladas: "Câmera", "Motion", "Contagem", "Final do culto" (todas com a fonte) e "Louvor".
   ===================================================================== */
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";

const arg = (n, p) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : p; };
const PORTA = +arg("--porta", 4455), SENHA = arg("--senha", "teste"), FONTE = arg("--fonte", "Motion Kit - live");
const sha = s => createHash("sha256").update(s).digest("base64");

let programa = "Câmera", idItem = 0;
const cenas = { "Câmera": {}, "Motion": {}, "Contagem": {}, "Final do culto": {}, "Louvor": {} };
for (const c of ["Câmera", "Motion", "Contagem", "Final do culto"]) cenas[c][FONTE] = { id: ++idItem, ligada: c === "Motion" };
const log = (...a) => console.log(new Date().toLocaleTimeString("pt-BR"), ...a);

/* ---- WebSocket mínimo (só quadros de texto) ---- */
function quadro(txt) {
  const p = Buffer.from(txt), n = p.length;
  const cab = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : null;
  if (!cab) throw new Error("mensagem grande demais");
  return Buffer.concat([cab, p]);
}
function leQuadros(buf, aoTexto, aoFechar) {
  while (buf.length >= 2) {
    const op = buf[0] & 15, mask = buf[1] & 128;
    let n = buf[1] & 127, o = 2;
    if (n === 126) { if (buf.length < 4) break; n = buf.readUInt16BE(2); o = 4; }
    else if (n === 127) { if (buf.length < 10) break; n = Number(buf.readBigUInt64BE(2)); o = 10; }
    const tam = o + (mask ? 4 : 0) + n;
    if (buf.length < tam) break;
    let dados = buf.subarray(o + (mask ? 4 : 0), tam);
    if (mask) { const m = buf.subarray(o, o + 4); dados = Buffer.from(dados.map((b, i) => b ^ m[i % 4])); }
    if (op === 1) aoTexto(dados.toString());
    else if (op === 8) aoFechar();
    buf = buf.subarray(tam);
  }
  return buf;
}

const srv = http.createServer((q, r) => { r.writeHead(426); r.end("use WebSocket"); });
srv.on("upgrade", (req, sock) => {
  const ac = createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
    `Sec-WebSocket-Accept: ${ac}\r\nSec-WebSocket-Protocol: obswebsocket.json\r\n\r\n`);
  const envia = (op, d) => sock.write(quadro(JSON.stringify({ op, d })));
  const salt = randomBytes(8).toString("base64"), challenge = randomBytes(8).toString("base64");
  let ok = false, resto = Buffer.alloc(0);
  const fecha = cod => { const b = Buffer.alloc(2); b.writeUInt16BE(cod); sock.write(Buffer.concat([Buffer.from([0x88, 2]), b])); sock.end(); };
  envia(0, { obsWebSocketVersion: "5.x-simulado", rpcVersion: 1, authentication: SENHA ? { salt, challenge } : undefined });
  log("cliente conectou");
  const clientes = srv.clientes || (srv.clientes = new Set());
  const cli = { envia, get ok() { return ok; } }; clientes.add(cli);
  sock.on("close", () => { clientes.delete(cli); log("cliente desconectou"); });
  sock.on("error", () => {});
  sock.on("data", d => {
    resto = leQuadros(Buffer.concat([resto, d]), txt => {
      const m = JSON.parse(txt);
      if (m.op === 1) {
        if (SENHA && m.d.authentication !== sha(sha(SENHA + salt) + challenge)) { log("senha errada"); return fecha(4009); }
        ok = true; envia(2, { negotiatedRpcVersion: 1 }); log("identificado");
      } else if (m.op === 6 && ok) {
        const { requestType: t, requestId, requestData: q = {} } = m.d;
        const resp = (result, data, comment) => envia(7, { requestType: t, requestId, requestStatus: { result, code: result ? 100 : 600, comment }, responseData: data });
        if (t === "GetCurrentProgramScene") return resp(true, { sceneName: programa, currentProgramSceneName: programa });
        if (t === "SetCurrentProgramScene") {
          if (!cenas[q.sceneName]) return resp(false, null, "cena não existe: " + q.sceneName);
          programa = q.sceneName; log("PROGRAMA →", programa); resp(true, {});
          for (const c of clientes) if (c.ok) c.envia(5, { eventType: "CurrentProgramSceneChanged", eventIntent: 4, eventData: { sceneName: programa } });
          return;
        }
        if (t === "GetSceneItemId") {
          const it = cenas[q.sceneName] && cenas[q.sceneName][q.sourceName];
          return it ? resp(true, { sceneItemId: it.id }) : resp(false, null, `fonte "${q.sourceName}" não está na cena "${q.sceneName}"`);
        }
        if (t === "SetSceneItemEnabled") {
          for (const c in cenas) for (const f in cenas[c]) if (cenas[c][f].id === q.sceneItemId && c === q.sceneName) {
            cenas[c][f].ligada = q.sceneItemEnabled; log(`FONTE "${f}" em "${c}" →`, q.sceneItemEnabled ? "ligada" : "desligada"); return resp(true, {});
          }
          return resp(false, null, "item não existe");
        }
        resp(false, null, "pedido não simulado: " + t);
      }
    }, () => sock.end());
  });
});
srv.listen(PORTA, "127.0.0.1", () => log(`OBS simulado em ws://127.0.0.1:${PORTA} (senha "${SENHA}"), programa: ${programa}`));
// para testes: digitar o nome de uma cena + Enter simula o operador trocando de cena
process.stdin.on("data", d => {
  const c = String(d).trim(); if (!cenas[c]) return;
  programa = c; log("operador → PROGRAMA", c);
  for (const x of srv.clientes || []) if (x.ok) x.envia(5, { eventType: "CurrentProgramSceneChanged", eventIntent: 4, eventData: { sceneName: c } });
});
