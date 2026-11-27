@echo off
title PaperCraft School Studio
echo Starting PaperCraft School Studio...
echo.
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"
start /b cmd /c "timeout /t 3 /nobreak >nul && start "" http://localhost:5173"
npm.cmd run dev -- --host
pause
