@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo =============================================
echo   KD Character Studio - Installer (Windows)
echo =============================================

where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python 3.11+ not found in PATH.
    echo Download from https://www.python.org/downloads/ and check "Add Python to PATH".
    pause
    exit /b 1
)

if not exist ".env" (
    if exist ".env.example" (
        copy /Y ".env.example" ".env" >nul
        echo [INFO] Created .env from .env.example. Add your GOOGLE_API_KEY / GEMINI_API_KEY inside .env.
    )
)

if not exist ".venv" (
    echo [INFO] Creating virtual environment .venv...
    python -m venv .venv
)

echo [INFO] Installing dependencies...
.venv\Scripts\python.exe -m pip install --upgrade pip --quiet
.venv\Scripts\python.exe -m pip install -e . --quiet
if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
)

if not exist "workspace\raw" mkdir "workspace\raw"
if not exist "workspace\processed" mkdir "workspace\processed"
if not exist "workspace\thumbs" mkdir "workspace\thumbs"
if not exist "workspace\outputs" mkdir "workspace\outputs"
if not exist "workspace\exports" mkdir "workspace\exports"

echo.
echo [OK] Installation complete!
echo [OK] Launching KD Character Studio at http://127.0.0.1:8000
start "" http://127.0.0.1:8000
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
pause
