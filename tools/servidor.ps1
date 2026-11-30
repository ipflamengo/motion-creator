# =====================================================================
# MOTION KIT — servidor local (sem instalar nada: usa o PowerShell do Windows)
# Serve a pasta do kit em http://localhost:8080/ para programas que não
# abrem arquivos file:/// (ex.: item URL do Holyrics).
# Uso: dê dois cliques em "iniciar-servidor.bat" na raiz do kit.
# Deixe a janela aberta durante o culto; feche para parar.
# =====================================================================
param([int]$Porta = 8080)
$ErrorActionPreference = "Stop"
$raiz = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

$tipos = @{
  ".html" = "text/html; charset=utf-8"; ".htm" = "text/html; charset=utf-8"
  ".js" = "text/javascript; charset=utf-8"; ".mjs" = "text/javascript; charset=utf-8"
  ".css" = "text/css; charset=utf-8"; ".json" = "application/json; charset=utf-8"
  ".svg" = "image/svg+xml"; ".png" = "image/png"; ".jpg" = "image/jpeg"; ".jpeg" = "image/jpeg"
  ".gif" = "image/gif"; ".webp" = "image/webp"; ".ico" = "image/x-icon"
  ".woff2" = "font/woff2"; ".woff" = "font/woff"; ".ttf" = "font/ttf"
  ".mp4" = "video/mp4"; ".webm" = "video/webm"; ".mov" = "video/quicktime"; ".mp3" = "audio/mpeg"
  ".md" = "text/plain; charset=utf-8"; ".txt" = "text/plain; charset=utf-8"
}

$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Porta/")
try { $l.Start() } catch {
  Write-Host "Não consegui abrir a porta $Porta. Talvez o servidor já esteja aberto em outra janela." -ForegroundColor Red
  Read-Host "Enter para sair"; exit 1
}
Write-Host ""
Write-Host "  Motion Kit rodando em http://localhost:$Porta/" -ForegroundColor Green
Write-Host "  Painel: http://localhost:$Porta/painel.html"
Write-Host "  Deixe esta janela aberta. Feche para parar."
Write-Host ""
Start-Process "http://localhost:$Porta/painel.html"

while ($l.IsListening) {
  try { $ctx = $l.GetContext() } catch { break }
  $res = $ctx.Response
  try {
    $rel = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart("/")
    if ($rel -eq "") { $rel = "painel.html" }
    $arq = [System.IO.Path]::GetFullPath((Join-Path $raiz $rel))
    if (-not $arq.StartsWith($raiz, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $arq -PathType Leaf)) {
      $res.StatusCode = 404
      $b = [System.Text.Encoding]::UTF8.GetBytes("404 - não encontrado: $rel")
      $res.OutputStream.Write($b, 0, $b.Length)
    } else {
      $ext = [System.IO.Path]::GetExtension($arq).ToLower()
      $res.ContentType = if ($tipos.ContainsKey($ext)) { $tipos[$ext] } else { "application/octet-stream" }
      $res.Headers.Add("Cache-Control", "no-cache")
      $res.Headers.Add("Access-Control-Allow-Origin", "*")
      $bytes = [System.IO.File]::ReadAllBytes($arq)
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
  } catch {
    try { $res.StatusCode = 500 } catch {}
  } finally {
    try { $res.OutputStream.Close() } catch {}
  }
}
