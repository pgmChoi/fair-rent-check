@echo off
chcp 65001 >nul
cd /d "%~dp0.."
python scripts\fetch_map_data.py
echo.
pause
