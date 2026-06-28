@echo off
title Detener Descargador YouTube
cd /d "%~dp0"

set FOUND=0

for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3847" ^| findstr "LISTENING"') do (
    echo Cerrando proceso en puerto 3847 ^(PID %%a^)...
    taskkill /PID %%a /F >nul 2>&1
    set FOUND=1
)

if "%FOUND%"=="0" (
    echo No hay ningun descargador en ejecucion en el puerto 3847.
) else (
    echo Descargador detenido.
)

echo.
pause
