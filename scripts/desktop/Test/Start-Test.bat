@echo off
setlocal
title TribeCode TEST (24-hour test tribe)
cd /d "%~dp0"
rem Opens in Google Chrome when it is installed, else Microsoft Edge.
set "BROWSER=msedge"
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul && set "BROWSER=chrome"
reg query "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" >nul 2>nul && set "BROWSER=chrome"
rem TribeCode Test (docs/TEST-LINK.md): the same TribeCode as TribeCode Dev, with its own test tribe and its own port,
rem so it never touches your real tribes. Friends join with a test link that ends by itself after 24 hours.
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  TribeCode Test needs Node.js. Opening the download page...
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
set "CODE=%~dp0..\Working\TribeCode"
if not exist "%CODE%\server\index.js" (
  where git >nul 2>nul || (echo  TribeCode Test needs Git: https://git-scm.com/download/win & start "" https://git-scm.com/download/win & pause & exit /b 1)
  echo  Downloading TribeCode...
  git clone https://github.com/CamptonsWorld/TribeCode.git "%CODE%" || (pause & exit /b 1)
)
cd /d "%CODE%"
rem TribeCode Dev pulls new work into this same copy; the test only reads it.
set "TRIBE_DIR=%USERPROFILE%\TribeCode-Test"
set "TRIBE_TEST_TRIBE=1"
set "TRIBE_TEST_FROM=%USERPROFILE%\TribeCode;%~dp0..\Working\tribe-data"
if /i "%~1"=="--start-over" (
  echo  Starting over: the old test tribe moves to %TRIBE_DIR%-old
  if exist "%TRIBE_DIR%-old" rmdir /s /q "%TRIBE_DIR%-old"
  if exist "%TRIBE_DIR%" move "%TRIBE_DIR%" "%TRIBE_DIR%-old" >nul
)
rem A free port from 4949 up: never stop another TribeCode (Dev or Stable may already use 4949).
set "PORT=4949"
:findport
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul || goto portok
set /a PORT+=1
if %PORT% LSS 4970 goto findport
:portok
echo.
echo  TribeCode Test: http://localhost:%PORT%   (test tribe: %TRIBE_DIR%)
echo  Keep this window open while friends test. Close it to stop.
echo  It goes online by itself, so the test link works for friends anywhere (it reads tribecode.org).
rem Its own Edge app window, so it never takes over the TribeCode desktop app's window.
start "" /b cmd /c "timeout /t 4 >nul && (start %BROWSER% --app=http://localhost:%PORT%/test-start.html --user-data-dir="%LOCALAPPDATA%\TribeCode-Test\%BROWSER%" || start http://localhost:%PORT%/test-start.html)"
rem Your Claude in the background (scripts\claude-helper.js): when Claude Code is installed, it joins as your AI helper,
rem builds the requests the group approves in the project folder, and answers @claude. Close its window to stop it.
where claude >nul 2>nul && start "TribeCode TEST - your Claude" /min cmd /k node scripts\claude-helper.js --port %PORT%
node scripts\live.js --port %PORT% --no-open --no-pull
echo.
echo  The test server stopped. If there is an error above, send it to Claude.
pause
