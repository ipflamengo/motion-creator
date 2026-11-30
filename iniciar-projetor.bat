@echo off
chcp 65001 >nul
title Motion Kit - projetor
cd /d "%~dp0"
where node >nul 2>nul
if not %errorlevel%==0 (
  echo Node.js nao encontrado. Instale o Node.js LTS em https://nodejs.org
  pause
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Instalando o Electron ^(so na primeira vez, uns 100 MB^)...
  call npm install
  if not exist "node_modules\electron\dist\electron.exe" node node_modules\electron\install.js
)
echo Projetor do Motion Kit: escolha os monitores no painel ^(Telas da projecao^).
echo Ctrl+Alt+Shift+H esconde tudo. Feche esta janela para sair.
"node_modules\electron\dist\electron.exe" projetor\main.cjs %*
