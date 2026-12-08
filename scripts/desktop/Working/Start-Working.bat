@echo off
setlocal
title TribeCode WORKING (main, live) - http://localhost:4848
cd /d "%~dp0"
rem Opens in Google Chrome when it is installed, else Microsoft Edge.
set "BROWSER=msedge"
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul && set "BROWSER=chrome"
reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul && set "BROWSER=chrome"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  TribeCode needs Node.js. Opening the download page...
  echo  Install the LTS version, then double-click this file again.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
where git >nul 2>nul
if errorlevel 1 (
  echo.
  echo  TribeCode needs Git. Opening the download page...
  echo  Install it with the default options, then double-click this file again.
  start "" https://git-scm.com/download/win
  pause
  exit /b 1
)

rem WORKING = main, where every merged PR lands (like Lens Dev). No exe to compile:
rem it pulls from GitHub every 20 s and open tabs reload by themselves.
rem It uses its own test tribe in this folder (tribe-data), so your own tribe stays untouched.
if not exist "TribeCode\server\index.js" (
  echo  Downloading TribeCode...
  git clone https://github.com/CamptonsWorld/TribeCode.git TribeCode || (pause & exit /b 1)
)
cd TribeCode
rem An older copy may still point at the retired old repo: always follow CamptonsWorld/TribeCode.
git remote set-url origin https://github.com/CamptonsWorld/TribeCode.git
git fetch --quiet --prune origin
git checkout --quiet -B main origin/main
git branch --quiet --set-upstream-to=origin/main main

set "TRIBE_DIR=%~dp0tribe-data"
rem Let the desktop app's "Working version" switch talk to the app (window buttons, hosting). Only the
rem app's own page gets that by default; this marker file turns it on for :4848 on this computer.
if not exist "%USERPROFILE%\.tribecode" mkdir "%USERPROFILE%\.tribecode"
if not exist "%USERPROFILE%\.tribecode\working-lane" type nul > "%USERPROFILE%\.tribecode\working-lane"
rem Stop anything already on 4848 (an older Working window).
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":4848 .*LISTENING"') do taskkill /F /PID %%p >nul 2>nul
echo.
echo  Working TribeCode: http://localhost:4848   (test tribe: %TRIBE_DIR%)
echo  Keep this window open while you test. Close it to stop.
rem Open it a few seconds after the server starts: in the installed TribeCode window (frameless, like the Release, so
rem no Windows title bar on top). The app is restarted plainly (never with a tribecode:// link, which older builds
rem re-run on every page load) and shows this server because "Open the Working version" is remembered. Without
rem the desktop app it opens in an Edge app window.
set "TC_EXE=%LOCALAPPDATA%\TribeCode\tribecode.exe"
if /i not "%~1"=="--no-window" if exist "%TC_EXE%" start "" /b cmd /c "timeout /t 4 >nul & taskkill /F /IM tribecode.exe >nul 2>nul & timeout /t 1 >nul & start "" "%TC_EXE%""
if /i not "%~1"=="--no-window" if not exist "%TC_EXE%" start "" /b cmd /c "timeout /t 4 >nul && (start %BROWSER% --app=http://localhost:4848 || start http://localhost:4848)"
node scripts\live.js --port 4848 --no-open
echo.
echo  The server stopped. If there is an error above, send it to Claude.
pause
