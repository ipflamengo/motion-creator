/* =====================================================================
   FUNDO EM LOOP (Holyrics) — usado por fundo-letras.html e fundo-pausa.html
   - fecha(L): ajusta a duração de cada animação infinita para que o ciclo
     caiba um número inteiro de vezes em L segundos. Assim o quadro em L é
     igual ao quadro em 0 e o vídeo exportado com --duracao L repete sem pulo.
     Cada ciclo muda só o necessário (ex.: 7 s → 7,06 s com loop de 120 s).
   - veuCentro(bg, forca): escurece o meio da tela, onde entram as letras.
   ===================================================================== */
(function () {
  "use strict";
  function fecha(L) {
    if (!(L > 0) || !document.getAnimations) return;
    document.getAnimations().forEach(a => {
      const ef = a.effect;
      if (!ef || !ef.getTiming || !ef.updateTiming) return;
      const t = ef.getTiming();
      if (t.iterations !== Infinity) return;
      const dur = typeof t.duration === "number" ? t.duration : ef.getComputedTiming().duration;
      if (!(dur > 0)) return;
      const alt = /alternate/.test(t.direction) ? 2 : 1;        // ida e volta = ciclo de 2 durações
      const n = Math.max(1, Math.round(L * 1000 / (dur * alt)));
      ef.updateTiming({ duration: L * 1000 / n / alt });
    });
  }
  function veuCentro(bg, forca) {
    if (!bg || !(forca > 0)) return;
    const v = M.el("div", "fl-veu-centro");
    v.style.opacity = Math.min(1, forca);
    const ref = bg.querySelector(".jt-grao") || bg.querySelector(".jt-vinheta");
    bg.insertBefore(v, ref || null);
  }
  window.fundoLoop = { fecha, veuCentro };
})();
