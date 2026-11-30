@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 8000번 포트를 쓰고 있는 이전 서버를 정리하는 중...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kill_port.ps1"
start "fair-rent-server" cmd /k python -m uvicorn api.main:app --port 8000
