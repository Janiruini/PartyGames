@echo off
chcp 65001 >nul
title Krawallkiste
cd /d "%~dp0"
start "" /b cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:5151"
dotnet run
pause
