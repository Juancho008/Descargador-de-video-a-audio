@echo off
title Descargador YouTube
cd /d "%~dp0"

if not exist "node_modules\" (
    echo Instalando dependencias por primera vez...
    call npm install
    if errorlevel 1 (
        echo Error al instalar. Asegurate de tener Node.js instalado.
        pause
        exit /b 1
    )
)

echo.
netstat -ano | findstr ":3847" | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo El descargador ya esta en ejecucion.
    echo Abriendo navegador...
    start http://localhost:3847
    echo.
    pause
    exit /b 0
)

echo Iniciando descargador...
echo.
start http://localhost:3847
node server.js

pause
