@echo off
setlocal
title TribeCode session link
rem Session links (docs/SESSION-LINKS.md): drag a project folder onto this file (or run it with the folder) and friends
rem join that folder as a live session. The folder IS the app; SESSION.md grows in it. Close this window to stop.
where node >nul 2>nul || (echo  TribeCode needs Node.js: https://nodejs.org/en/download & start "" https://nodejs.org/en/download & pause & exit /b 1)
set "CODE=%~dp0code"
if not exist "%CODE%\scripts\session-link.js" set "CODE=%~dp0..\..\.."
set "FOLDER=%~1"
if "%FOLDER%"=="" set /p "FOLDER=Folder to share (drag it here and press Enter): "
node "%CODE%\scripts\session-link.js" start "%FOLDER%"
pause
