#!/usr/bin/env node
/* =====================================================================
   MOTION KIT — exportação quadro a quadro (Playwright + ffmpeg)

   Abre a tela em ?render=1 (relógio virtual), avança o tempo de 1/fps
   em 1/fps, captura cada quadro e envia ao ffmpeg. O resultado é
   determinístico: igual em qualquer computador, sem engasgos.

   Uso:
     node tools/render.mjs <arquivo.html> [opções]
     node tools/render.mjs projetos/culto-domingo/antes-do-culto.html --params "min=1" --inicio 0 --duracao 20
     node tools/render.mjs projetos/culto-domingo/terco-inferior.html --duracao 8 --alfa mov
     node tools/render.mjs projetos/culto-domingo/cena-versiculo.html --png 4
     node tools/render.mjs --previas culto-domingo          (PNG de todas as telas e cenas)

   Opções:
     --params "a=1&b=2"   parâmetros da URL (os mesmos do painel)
     --inicio s           instante inicial (padrão 0)
     --duracao s          duração do vídeo (padrão 10)
     --fps n              quadros por segundo (padrão 30)
     --saida arquivo      caminho de saída (padrão exports/<nome>.<ext>)
     --alfa mov|webm      fundo transparente: ProRes 4444 (.mov) ou VP9 (.webm)
     --png s              salva só um PNG no instante s
     --agora ISO          "agora" fixo para contagens (padrão: data/hora atual)

   Requisitos: Node 18+, `npm install` (instala o Playwright) e ffmpeg no PATH.
   ===================================================================== */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { resolve, basename, dirname, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const flag = n => args.includes("--" + n);

async function abre(browser, arquivo, params, agora, alfa) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on("pageerror", e => console.error("  erro na página:", e.message));
  const q = new URLSearchParams(params || "");
  q.set("render", "1"); q.set("agora", String(agora));
  if (alfa) q.set("fundo", "0");
  await page.goto(pathToFileURL(resolve(arquivo)).href + "?" + q.toString());
  await page.evaluate(() => window.M && M.pronto);
  if (alfa) await page.addStyleTag({ content: "html,body{background:transparent!important}" });
  return page;
}

/** posiciona todos os frames (tela + cenas em iframe) no instante t */
async function seek(page, t) {
  await page.evaluate(t => window.__motionSeek && __motionSeek(t), t);
  for (const f of page.frames()) {
    if (f === page.mainFrame() || f.url() === "about:blank" || !f.url()) continue;
    try {
      await f.waitForLoadState("load", { timeout: 5000 });
      await f.evaluate(async t => { if (window.M) { await M.pronto; __motionSeek(t); } }, t);
    } catch (e) { /* frame removido no meio do caminho */ }
  }
}

async function exporta(arquivo) {
  const fps = +opt("fps", 30), inicio = +opt("inicio", 0), dur = +opt("duracao", 10);
  const alfa = opt("alfa", ""), png = opt("png", null);
  const agora = opt("agora") ? Date.parse(opt("agora")) : Date.now();
  const nome = basename(arquivo, ".html");
  const ext = png != null ? "png" : alfa === "webm" ? "webm" : alfa ? "mov" : "mp4";
  const saida = resolve(opt("saida", join(RAIZ, "exports", `${nome}.${ext}`)));
  mkdirSync(dirname(saida), { recursive: true });

  const browser = await chromium.launch();
  const page = await abre(browser, arquivo, opt("params"), agora, !!alfa);

  if (png != null) {
    await seek(page, +png);
    await page.screenshot({ path: saida, omitBackground: !!alfa });
    console.log("PNG salvo em", saida);
    await browser.close(); return;
  }

  const enc = alfa === "webm" ? ["-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24"]
    : alfa ? ["-c:v", "prores_ks", "-profile:v", "4", "-pix_fmt", "yuva444p10le"]
    : ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-preset", "slow", "-movflags", "+faststart"];
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-", ...enc, saida], { stdio: ["pipe", "inherit", "inherit"] });
  ff.on("error", () => { console.error("ffmpeg não encontrado no PATH."); process.exit(1); });

  const total = Math.round(dur * fps);
  if (inicio > 0) await seek(page, 0);
  for (let i = 0; i < total; i++) {
    const t = inicio + i / fps;
    await seek(page, t);
    const buf = await page.screenshot({ type: "png", omitBackground: !!alfa });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
    if (i % fps === 0) process.stdout.write(`\r  ${nome}: ${Math.round(100 * i / total)}%`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on("close", r));
  console.log(`\r  ${nome}: 100% → ${saida}`);
  await browser.close();
}

async function previas(id) {
  const pasta = join(RAIZ, "projetos", id);
  const src = readFileSync(join(pasta, "projeto.js"), "utf8");
  const P = new Function("window", src + ";return window.PROJETO")({});
  const destino = join(RAIZ, "exports", "previas", id);
  mkdirSync(destino, { recursive: true });
  const browser = await chromium.launch();
  for (const x of P.telas.concat(P.cenas)) {
    const page = await abre(browser, join(pasta, x.arq), x.previaParams ?? (x.arq.includes("terco") ? "mostrarFundo=1" : ""), Date.now(), false);
    await seek(page, x.previa ?? 4);
    const out = join(destino, x.arq.replace(".html", ".png"));
    await page.screenshot({ path: out });
    console.log("  ✓", out);
    await page.close();
  }
  await browser.close();
}

if (flag("previas")) await previas(opt("previas"));
else if (args[0] && existsSync(args[0])) await exporta(args[0]);
else { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]); process.exit(1); }
