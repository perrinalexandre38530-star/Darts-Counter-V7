@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python "%~dp0tools\mss-ai-video-studio\install_wan.py" %*
) else (
  py -3 "%~dp0tools\mss-ai-video-studio\install_wan.py" %*
)
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
