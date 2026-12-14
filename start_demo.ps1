<#
.SYNOPSIS
  SolarMind Studio - one-click startup for Windows (judge-friendly, zero config).

.DESCRIPTION
  Automatically:
    1. Detect a usable Python (>= 3.10)
    2. Optionally create backend\.venv and install backend/requirements.txt
    3. Copy .env from .env.example if missing
    4. Run npm install in frontend/ if node_modules is missing
    5. Launch FastAPI backend on :8000 and Next.js frontend on :3000

.PARAMETER PythonPath
  Optional explicit path to python.exe. Skips auto-detection when provided.

.PARAMETER ForceRestart
  If set, kill any process occupying port 8000 / 3000 before starting.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\start_demo.ps1
  powershell -ExecutionPolicy Bypass -File .\start_demo.ps1 -ForceRestart
  powershell -ExecutionPolicy Bypass -File .\start_demo.ps1 -PythonPath "C:\Python311\python.exe"
#>

param(
  [string]$PythonPath = "",
  [switch]$ForceRestart
)

$OutputEncoding = [System.Text.Encoding]::ASCII
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ErrorActionPreference = "Stop"
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
$BACKEND = Join-Path $ROOT "backend"
$FRONTEND = Join-Path $ROOT "frontend"
$VENV_PY = Join-Path $BACKEND ".venv\Scripts\python.exe"

function Write-Step([string]$msg) {
    Write-Host "[SolarMind] $msg" -ForegroundColor Cyan
}
function Write-Ok([string]$msg) {
    Write-Host "  [ok] $msg" -ForegroundColor Green
}
function Write-Warn([string]$msg) {
    Write-Host "  [warn] $msg" -ForegroundColor Yellow
}
function Die([string]$msg) {
    Write-Host "  [error] $msg" -ForegroundColor Red
    exit 1
}

function Test-PortInUse([int]$port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Stop-Port([int]$port) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        try {
            Write-Warn "killing PID $($c.OwningProcess) on port $port"
            taskkill /F /PID $c.OwningProcess 2>&1 | Out-Null
        } catch {}
    }
}

function Test-PythonVersion([string]$py) {
    try {
        $v = & $py -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')" 2>$null
        if (-not $v) { return $null }
        $parts = $v.Trim().Split('.')
        $maj = [int]$parts[0]; $min = [int]$parts[1]
        if ($maj -gt 3 -or ($maj -eq 3 -and $min -ge 10)) {
            return $v.Trim()
        }
        return "TOO_OLD"
    } catch {
        return $null
    }
}

