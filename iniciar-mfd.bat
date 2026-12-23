@echo off
chcp 65001 >nul
REM Sobe a ponte e abre o MFD em tela cheia no segundo monitor.
REM POS=auto acha sozinho o primeiro monitor que nao e o principal (o Arzopa).
REM Para fixar, troque por x,y em pixels da area de trabalho, ex.: set POS=1920,0
set POS=auto
cd /d "%~dp0"

if /i "%POS%"=="auto" (
  for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $s = [System.Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1; if ($s) { '{0},{1}' -f ($s.Bounds.X + 50), ($s.Bounds.Y + 50) } else { '0,0' }"`) do set POS=%%P
)
echo Abrindo o MFD na posicao %POS%

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERRO] Node.js nao encontrado.
  echo Instale a versao LTS em https://nodejs.org ^(opcoes padrao^), feche esta janela e rode de novo.
  echo.
  pause
  exit /b 1
)

REM DEV_MODE definido (ex.: set DEV_MODE=1): usa dados simulados, sem jogo e sem config.local.json.
if defined DEV_MODE (
  echo [DEV_MODE] Dados simulados: nao precisa do jogo nem da passphrase.
  goto :deps
)
if not exist "config.local.json" (
  echo.
  echo [ERRO] Falta o arquivo config.local.json com a passphrase do jogo.
  echo Crie o arquivo nesta pasta com o conteudo:
  echo   { "passphrase": "sua-passphrase-aqui" }
  echo.
  pause
  exit /b 1
)

:deps
if not exist "node_modules\heroicons" (
  echo Instalando dependencias ^(primeira vez ou apos atualizar^)...
  call npm install
  if errorlevel 1 (
    echo [ERRO] npm install falhou. Veja a mensagem acima.
    pause
    exit /b 1
  )
)

start "SC MFD bridge" cmd /k node server\index.js
timeout /t 2 >nul

set URL=http://127.0.0.1:8742
REM Perfil proprio do MFD: guarda a permissao de listar monitores e o ultimo monitor escolhido.
set PROFILE=%LOCALAPPDATA%\sc-mfd-browser
set FLAGS=--app=%URL% --window-position=%POS% --window-size=1280,720 --no-first-run --user-data-dir="%PROFILE%"
set CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe
if not exist "%CHROME%" set CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe
if exist "%CHROME%" (
  start "" "%CHROME%" %FLAGS%
) else (
  start "" msedge %FLAGS%
)
