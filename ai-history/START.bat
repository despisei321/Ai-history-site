@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Хронос — http://127.0.0.1:8742/
where py >nul 2>nul
if %errorlevel%==0 (
    py -3 -m http.server 8742 --bind 127.0.0.1
) else (
    python -m http.server 8742 --bind 127.0.0.1
)
pause
