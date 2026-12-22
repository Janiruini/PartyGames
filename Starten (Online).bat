@echo off
chcp 65001 >nul
title Krawallkiste online
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles(x86)%\cloudflared;%ProgramFiles%\cloudflared"
start "" /b cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:5151"
dotnet run -- --online
pause
