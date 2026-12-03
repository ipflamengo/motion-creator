/* =====================================================================
   TEMA IPF — fundo assinatura, logo, transição "faixa" e campos globais.
   Requer: core/motion.js e temas/ipf/marca.js carregados antes.
   ===================================================================== */
(function () {
  const MK = window.MARCA_IPF;

  /** logo completo (cruz + folha) como SVG inline: anima partes separadas */
  function logo(cls) {
    const s = M.svg("svg", { class: "ipf-logo " + (cls || ""), viewBox: "0 0 176 212", role: "img", "aria-label": "Igreja Presbiteriana no Flamengo" });
    s.append(M.svg("path", { class: "cruz", fill: "var(--osso)", d: MK.cruz }), M.svg("path", { class: "folha", fill: "var(--broto)", d: MK.folha }));
    return s;
  }
  function folha(cls) {
    const s = M.svg("svg", { class: cls || "", viewBox: "71.47 98.34 76.07 113.22", "aria-hidden": "true" });
    s.append(M.svg("path", { fill: "var(--broto)", d: MK.folha }));
    return s;
  }

  /** arte geométrica: quadrados girando, anel tracejado, núcleo, órbita e anel de progresso */
  function arte() {
    const s = M.svg("svg", { class: "ipf-arte", viewBox: "-450 -450 900 900", "aria-hidden": "true" });
    s.innerHTML = `
      <g class="q1"><rect x="-280" y="-280" width="560" height="560" fill="none" stroke="var(--azul)" stroke-width="5"/></g>
      <g class="q2"><rect x="-200" y="-200" width="400" height="400" fill="none" stroke="var(--broto)" stroke-width="4"/></g>
      <circle class="anel" r="410" fill="none" stroke="var(--azul)" stroke-width="5" stroke-dasharray="6 22"/>
      <circle class="progresso" r="410" fill="none" stroke="var(--broto)" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" opacity="0"/>
      <circle class="nucleo" r="120" fill="var(--azul)"/>
      <g class="orbita"><rect x="-14" y="-424" width="28" height="28" fill="var(--broto)"/><rect x="-14" y="396" width="28" height="28" fill="var(--azul)"/></g>
      <rect class="flut a" x="-440" y="-300" width="60" height="60" fill="var(--azul)"/>
      <rect class="flut b" x="380" y="180" width="36" height="36" fill="var(--broto)"/>
      <rect class="flut c" x="300" y="-380" width="48" height="48" fill="var(--azul)"/>`;
    return s;
  }

  /* ---------- faixa como linha de corte ("cortina") ----------
     A faixa verde (com a borda azul atrás) atravessa a tela e É o corte: à frente dela fica o
     conteúdo antigo, atrás dela já aparece o novo. Cada camada recebe um recorte (clip-path) que
     acompanha a faixa quadro a quadro, por um único valor animado (--ipf-c = posição da faixa no
     palco): faixa e corte nunca se descolam, também na exportação ?render=1. O fundo, a arte e a
     faixa do rodapé continuam na tela: nada "apaga". Mesma inclinação (12°) e curva da faixa antiga. */
  const CURVA = [.75, 0, .25, 1], INCL = 114.8, LARG = 340, BORDA = 60, MARGEM = 420, BORRAO = 14;
  const bz = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  function progresso(t) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 32; i++) { const u = (lo + hi) / 2; if (bz(CURVA[0], CURVA[2], u) < t) lo = u; else hi = u; }
    return bz(CURVA[1], CURVA[3], (lo + hi) / 2);
  }
  function instanteDe(p) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 32; i++) { const m = (lo + hi) / 2; if (progresso(m) < p) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const extremos = dir => dir > 0 ? [-MARGEM, 1920 + MARGEM] : [1920 + MARGEM, -MARGEM];
  /** segundos até a faixa passar pelo x do palco (na altura do meio da tela) */
  function quando(x, dur, dir) {
    const [c0, c1] = extremos(dir || 1);
    return instanteDe(Math.min(1, Math.max(0, (x - c0) / (c1 - c0)))) * (dur || 1.2);
  }
  let registrado = false;
  function registra() {
    if (registrado) return; registrado = true;
    try { CSS.registerProperty({ name: "--ipf-c", syntax: "<number>", inherits: true, initialValue: "0" }); } catch (e) {}
    try { CSS.registerProperty({ name: "--ipf-v", syntax: "<number>", inherits: true, initialValue: "0" }); } catch (e) {}
  }
  const em = k => `calc(var(--ipf-c) * 1px + ${k.toFixed(1)}px)`;
  function poligono(lado, dir, ox, oy) {
    const Y0 = -400, Y1 = 1480, a = dir * INCL * (1 - Y0 / 540) - ox, b = dir * INCL * (1 - Y1 / 540) - ox;
    const atras = (lado === "novo") === (dir > 0);       // o novo fica atrás da faixa
    const y0 = (Y0 - oy) + "px", y1 = (Y1 - oy) + "px";
    return atras ? `polygon(${-4000 - ox}px ${y0},${em(a)} ${y0},${em(b)} ${y1},${-4000 - ox}px ${y1})`
                 : `polygon(${em(a)} ${y0},${6000 - ox}px ${y0},${6000 - ox}px ${y1},${em(b)} ${y1})`;
  }
  function noPalco(el) {
    const st = M.$("stage"); let x = 0, y = 0, e = el;
    while (e && e !== st) { x += e.offsetLeft || 0; y += e.offsetTop || 0; e = e.offsetParent; }
    return [x, y];
  }
  /** cortina({ dur, dir, camadas: [{ el, lado: "velho"|"novo" }], passos: [[x, fn]], fim })
      passos: fn roda quando a faixa passa pelo x do palco e recebe { recorta } para trocar uma
      camada de lado no meio do caminho. dir: 1 = esquerda→direita (padrão), -1 = ao contrário. */
  function cortina(o) {
    registra();
    const st = M.$("stage");
    let tr = M.$("m-trans"); if (!tr) { tr = M.el("div"); tr.id = "m-trans"; st.append(tr); }
    const dur = o.dur || 1.2, D = dur * 1000, dir = o.dir || 1;
    const [c0, c1] = extremos(dir);
    let f = tr.querySelector(".ipf-corte");
    if (!f) { f = M.el("div", "ipf-corte"); f.append(M.el("i", "b"), M.el("i", "a")); tr.append(f); }
    f.style.transform = `translateX(${em(-(BORDA + LARG / 2))}) skewX(-12deg)` + (dir < 0 ? " scaleX(-1)" : "");
    f.style.opacity = 1;
    const anim = M.anima(st, [{ "--ipf-c": c0 }, { "--ipf-c": c1 }], { duration: D, easing: `cubic-bezier(${CURVA.join(",")})`, fill: "forwards" });
    /* desfoque de movimento: segue a velocidade real da faixa (derivada da curva), pico de BORRAO px */
    const vel = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20, h = .01; vel.push((progresso(Math.min(1, t + h)) - progresso(Math.max(0, t - h))) / (Math.min(1, t + h) - Math.max(0, t - h))); }
    const vmax = Math.max.apply(null, vel);
    const borrao = M.anima(st, vel.map((v, i) => ({ "--ipf-v": +(BORRAO * v / vmax).toFixed(2), offset: i / 20 })), { duration: D, easing: "linear", fill: "forwards" });
    f.style.filter = "blur(calc(var(--ipf-v) * 1px))";
    const usados = new Set();
    const recorta = (el, ld) => { if (!el) return; const [ox, oy] = noPalco(el); el.style.clipPath = poligono(ld, dir, ox, oy); usados.add(el); };
    (o.camadas || []).forEach(k => recorta(k.el, k.lado));
    (o.passos || []).forEach(([x, fn]) => M.depois(quando(x, dur, dir), () => fn({ recorta, dir })));
    M.depois(dur, () => {
      o.fim && o.fim(dir);
      usados.forEach(el => { el.style.clipPath = ""; });
      f.style.opacity = 0; anim.cancel(); borrao.cancel();
    });
    return dir;
  }

  M.tema({
    id: "ipf",
    nome: "IPF — Igreja Presbiteriana no Flamengo",
    campos: {
      "Fundo": {
        imagem: { tipo: "texto", padrao: "", rotulo: "Foto ou vídeo de fundo", ajuda: "arquivo na pasta do projeto, ex.: assets/fundo.jpg ou assets/loop.mp4" },
        opacidadeImagem: { tipo: "numero", padrao: .35, rotulo: "Opacidade da foto", min: 0, max: 1, passo: .05 },
        desfoque: { tipo: "numero", padrao: 0, rotulo: "Desfoque da foto (px)", min: 0, max: 30 },
        posicaoImagem: { tipo: "texto", padrao: "center", rotulo: "Enquadramento", ajuda: "center · right center · 70% 30%" },
        intensidade: { tipo: "numero", padrao: 1, rotulo: "Intensidade dos efeitos", min: 0, max: 1.5, passo: .1, ajuda: "0 = fundo calmo, 1 = padrão" },
        particulas: { tipo: "numero", padrao: 10, rotulo: "Quadrados subindo", min: 0, max: 30 },
        arte: { tipo: "bool", padrao: true, rotulo: "Arte geométrica à direita" },
        marcaDagua: { tipo: "bool", padrao: true, rotulo: "Folha em marca d'água" },
        faixa: { tipo: "bool", padrao: true, rotulo: "Faixa da marca no rodapé" }
      },
      "Cores": {
        corDestaque: { tipo: "cor", padrao: "", rotulo: "Cor de destaque", placeholder: "#5FBF63" },
        corFundo: { tipo: "cor", padrao: "", rotulo: "Cor de fundo", placeholder: "#012A45" }
      }
    },
    aplicar(C, st) {
      const s = document.documentElement.style;
      if (C.corDestaque) s.setProperty("--broto", C.corDestaque);
      if (C.corFundo) s.setProperty("--noite", C.corFundo);
      st.style.setProperty("--int", C.leve ? Math.min(C.intensidade, .6) : C.intensidade);
      // faixa da marca (também nas cenas abertas sozinhas)
      if (C.faixa && !M.embed && !document.documentElement.classList.contains("transparente")) st.append(M.el("div", "ipf-faixa"));
    },
    fundo(C, bg) {
      const leve = C.leve, int = C.intensidade;
      bg.innerHTML = "";
      bg.append(M.el("div", "bg-base"));
      if (C.imagem) {
        let m;
        if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(C.imagem)) { m = M.el("video", "bg-foto"); Object.assign(m, { autoplay: true, muted: true, loop: true, playsInline: true, src: C.imagem }); m.style.objectFit = "cover"; m.style.width = m.style.height = "100%"; }
        else { m = M.el("div", "bg-foto"); m.style.backgroundImage = `url("${M.url(C.imagem)}")`; }
        m.style.setProperty("--foto-op", C.opacidadeImagem); m.style.setProperty("--foto-blur", C.desfoque + "px"); m.style.setProperty("--foto-pos", C.posicaoImagem);
        bg.append(m);
      }
      bg.append(M.el("div", "bg-veu"));
      if (C.marcaDagua) bg.append(folha("bg-marca"));
      if (int > 0) bg.append(M.el("div", "bg-pontos"));
      if (int > 0 && !leve) bg.append(M.el("div", "bg-luz"));
      // partículas determinísticas (sem Math.random: igual em toda exibição e no render)
      const n = Math.round((leve ? Math.min(C.particulas, 5) : C.particulas) * Math.min(int, 1.5));
      if (n > 0) {
        const p = M.el("div", "bg-part");
        for (let i = 0; i < n; i++) {
          const e = M.el("i"), z = 10 + (i * 7) % 26, perto = z > 24;
          e.style.cssText = `left:${(i * 163 + 80) % 1880}px;width:${z}px;height:${z}px;background:${i % 3 ? "var(--azul)" : "var(--broto)"};opacity:${perto ? .9 : .55};animation-duration:${(14 + (i * 5) % 13) / (C.velocidade || 1)}s;animation-delay:-${(i * 3) % 14}s`;
          p.append(e);
        }
        bg.append(p);
      }
      if (int > 0 && !leve) {
        [["left:0;top:60px;width:360px;height:6px;background:var(--azul)", 9, 0],
         ["left:0;top:1030px;width:240px;height:4px;background:var(--broto)", 14, -5]].forEach(([css, d, dl]) => {
          const b = M.el("i", "ipf-barra"); b.style.cssText = css + `;animation-duration:${d / (C.velocidade || 1)}s;animation-delay:${dl}s`; bg.append(b);
        });
        const v = M.el("i", "ipf-barra v"); v.style.cssText = `left:1860px;top:0;width:6px;height:300px;background:var(--azul);animation-duration:${11 / (C.velocidade || 1)}s`; bg.append(v);
        [[1090, 130, 0], [1790, 230, -1.5], [1720, 900, -3], [1010, 880, -4.5]].forEach(([x, y, d]) => {
          const e = M.el("i", "ipf-plus"); e.style.cssText = `left:${x}px;top:${y}px;animation-delay:${d}s`; bg.append(e);
        });
      }
      let a = null;
      if (C.arte) { a = arte(); bg.append(a); }
      bg.append(M.el("div", "bg-vinheta"));
      return { arte: a, progresso: a && a.querySelector(".progresso") };
    },
    marcaMini() { const l = logo("mini so-sozinho"); return l; },
    transicoes: {
      /** pincelada da marca: faixa broto na frente, painel noite com borda azul */
      faixa(o, dur, meio) {
        let a = o.querySelector(".ipf-faixa-t.a"), b = o.querySelector(".ipf-faixa-t.b");
        if (!a) { a = M.el("div", "ipf-faixa-t a"); b = M.el("div", "ipf-faixa-t b"); o.append(a, b); }
        const kf = [{ transform: "translateX(-140%) skewX(-12deg)" }, { transform: "translateX(140%) skewX(-12deg)" }];
        const D = dur * 1000;
        M.anima(a, kf, { duration: D, easing: "cubic-bezier(.75,0,.25,1)" });
        M.anima(b, kf, { duration: D, delay: 45, easing: "cubic-bezier(.75,0,.25,1)" });
        M.depois(dur / 2 + .03, meio);
      }
    }
  });
  /* telas que passam as camadas (M.sequencia com cortina, ou M.ipf.cortina direto) usam a faixa como corte */
  M.transicoes.faixa.cortina = true;

  M.ipf = { logo, folha, arte, cortina, quando };
})();
