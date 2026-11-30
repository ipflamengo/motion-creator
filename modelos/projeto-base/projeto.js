/* Manifesto do projeto (lido pelo painel.html).
   1. Copie a pasta modelos/projeto-base para projetos/<novo-id>
   2. Ajuste id/nome abaixo e registre o projeto em projetos/index.js
   Em "telas", use sobreposicao: true para telas que entram POR CIMA da cena do OBS
   (terço inferior): o controle central liga a fonte em vez de trocar de cena. */
window.PROJETO = {
  id: "projeto-base",
  nome: "Projeto base (modelo)",
  tema: "ipf",
  telas: [{ arq: "tela-exemplo.html", nome: "Tela exemplo" }],
  cenas: [{ arq: "cena-exemplo.html", nome: "Cena exemplo" }]
};
