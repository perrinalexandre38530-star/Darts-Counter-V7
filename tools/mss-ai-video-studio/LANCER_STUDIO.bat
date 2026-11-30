@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  python interface.py
) else (
  py -3 interface.py
)
if errorlevel 1 pause
