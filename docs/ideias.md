# Ideias para depois

Lista de melhorias combinadas que ainda não entraram. Ao começar uma, mova para um documento próprio ou apague daqui.

## Controle pelo celular ou tablet (rede local)

Pedido do Lucas em 30/11/2026, para pensar no futuro.

- Abrir a mesa de controle (`painel.html`) num celular/tablet na rede da igreja e disparar os motions sem estar numa das estações do Aster.
- O servidor hoje escuta só em `localhost`. Precisaria de uma opção para escutar na rede (ex.: `node tools/servidor.mjs --rede`), mostrar o endereço (`http://192.168.x.x:8080/painel.html`) e talvez um QR code na janela do servidor.
- Pensar em proteção mínima (um PIN simples) para ninguém na rede disparar por engano.
- Uma versão compacta do painel para tela pequena: só o roteiro e os botões Projeção / Live / Tirar.
