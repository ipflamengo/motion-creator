/* Manifesto do projeto: lido pelo painel.html para montar abas e listas de cenas. */
window.PROJETO = {
  id: "culto-domingo",
  nome: "Culto de domingo — IPF",
  tema: "ipf",
  telas: [
    { arq: "antes-do-culto.html", nome: "Antes do culto", previaParams: "min=5" },
    { arq: "final-do-culto.html", nome: "Final do culto", previa: 9 },
    { arq: "terco-inferior.html", nome: "Terço inferior", previaParams: "mostrarFundo=1", sobreposicao: true }
  ],
  cenas: [
    { arq: "cena-celulares.html", nome: "Silencie o celular" },
    { arq: "cena-oracao.html", nome: "Momento de oração" },
    { arq: "cena-versiculo.html", nome: "Versículo" },
    { arq: "cena-aviso.html", nome: "Aviso livre" }
  ]
};
