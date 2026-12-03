/* =====================================================================
   TEMA JUNTOS 2026 — fundo de palco, letreiro "JUNTOS 2026", traço de
   pincel, transições "pincel", "luz" e "final" (flare) e campos globais.
   Requer: core/motion.js, temas/juntos-2026/marca.js e letreiro-vetor.js.
   ===================================================================== */
(function () {
  const H = document.documentElement;
  const MK = window.MARCA_JUNTOS || {};

  /* filtros SVG de pincel seco / borda áspera (estáticos: não são animados) */
  function filtros() {
    if (document.getElementById("jt-seco")) return;
    const d = document.createElement("div");
    d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    d.innerHTML = `<svg width="0" height="0" aria-hidden="true"><defs>
<filter id="jt-seco" x="-8%" y="-15%" width="116%" height="130%" color-interpolation-filters="sRGB">
<feMorphology operator="dilate" radius="1.4" in="SourceGraphic" result="g"/>
<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="n"/>
<feDisplacementMap in="g" in2="n" scale="8" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.018 0.65" numOctaves="2" seed="8" result="s"/>
<feColorMatrix in="s" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 6 0 0 0 -1.5" result="m"/>
<feComposite in="d" in2="m" operator="in"/></filter>
<filter id="jt-aspero" x="-5%" y="-40%" width="110%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="11" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter>
</defs></svg>`;
    (document.body || H).prepend(d);
  }

  /* ---------- letreiro, traço e chamada (como no projeto original) ---------- */
  /** recomeça a pintura do letreiro (tarde = depois do flare do fim da contagem) */
  function repinta(el, tarde) {
    el.classList.remove("pinta"); el.classList.toggle("pinta-tarde", !!tarde); void el.offsetWidth; el.classList.add("pinta");
  }
  /** traço de pincel do convite: "lt-traco" usa a curva na proporção real (letreiro); o resto é sublinhado esticado */
  function traco(cls) {
    const lt = cls === "lt-traco";
    const s = M.svg("svg", { class: cls || "traco", viewBox: lt ? "0 0 1000 300" : "0 0 1000 80", preserveAspectRatio: lt ? "xMidYMid meet" : "none", "aria-hidden": "true" });
    s.append(M.svg("path", { fill: "currentColor", "fill-rule": "evenodd", d: lt ? MK.swooshLetreiro || "" : MK.swoosh || "" }));
    return s;
  }
  /** chamada em pincel ("kicker") */
  function kicker(txt) { return M.el("p", "k", txt); }

  /** letreiro "JUNTOS 2026": desenho original do convite (vetorizado) ou texto na fonte escolhida */
  function letreiro(C) {
    const d = M.el("div", "jt-letreiro");
    if (C.letreiroImagem) { const i = new Image(); i.src = M.url(C.letreiroImagem); i.alt = `${C.nome} ${C.ano}`; d.append(i); return d; }
    const V = window.LETREIRO_VETOR;
    if (V && !C.fonteLetreiro && String(C.nome).trim().toUpperCase() === "JUNTOS" && String(C.ano).trim() === "2026") {
      d.classList.add("vetor"); d.setAttribute("role", "img"); d.setAttribute("aria-label", "JUNTOS 2026");
      ["juntos", "traco", "ano"].forEach(k => {
        const p = V[k], s = M.svg("svg", { class: k === "traco" ? "lt-traco" : "lt-" + k, viewBox: p.vb, "aria-hidden": "true" });
        s.style.cssText = `left:${p.pos[0]}px;top:${p.pos[1]}px;width:${p.pos[2]}px;height:${p.pos[3]}px`;
        s.append(M.svg("path", { fill: "currentColor", "fill-rule": "evenodd", d: p.d }));
        d.append(s);
      });
    } else d.append(M.el("div", "lt-juntos", C.nome), traco("lt-traco"), M.el("div", "lt-ano", C.ano));
    if (C.artista) { const a = M.el("div", "lt-artista"); a.append(M.el("i"), M.el("span", "", C.artista), M.el("i")); d.append(a); }
    return d;
  }


  /** texto corrido (.x) que entra linha a linha com leve desfoque: cada palavra sabe a linha em
      que caiu (medido depois das fontes e do ajuste de tamanho) e espera a vez da sua linha */
  function texto(txt) {
    const p = M.el("p", "x linhas"), ws = String(txt == null ? "" : txt).trim().split(/\s+/).filter(Boolean);
    ws.forEach((w, i) => { p.append(M.el("span", "pl", w)); if (i < ws.length - 1) p.append(" "); });
    const mede = () => {
      const idx = p.parentNode ? [...p.parentNode.children].indexOf(p) : 0;
      p.style.setProperty("--b", (Math.min(Math.max(idx, 0), 5) * .14).toFixed(2) + "s");   // mesmo atraso do item na cascata
      let topo = null, l = -1;
      p.querySelectorAll(".pl").forEach(s => { if (s.offsetTop !== topo) { topo = s.offsetTop; l++; } s.style.setProperty("--l", l); });
    };
    // duas voltas: a primeira já roda depois de o parágrafo entrar na tela; a segunda depois do "caber"
    const pronto = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    pronto.then(() => { mede(); pronto.then(mede); });
    return p;
  }

  /** palavras de um texto, com *destaque* entre asteriscos: "com *ações de graças*," */
  function palavras(t) {
    let on = false;
    return String(t || "").split(/\s+/).filter(Boolean).map(w => {
      const abre = w.startsWith("*"), fecha = /\*[.,;:!?…"”')\]]*$/.test(w);
      if (abre) w = w.slice(1);
      if (fecha) w = w.replace(/\*(?=[.,;:!?…"”')\]]*$)/, "");
      const dest = on || abre; if (abre) on = true; if (fecha) on = false;
      return { w, dest };
    });
  }

  /** faz o bloco caber: primeiro sobe (até topoMin), depois diminui a letra (título primeiro).
      limite = onde o texto pode terminar (px, nas coordenadas do pai). Refaz quando as fontes carregam. */
  function caber(box, limite, topoMin) {
    const els = [...box.querySelectorAll(".t,.x,.v,.k,.chip,.selo,.r,.rede")];
    if (!els.length) return () => {};
    const base = els.map(e => parseFloat(getComputedStyle(e).fontSize)), topo0 = box.style.top, T = els.map(e => e.matches(".t"));
    const fundo = () => box.offsetTop + Math.max(0, ...[...box.children].filter(c => c.offsetTop != null).map(c => c.offsetTop + c.offsetHeight));
    const fora = () => fundo() > limite || els.some(e => e.scrollWidth > e.clientWidth + 2);
    const roda = () => {
      box.style.top = topo0; els.forEach((e, i) => e.style.fontSize = base[i] + "px");
      if (topoMin != null && fundo() > limite) box.style.top = Math.max(topoMin, box.offsetTop - (fundo() - limite)) + "px";
      let kt = 1;
      while (fora() && kt > .6 && T.some(Boolean)) { kt -= .04; els.forEach((e, i) => { if (T[i]) e.style.fontSize = (base[i] * kt).toFixed(1) + "px"; }); }
      for (let k = 1; fora() && k > .5;) { k -= .04; els.forEach((e, i) => e.style.fontSize = (base[i] * k * (T[i] ? kt : 1)).toFixed(1) + "px"); }
    };
    roda();
    if (document.fonts) document.fonts.ready.then(roda);
    return roda;
  }

  /* ---------- pincelada como linha de corte ("cortina") ----------
     A faixa âmbar atravessa a tela e É o corte: à frente dela fica o conteúdo antigo, atrás
     dela aparece o novo. Cada camada recebe um recorte (clip-path) com a mesma curva e a mesma
     duração da faixa, então o corte acompanha a faixa quadro a quadro (também na exportação).
     O fundo de palco e o que não for camada continuam na tela: nada "apaga". */
  const CURVA = [.6, 0, .2, 1], INCL = 95, MARGEM = 260, LARG = 700, BORRAO = 14;
  const bz = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  /** progresso da curva no instante t (0..1) */
  function progresso(t) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 32; i++) { const u = (lo + hi) / 2; if (bz(CURVA[0], CURVA[2], u) < t) lo = u; else hi = u; }
    return bz(CURVA[1], CURVA[3], (lo + hi) / 2);
  }
  /** instante (0..1) em que a curva chega ao progresso p */
  function instanteDe(p) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 32; i++) { const m = (lo + hi) / 2; if (progresso(m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const extremos = dir => dir > 0 ? [-MARGEM, 1920 + MARGEM] : [1920 + MARGEM, -MARGEM];
  /** ms até a faixa passar pelo x do palco (na altura do meio da tela) */
  function quando(x, dur, dir) {
    const [c0, c1] = extremos(dir || 1);
    return instanteDe(Math.min(1, Math.max(0, (x - c0) / (c1 - c0)))) * (dur || 1.2) * 1000;
  }
  /* linha de corte inclinada como a pincelada: passa por c na altura do meio da tela.
     Um único valor animado (--jt-c, posição da faixa no palco) move a faixa e todos os recortes:
     tudo sai do mesmo quadro de animação, então faixa e corte nunca se descolam. */
  let registrado = false;
  function registra() {
    if (registrado) return; registrado = true;
    try { CSS.registerProperty({ name: "--jt-c", syntax: "<number>", inherits: true, initialValue: "0" }); } catch (e) {}
    try { CSS.registerProperty({ name: "--jt-v", syntax: "<number>", inherits: true, initialValue: "0" }); } catch (e) {}
  }
  const em = k => `calc(var(--jt-c) * 1px + ${k.toFixed(1)}px)`;
  function poligono(lado, dir, ox, oy) {
    const Y0 = -400, Y1 = 1480, a = dir * INCL * (1 - Y0 / 540) - ox, b = dir * INCL * (1 - Y1 / 540) - ox;
    const atras = (lado === "novo") === (dir > 0);       // novo fica atrás da faixa
    const y0 = (Y0 - oy) + "px", y1 = (Y1 - oy) + "px";
    return atras ? `polygon(${-4000 - ox}px ${y0},${em(a)} ${y0},${em(b)} ${y1},${-4000 - ox}px ${y1})`
                 : `polygon(${em(a)} ${y0},${6000 - ox}px ${y0},${6000 - ox}px ${y1},${em(b)} ${y1})`;
  }
  /** posição do elemento no palco (sem a escala da tela) */
  function noPalco(el) {
    const st = M.$("stage"); let x = 0, y = 0, e = el;
    while (e && e !== st) { x += e.offsetLeft || 0; y += e.offsetTop || 0; e = e.offsetParent; }
    return [x, y];
  }
  let lado = 0;
  /** cortina({ dur, dir, camadas: [{ el, lado: "velho"|"novo" }], passos: [[x, fn]], fim })
      passos: fn roda quando a faixa passa pelo x do palco; recebe recorta(el, lado) para trocar
      uma camada de lado no meio do caminho. dir: 1 = esquerda→direita, -1 = direita→esquerda,
      "alterna" = troca a cada uso. */
  function cortina(o) {
    registra();
    const st = M.$("stage");
    let tr = M.$("m-trans"); if (!tr) { tr = M.el("div"); tr.id = "m-trans"; st.append(tr); }
    const D = (o.dur || 1.2) * 1000, dir = o.dir === "alterna" ? (lado++ % 2 ? -1 : 1) : (o.dir || 1);
    const [c0, c1] = extremos(dir), curva = `cubic-bezier(${CURVA.join(",")})`;
    let f = tr.querySelector(".jt-faixa");
    if (!f) {
      const h = LARG / 2, k = INCL * (1 + 80 / 1080), lin = (x, w) => `M${h + k + x - w / 2} -40H${h + k + x + w / 2}L${h - k + x + w / 2} 1120H${h - k + x - w / 2}Z`;
      tr.insertAdjacentHTML("beforeend", `<svg class="jt-faixa" viewBox="0 0 ${LARG} 1080" aria-hidden="true"><filter id="jt-aspero3" x="-10%" y="-2%" width="120%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.04" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="46" xChannelSelector="R" yChannelSelector="G"/></filter>
<g filter="url(#jt-aspero3)"><path fill="var(--ambar)" d="${lin(0, 120)}"/><path fill="var(--ambar)" opacity=".55" d="${lin(-118, 28)}"/></g></svg>`);
      f = tr.querySelector(".jt-faixa");
    }
    f.style.transform = `translateX(${em(-LARG / 2)})` + (dir < 0 ? " scaleX(-1)" : "");
    f.style.opacity = 1;
    const anim = M.anima(st, [{ "--jt-c": c0 }, { "--jt-c": c1 }], { duration: D, easing: curva, fill: "forwards" });
    /* desfoque de movimento: acompanha a velocidade real da faixa (derivada da curva), pico de BORRAO px
       no quadro mais rápido; parada, a faixa fica nítida */
    const vel = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20, h = .01; vel.push((progresso(Math.min(1, t + h)) - progresso(Math.max(0, t - h))) / (Math.min(1, t + h) - Math.max(0, t - h))); }
    const vmax = Math.max.apply(null, vel);
    const borrao = M.anima(st, vel.map((v, i) => ({ "--jt-v": +(BORRAO * v / vmax).toFixed(2), offset: i / 20 })), { duration: D, easing: "linear", fill: "forwards" });
    f.style.filter = "blur(calc(var(--jt-v) * 1px))";
    const usados = new Set();
    const recorta = (el, ld) => { if (!el) return; const [ox, oy] = noPalco(el); el.style.clipPath = poligono(ld, dir, ox, oy); usados.add(el); };
    (o.camadas || []).forEach(k => recorta(k.el, k.lado));
    (o.passos || []).forEach(([x, fn]) => M.depois(quando(x, D / 1000, dir) / 1000, () => fn({ recorta, dir })));
    M.depois(D / 1000, () => {
      o.fim && o.fim(dir);
      usados.forEach(el => { el.style.clipPath = ""; });
      f.style.opacity = 0; anim.cancel(); borrao.cancel();
    });
    return dir;
  }

  /* ---------- transições ---------- */
  /* flare de palco: ponto de luz -> risco anamórfico + raios -> clarão redondo (a troca acontece no pico).
     grande = versão do fim da contagem, mais longa, com fantasmas de lente e faíscas (posições calculadas) */
  let semente = 7;
  function flare(o, D, meio, grande, pico) {
    let fl = o.querySelector(".jt-flare");
    if (!fl) {
      fl = M.el("div", "jt-flare");
      fl.innerHTML = '<div class="fl-raios"></div><div class="fl-halo"></div><div class="fl-bloom"></div><div class="fl-risco"></div><div class="fl-fio"></div><div class="fl-frio"></div><div class="fl-nucleo"></div>';
      o.append(fl);
    }
    const F = n => fl.querySelector(".fl-" + n);
    const m = pico != null ? pico : D * (grande ? .42 : .5), p = m / D, R = D - m, leve = H.classList.contains("leve");
    const q = grande ? Math.min(1, p + .22) : 1;
    const a = (e, k, op) => M.anima(e, k, Object.assign({ duration: D }, op));
    const sai = "cubic-bezier(.2,.7,.3,1)", entra = "cubic-bezier(.65,0,.9,.45)";
    const fim = k => q < 1 ? k.concat({ opacity: 0, offset: 1 }) : k;
    a(F("nucleo"), fim([{ opacity: 0, transform: "scale(.15)", easing: sai }, { opacity: 1, transform: "scale(1)", offset: p * .55 }, { opacity: 1, transform: "scale(1.6)", offset: p }, { opacity: 0, transform: "scale(2.4)", offset: q }]));
    a(F("risco"), fim([{ opacity: 0, transform: "scale(0,.4)", easing: sai }, { opacity: 1, transform: "scale(.75,1)", offset: p * .8 }, { opacity: 1, transform: "scale(1,1.3)", offset: p, easing: "ease-out" }, { opacity: .75, transform: "scale(1.1,.9)", offset: p + (q - p) * .55 }, { opacity: 0, transform: "scale(1.2,.5)", offset: q }]));
    a(F("fio"), fim([{ opacity: 0, transform: "scaleX(0)", easing: sai }, { opacity: 1, transform: "scaleX(.85)", offset: p * .75 }, { opacity: 1, transform: "scaleX(1)", offset: p }, { opacity: .8, transform: "scaleX(1.15)", offset: p + (q - p) * .6 }, { opacity: 0, transform: "scaleX(1.3)", offset: q }]));
    const bloomK = grande
      ? [{ opacity: 0, transform: "scale(.03)" }, { opacity: 0, transform: "scale(.03)", offset: p * .35, easing: entra }, { opacity: .72, transform: "scale(1.05)", offset: p, easing: "ease-out" }, { opacity: .3, transform: "scale(1.35)", offset: p + (q - p) * .5 }, { opacity: 0, transform: "scale(1.5)", offset: q }, { opacity: 0, transform: "scale(1.5)" }]
      : [{ opacity: 0, transform: "scale(.03)" }, { opacity: 0, transform: "scale(.03)", offset: p * .35, easing: entra }, { opacity: 1, transform: "scale(1.6)", offset: p }, { opacity: 1, transform: "scale(1.7)", offset: p + .04, easing: "cubic-bezier(.3,.4,.4,1)" }, { opacity: 0, transform: "scale(2.1)" }];
    a(F("bloom"), bloomK);
    M.depois(m / 1000, meio);
    if (leve) return;
    a(F("frio"), fim([{ opacity: 0, transform: "translateY(26px) scaleX(0)", easing: sai }, { opacity: .9, transform: "translateY(26px) scaleX(1)", offset: p }, { opacity: 0, transform: "translateY(30px) scaleX(1.4)", offset: q }]));
    a(F("raios"), fim([{ opacity: 0, transform: "scale(.3) rotate(-14deg)" }, { opacity: .95, transform: "scale(1) rotate(0deg)", offset: p }, { opacity: 0, transform: "scale(1.25) rotate(12deg)", offset: q }]));
    a(F("halo"), fim([{ opacity: 0, transform: "scale(.2)" }, { opacity: 0, transform: "scale(.2)", offset: p * .5 }, { opacity: .8, transform: "scale(1)", offset: p, easing: sai }, { opacity: 0, transform: "scale(2.6)", offset: q }]));
    if (!grande) return;
    /* fantasmas de lente: discos na diagonal que passa pelo centro */
    [[-.9, 120, "255,200,114", .35], [-.45, 46, "255,226,170", .55], [.32, 70, "242,163,58", .4], [.7, 210, "140,180,215", .16], [1.15, 90, "255,200,114", .3], [1.5, 34, "255,240,210", .5]].forEach(([k, r, c, op]) => {
      const g = M.el("i", "fl-fantasma"), x = 960 + k * 620, y = 540 + k * 300;
      g.style.cssText = `left:${x}px;top:${y}px;width:${2 * r}px;height:${2 * r}px;margin:${-r}px 0 0 ${-r}px;background:radial-gradient(circle,rgba(${c},${op * .5}) 0%,rgba(${c},${op}) 62%,rgba(${c},0) 72%)`;
      fl.append(g);
      M.anima(g, [{ opacity: 0, transform: "translate(0,0) scale(.7)" }, { opacity: 1, transform: `translate(${k * -30}px,${k * -14}px) scale(1)`, offset: .3 }, { opacity: 0, transform: `translate(${k * -90}px,${k * -42}px) scale(1.1)` }], { duration: R * .9, delay: m * .9, easing: "ease-out", fill: "both" }).onfinish = () => g.remove();
    });
    /* faíscas que espirram do centro e caem devagar (sequência pseudoaleatória fixa: igual em toda exibição) */
    let s = semente++ * 9301 + 49297;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const f = M.el("i", "fl-faisca"), z = 6 + rnd() * 14, ang = rnd() * Math.PI * 2, dist = 260 + rnd() * 760;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist * .62;
      f.style.cssText = `width:${z}px;height:${z}px;margin:${-z / 2}px 0 0 ${-z / 2}px`;
      fl.append(f);
      M.anima(f, [{ opacity: 0, transform: "translate(0,0) scale(1)" }, { opacity: 1, transform: `translate(${dx * .25}px,${dy * .25}px) scale(1.2)`, offset: .08 }, { opacity: .85, transform: `translate(${dx * .8}px,${dy * .8 + 40}px) scale(.8)`, offset: .6 }, { opacity: 0, transform: `translate(${dx}px,${dy + 140 + rnd() * 120}px) scale(.3)` }],
        { duration: R * (.8 + rnd() * .5), delay: m * .92 + rnd() * 160, easing: "cubic-bezier(.15,.6,.35,1)", fill: "both" }).onfinish = () => f.remove();
    }
  }
  /** tempo (ms) até a tela ficar coberta, para quem precisa se antecipar à troca */
  function tempo(tipo, dur, pico) {
    const D = (dur || 1.2) * 1000;
    return tipo === "pincel" ? quando(960, D / 1000, 1) : tipo === "luz" ? Math.max(D, 1000) * 1.15 / 2 : tipo === "final" ? (pico != null ? pico : D * .42) : tipo === "corte" ? D / 2 : 0;
  }
  let vez = 0;

  M.tema({
    id: "juntos-2026",
    nome: "Juntos 2026 — show de adoração e gratidão",
    campos: {
      "Letreiro": {
        nome: { tipo: "texto", padrao: "JUNTOS", rotulo: "Letreiro: palavra", ajuda: "JUNTOS + 2026 usam o desenho original do convite" },
        ano: { tipo: "texto", padrao: "2026", rotulo: "Letreiro: ano" },
        artista: { tipo: "texto", padrao: "Carla Cipriano", rotulo: "Nome embaixo do letreiro", ajuda: "vazio = some" },
        fonteLetreiro: { tipo: "opcao", padrao: "", rotulo: "Fonte do letreiro e das chamadas",
          opcoes: [["", "Pincel do convite (Juntos Pincel)"], ["Kaushan Script", "Kaushan Script"], ["Permanent Marker", "Permanent Marker"]] },
        letreiroImagem: { tipo: "texto", padrao: "", rotulo: "Imagem no lugar do letreiro", ajuda: "ex.: assets/letreiro.png (vazio = desenho do convite)" }
      },
      "Fundo": {
        imagem: { tipo: "texto", padrao: "", rotulo: "Foto ou vídeo de fundo", ajuda: "arquivo do projeto, ex.: assets/carla.png ou assets/palco.mp4" },
        opacidade: { tipo: "numero", padrao: .45, rotulo: "Opacidade da foto (0 a 1)" },
        desfoque: { tipo: "numero", padrao: 0, rotulo: "Desfoque da foto (px)" },
        posicao: { tipo: "texto", padrao: "center", rotulo: "Enquadramento", ajuda: "center · right center · 70% 30%" },
        veu: { tipo: "numero", padrao: .75, rotulo: "Véu escuro por cima da foto (0 a 1)" },
        veuTipo: { tipo: "opcao", padrao: "lateral", rotulo: "Tipo do véu", opcoes: [["lateral", "lateral (mais escuro à esquerda)"], ["radial", "radial"]] },
        brilho: { tipo: "numero", padrao: 1, rotulo: "Brilho âmbar das laterais (0 a 1)" },
        bokeh: { tipo: "numero", padrao: 26, rotulo: "Luzes desfocadas", ajuda: "0 = desliga" },
        feixes: { tipo: "numero", padrao: 3, rotulo: "Feixes de luz de palco", ajuda: "0 = desliga" },
        luzes: { tipo: "bool", padrao: true, rotulo: "Coluna de refletores na lateral" },
        fumaca: { tipo: "numero", padrao: .25, rotulo: "Névoa (0 a 1)" },
        grao: { tipo: "numero", padrao: .07, rotulo: "Granulado de filme (0 a 1)" },
        graoLive: { tipo: "numero", padrao: 0, rotulo: "Granulado na live / OBS (0 a 1)", ajuda: "grão no quadro todo pesa no bitrate da transmissão; 0 = desliga só na live" },
        vinheta: { tipo: "bool", padrao: true, rotulo: "Vinheta escura nas bordas" }
      },
      "Cores": {
        corAcento: { tipo: "cor", padrao: "", rotulo: "Cor de destaque", placeholder: "#F2A33A" },
        corTexto: { tipo: "cor", padrao: "", rotulo: "Cor do texto", placeholder: "#F4EEE4" },
        corFundo: { tipo: "cor", padrao: "", rotulo: "Cor de fundo", placeholder: "#070B11" }
      }
    },
    aplicar(C) {
      const s = H.style;
      if (C.corAcento) s.setProperty("--ambar", C.corAcento);
      if (C.corTexto) s.setProperty("--creme", C.corTexto);
      if (C.corFundo) s.setProperty("--jt-fundo", C.corFundo);
      if (C.fonteLetreiro) { s.setProperty("--pincel", `'${C.fonteLetreiro}','Kaushan Script',cursive`); H.classList.add("jt-seco"); }
      if (C.leve) H.classList.add("leve");
      filtros();
    },
    fundo(C, bg) {
      if (C.leve) C = Object.assign({}, C, { fumaca: 0, grao: 0, bokeh: Math.min(C.bokeh, 12), feixes: Math.min(C.feixes, 2) });
      if (M.canal === "live") C = Object.assign({}, C, { grao: +C.graoLive || 0 });   // live: grão próprio (bitrate)
      const st = M.$("stage");
      [["--jt-op", C.opacidade], ["--jt-blur", C.desfoque + "px"], ["--jt-pos", C.posicao], ["--jt-veu", C.veu], ["--jt-brilho", C.brilho], ["--jt-fum", C.fumaca], ["--jt-grao", Math.min(1, C.grao * 3.2)]]
        .forEach(([k, v]) => st.style.setProperty(k, v));
      bg.innerHTML = "";
      bg.append(M.el("div", "jt-base"));
      if (C.imagem) {
        let m;
        if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(C.imagem)) { m = M.el("video", "jt-midia"); Object.assign(m, { autoplay: true, muted: true, loop: true, playsInline: true, src: C.imagem }); }
        else { m = M.el("div", "jt-midia"); m.style.backgroundImage = `url("${M.url(C.imagem)}")`; }
        bg.append(m);
      }
      bg.append(M.el("div", "jt-veu" + (C.veuTipo === "radial" ? " radial" : "")));
      if (C.fumaca > 0) {
        const w = M.el("div", "jt-fumaca");
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1360' height='660'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.0032 0.0068' numOctaves='4' seed='5'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 .86 0 0 0 0 .72 1.5 0 0 0 -.62'/></filter><rect width='1360' height='660' filter='url(%23f)'/></svg>`;
        w.style.background = `url("data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E")}") 0 0/100% 100%`;
        bg.append(w);
      }
      bg.append(M.el("div", "jt-glow-a"), M.el("div", "jt-glow-b"));
      // posições calculadas (sequência fixa): o fundo é igual em toda exibição e na exportação
      let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < C.feixes; i++) {
        const f = M.el("i", "jt-feixe"), n = C.feixes;
        f.style.cssText = `left:${Math.round(1920 * (i + .5) / n + (rnd() - .5) * 200)}px;--d:${11 + i * 4}s;--a1:${i % 2 ? 18 : -14}deg;--a2:${i % 2 ? -12 : 20}deg;animation-delay:-${(i * 3.7).toFixed(1)}s`;
        bg.append(f);
      }
      if (C.bokeh > 0) {
        const b = M.el("div", "jt-bokeh");
        for (let i = 0; i < C.bokeh; i++) {
          const s = Math.round(26 + Math.pow(rnd(), 2) * 190), x = Math.round(rnd() * 1960 - 20), y = Math.round(rnd() * 1100 - 20);
          const e = M.el("i");
          e.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;--d:${(18 + rnd() * 22).toFixed(1)}s;--p:${(3 + rnd() * 5).toFixed(1)}s;--dx:${Math.round((rnd() - .5) * 160)}px;--dy:${Math.round(-40 - rnd() * 120)}px;--o1:${(.08 + rnd() * .25).toFixed(2)};--o2:${(.45 + rnd() * .5).toFixed(2)};animation-delay:-${(rnd() * 20).toFixed(1)}s,-${(rnd() * 6).toFixed(1)}s`;
          b.append(e);
        }
        bg.append(b);
      }
      if (C.luzes) {
        const l = M.el("div", "jt-luzes");
        [[46, 330], [46, 420], [46, 510], [46, 600], [46, 690], [46, 780], [1896, 600], [1896, 690]].forEach(([x, y], i) => {
          const e = M.el("i"); e.style.cssText = `left:${x}px;top:${y}px;animation-delay:-${(i * .4).toFixed(1)}s`; l.append(e);
        });
        bg.append(l);
      }
      if (C.grao > 0) bg.append(M.el("div", "jt-grao"));
      if (C.vinheta) bg.append(M.el("div", "jt-vinheta"));
      return {};
    },
    marcaMini(C) { const l = letreiro(C); l.classList.add("mini", "so-sozinho"); return l; },
    transicoes: {
      /** pincelada âmbar que cobre a tela (quem não passa camadas); as telas do Juntos usam a cortina */
      pincel(o, dur, meio) {
        let pin = o.querySelector(".jt-pincel");
        if (!pin) {
          o.insertAdjacentHTML("beforeend", `<svg class="jt-pincel" viewBox="0 0 2600 1080" aria-hidden="true"><filter id="jt-aspero2" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.04" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="46" xChannelSelector="R" yChannelSelector="G"/></filter>
<g filter="url(#jt-aspero2)"><path fill="var(--fundo)" d="M150 -40H2470L2280 1120H-40Z"/><path fill="var(--ambar)" d="M30 -40H150L-40 1120H-160Z"/><path fill="var(--ambar)" d="M2470 -40H2590L2400 1120H2280Z"/><path fill="var(--ambar)" opacity=".55" d="M2380 -40H2408L2218 1120H2190Z"/></g></svg>`);
          pin = o.querySelector(".jt-pincel");
        }
        const d = (dur || 1.2) * 1150;
        const k = vez++ % 2 ? [{ transform: "translateX(1970px) scaleX(-1)" }, { transform: "translateX(-2630px) scaleX(-1)" }] : [{ transform: "translateX(-2650px)" }, { transform: "translateX(1950px)" }];
        M.anima(pin, k, { duration: d, easing: "cubic-bezier(.75,0,.25,1)" });
        M.depois(d / 2000, meio);
      },
      /** clarão de palco (flare) */
      luz(o, dur, meio) { flare(o, Math.max((dur || 1.2) * 1000, 1000) * 1.15, meio, false); },
      /** flare grande do fim da contagem */
      final(o, dur, meio) { flare(o, (dur || 2.8) * 1000, meio, true); }
    }
  });

  /** flare grande com pico em ms definido (fim da contagem: o pico cai no zero) */
  function flareFinal(dur, meio, pico) {
    const st = M.$("stage");
    let o = M.$("m-trans"); if (!o) { o = M.el("div"); o.id = "m-trans"; st.append(o); }
    flare(o, dur * 1000, meio, true, pico);
  }

  M.transicoes.pincel.cortina = true;   // M.sequencia passa as camadas para a tela fazer a cortina
  M.juntos = { letreiro, traco, kicker, repinta, palavras, caber, tempo, flareFinal, filtros, cortina, quando, texto };
})();
