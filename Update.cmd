@echo off
cd /d "%~dp0"
python refresh.py
if errorlevel 1 goto fail
where node >nul 2>nul && node agent.js
start "" "BankSense.html"
exit /b
:fail
echo Refresh failed. Check your connection and Python installation. Open BankSense.html for the saved version.
pause
