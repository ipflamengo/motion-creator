@echo off
chcp 65001 >nul
title Motion Kit - controle central
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node tools\servidor.mjs
  if errorlevel 1 pause
) else (
  echo Node.js nao encontrado: abrindo o servidor simples, sem o controle central.
  echo Instale o Node.js LTS em https://nodejs.org para usar saida.html e os botoes do painel.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\servidor.ps1"
)
