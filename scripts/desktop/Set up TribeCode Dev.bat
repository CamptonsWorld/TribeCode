@echo off
rem Makes the Desktop shortcuts TribeCode Dev (newest work, teal DEV icon) and TribeCode Release
rem (installed app, orange icon), the same way "Set up Lens Dev.bat" does for Lens.
rem See Tools\Setup-TribeCode-Dev.ps1.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Tools\Setup-TribeCode-Dev.ps1" %*
pause
