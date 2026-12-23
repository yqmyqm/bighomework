@echo off
cd /d "%~dp0"
set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
"%PY%" -c "import engine,flask" 2>nul
if errorlevel 1 (
 python -m venv .venv || goto fail
 ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto fail
 set "PY=.venv\Scripts\python.exe"
)
powershell.exe -NoProfile -Command "$v=[Environment]::GetEnvironmentVariable('DEEPSEEK_API_KEY','User'); if($v){$env:DEEPSEEK_API_KEY=$v}; & $env:PY -X utf8 app.py"
:fail
pause
