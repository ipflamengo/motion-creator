/* Manifesto do projeto: lido pelo painel.html para montar abas e listas de cenas.
   Importado de "Juntos 2026" (show de adoração e gratidão, 04/12/2026) e adaptado ao Motion Kit. */
window.PROJETO = {
  id: "juntos-2026",
  nome: "Juntos 2026 — Carla Cipriano",
  tema: "juntos-2026",
  telas: [
    { arq: "antes-do-evento.html", nome: "Antes do evento", previaParams: "minutos=5" },
    { arq: "final-do-evento.html", nome: "Final do evento" },
    { arq: "terco-inferior.html", nome: "Terço inferior", previaParams: "mostrarFundo=1", sobreposicao: true },
    { arq: "fundo-letras.html", nome: "Fundo das letras (loop do Holyrics)", previa: 37 },
    { arq: "fundo-pausa.html", nome: "Fundo sem letra (loop do Holyrics)", previa: 37 }
  ],
  cenas: [
    { arq: "cena-celulares.html", nome: "Silencie o celular" },
    { arq: "cena-redes.html", nome: "Siga nas redes" },
    { arq: "cena-versiculo.html", nome: "Versículo" },
    { arq: "cena-aviso.html", nome: "Aviso livre" }
  ]
};