function Test-HasFastapi([string]$py) {
    try {
        & $py -c "import fastapi, uvicorn, pydantic_settings, sse_starlette, PIL" 2>$null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

# ---------------- 1. ForceRestart cleanup ----------------
Write-Step "step 1/5 - port cleanup"
if ($ForceRestart) {
    Stop-Port 8000
    Stop-Port 3000
    Write-Ok "force restart: old processes on 8000/3000 cleared"
} else {
    if (Test-PortInUse 8000) { Write-Warn "port 8000 already in use (use -ForceRestart to override)" }
    if (Test-PortInUse 3000) { Write-Warn "port 3000 already in use (use -ForceRestart to override)" }
}

# ---------------- 2. Detect Python ----------------
Write-Step "step 2/5 - detect Python (>=3.10)"

$chosenPy = ""

if ($PythonPath -ne "") {
    if (-not (Test-Path $PythonPath)) { Die "-PythonPath not found: $PythonPath" }
    $ver = Test-PythonVersion $PythonPath
    if (-not $ver -or $ver -eq "TOO_OLD") { Die "-PythonPath version must be >= 3.10" }
    $chosenPy = $PythonPath
    Write-Ok "using -PythonPath: $chosenPy (v$ver)"
}
elseif ($env:SOLARMIND_PYTHON -and (Test-Path $env:SOLARMIND_PYTHON)) {
    $ver = Test-PythonVersion $env:SOLARMIND_PYTHON
    if ($ver -and $ver -ne "TOO_OLD") {
        $chosenPy = $env:SOLARMIND_PYTHON
        Write-Ok "using `$env:SOLARMIND_PYTHON: $chosenPy (v$ver)"
    }
}

if (-not $chosenPy -and (Test-Path $VENV_PY)) {
    $ver = Test-PythonVersion $VENV_PY
    if ($ver -and $ver -ne "TOO_OLD") {
        $chosenPy = $VENV_PY
        Write-Ok "using existing backend\.venv: $chosenPy (v$ver)"
    }
}

if (-not $chosenPy) {
    foreach ($cand in @("py", "python")) {
        $found = Get-Command $cand -ErrorAction SilentlyContinue
        if ($found) {
            $exe = $found.Source
            if ($cand -eq "py") {
                $exe = (& py -3 -c "import sys; print(sys.executable)") 2>$null
                if (-not $exe) { continue }
            }
            $ver = Test-PythonVersion $exe
            if ($ver -and $ver -ne "TOO_OLD") {
                $chosenPy = $exe
                Write-Ok "using $cand -> $exe (v$ver)"
                break
            }
        }
    }
}

if (-not $chosenPy) {
    Die "no Python >=3.10 found. Provide -PythonPath, set `$env:SOLARMIND_PYTHON, or install Python 3.10+."
}

# ---------------- 3. Ensure backend deps ----------------
Write-Step "step 3/5 - ensure backend deps"

if (Test-HasFastapi $chosenPy) {
    Write-Ok "fastapi/uvicorn/pydantic_settings/sse_starlette/PIL already importable in $chosenPy"
} else {
    if ($chosenPy -eq $VENV_PY) {
        Write-Ok "venv exists but missing deps, running pip install -r requirements.txt"
        & $chosenPy -m pip install -r (Join-Path $BACKEND "requirements.txt")
    } else {
        Write-Warn "Python found but deps missing -> creating backend\.venv"
        & $chosenPy -m venv $VENV_PY | Out-Null
        if (-not (Test-Path $VENV_PY)) { Die "failed to create venv at $VENV_PY" }
        & $VENV_PY -m pip install --upgrade pip
        & $VENV_PY -m pip install -r (Join-Path $BACKEND "requirements.txt")
        $chosenPy = $VENV_PY
        Write-Ok "backend\.venv ready"
    }
}

# ---------------- 4. .env & frontend deps ----------------
Write-Step "step 4/5 - .env & frontend deps"

$ENV_FILE = Join-Path $ROOT ".env"
$ENV_EXAMPLE = Join-Path $ROOT ".env.example"
if (-not (Test-Path $ENV_FILE)) {
    if (Test-Path $ENV_EXAMPLE) {
        Copy-Item $ENV_EXAMPLE $ENV_FILE
        Write-Ok ".env created from .env.example"
    } else {
        Die ".env.example missing"
    }
} else {
    Write-Ok ".env already exists"
}

if (-not (Test-Path (Join-Path $FRONTEND "node_modules"))) {
    Write-Warn "frontend\node_modules missing -> running npm install (first run only)"
    Push-Location $FRONTEND
    try { npm.cmd install } finally { Pop-Location }
} else {
    Write-Ok "frontend\node_modules present"
}

# ---------------- 5. Launch ----------------
Write-Step "step 5/5 - launch backend & frontend"

if (-not (Test-PortInUse 8000)) {
    Write-Host "  starting backend on http://127.0.0.1:8000 ..."
    Start-Process -FilePath $chosenPy `
        -ArgumentList "-m","uvicorn","app.main:app","--host","127.0.0.1","--port","8000" `
        -WorkingDirectory $BACKEND
} else {
    Write-Warn "backend port 8000 still occupied, skip launch"
}

if (-not (Test-PortInUse 3000)) {
    Write-Host "  starting frontend on http://localhost:3000 ..."
    Start-Process -FilePath "npm.cmd" `
        -ArgumentList "run","dev" `
        -WorkingDirectory $FRONTEND
} else {
    Write-Warn "frontend port 3000 still occupied, skip launch"
}

Start-Sleep -Seconds 4

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  SolarMind Studio is starting.  Please wait ~10 seconds." -ForegroundColor Cyan
Write-Host "  Frontend :  http://localhost:3000"
Write-Host "  Backend  :  http://127.0.0.1:8000/api/health"
Write-Host "  Python   :  $chosenPy"
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
