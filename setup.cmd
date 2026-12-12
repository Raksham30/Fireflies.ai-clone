@echo off
setlocal
cd /d "%~dp0backend"
if not exist .venv\Scripts\python.exe (
  py -3.12 -m venv .venv || python -m venv .venv || exit /b 1
)
set "PY=.venv\Scripts\python.exe"
"%PY%" -m pip install -r requirements.txt || exit /b 1
if not exist .env copy .env.example .env >nul
"%PY%" -m app.setup_db || exit /b 1
"%PY%" -m unittest -v || exit /b 1
echo Database ready.
