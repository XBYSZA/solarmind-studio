#!/usr/bin/env bash
# SolarMind Studio - one-click startup for macOS / Linux (judge-friendly, zero config).
#
# Usage:
#   bash ./start_demo.sh                 # normal start
#   bash ./start_demo.sh --force-restart # kill old processes on :8000/:3000 first
#   SOLARMIND_PYTHON=/usr/bin/python3 bash ./start_demo.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
VENV_PY="$BACKEND/.venv/bin/python"

FORCE_RESTART=0
PY_ARG=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --force-restart|-f) FORCE_RESTART=1; shift ;;
    --python|-p) PY_ARG="$2"; shift 2 ;;
    *) echo "unknown arg: $1"; exit 1 ;;
  esac
done

step()  { printf "\033[36m[SolarMind]\033[0m %s\n" "$1"; }
ok()    { printf "  \033[32m[ok]\033[0m %s\n" "$1"; }
warn()  { printf "  \033[33m[warn]\033[0m %s\n" "$1"; }
die()   { printf "  \033[31m[error]\033[0m %s\n" "$1"; exit 1; }

port_in_use() {
  local port=$1
  if command -v lsof >/dev/null 2>&1; then
    lsof -iTCP:"$port" -sTCP:LISTEN -nP >/dev/null 2>&1
  else
    ss -ltn 2>/dev/null | awk '{print $4}' | grep -q ":${port}\$"
  fi
}

kill_port() {
  local port=$1
  if command -v lsof >/dev/null 2>&1; then
    pids=$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)
  else
    pids=$(ss -ltnp 2>/dev/null | awk -v p=":$port" '$4 ~ p {print $6}' | grep -oP 'pid=\K[0-9]+' || true)
  fi
  if [[ -n "$pids" ]]; then
    warn "killing PIDs on port $port"
    echo "$pids" | xargs -r kill -9 2>/dev/null || true
  fi
}

py_version_ok() {
  local py=$1
  local v
  v=$("$py" -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")' 2>/dev/null || true)
  [[ -z "$v" ]] && return 1
  local maj min
  maj=${v%%.*}; min=${v##*.}
  [[ "$maj" -gt 3 || ( "$maj" -eq 3 && "$min" -ge 10 ) ]]
}

has_fastapi() {
  local py=$1
  "$py" -c "import fastapi, uvicorn, pydantic_settings, sse_starlette, PIL" >/dev/null 2>&1
}

# ---- 1. cleanup ----
step "step 1/5 - port cleanup"
if [[ "$FORCE_RESTART" -eq 1 ]]; then
  kill_port 8000
  kill_port 3000
  ok "force restart: cleared 8000/3000"
else
  port_in_use 8000 && warn "port 8000 in use (use --force-restart)" || true
  port_in_use 3000 && warn "port 3000 in use (use --force-restart)" || true
fi

# ---- 2. detect python ----
step "step 2/5 - detect Python (>=3.10)"
CHOSEN_PY=""

if [[ -n "$PY_ARG" ]]; then
  [[ -x "$PY_ARG" ]] || die "--python not found: $PY_ARG"
  py_version_ok "$PY_ARG" || die "--python version must be >= 3.10"
  CHOSEN_PY="$PY_ARG"
  ok "using --python: $CHOSEN_PY"
elif [[ -n "${SOLARMIND_PYTHON:-}" && -x "${SOLARMIND_PYTHON}" ]]; then
  if py_version_ok "${SOLARMIND_PYTHON}"; then
    CHOSEN_PY="${SOLARMIND_PYTHON}"
    ok "using \$SOLARMIND_PYTHON: $CHOSEN_PY"
  fi
fi

if [[ -z "$CHOSEN_PY" && -x "$VENV_PY" ]]; then
  if py_version_ok "$VENV_PY"; then
    CHOSEN_PY="$VENV_PY"
    ok "using existing backend/.venv: $CHOSEN_PY"
  fi
fi

if [[ -z "$CHOSEN_PY" ]]; then
  for cand in python3 python; do
    if command -v "$cand" >/dev/null 2>&1; then
      exe=$(command -v "$cand")
      if py_version_ok "$exe"; then
        CHOSEN_PY="$exe"
        ok "using $cand -> $exe"
        break
      fi
    fi
  done
fi

[[ -z "$CHOSEN_PY" ]] && die "no Python >=3.10 found. Provide --python or set SOLARMIND_PYTHON."

# ---- 3. backend deps ----
step "step 3/5 - ensure backend deps"
if has_fastapi "$CHOSEN_PY"; then
  ok "fastapi/uvicorn/pydantic_settings/sse_starlette/PIL already importable"
else
  if [[ "$CHOSEN_PY" == "$VENV_PY" ]]; then
    "$CHOSEN_PY" -m pip install -r "$BACKEND/requirements.txt"
  else
    warn "deps missing -> creating backend/.venv"
    "$CHOSEN_PY" -m venv "$BACKEND/.venv"
    "$VENV_PY" -m pip install --upgrade pip
    "$VENV_PY" -m pip install -r "$BACKEND/requirements.txt"
    CHOSEN_PY="$VENV_PY"
    ok "backend/.venv ready"
  fi
fi

# ---- 4. .env & frontend deps ----
step "step 4/5 - .env & frontend deps"
if [[ ! -f "$ROOT/.env" ]]; then
  [[ -f "$ROOT/.env.example" ]] || die ".env.example missing"
  cp "$ROOT/.env.example" "$ROOT/.env"
  ok ".env created from .env.example"
else
  ok ".env already exists"
fi

if [[ ! -d "$FRONTEND/node_modules" ]]; then
  warn "frontend/node_modules missing -> running npm install"
  ( cd "$FRONTEND" && npm install )
else
  ok "frontend/node_modules present"
fi

# ---- 5. launch ----
step "step 5/5 - launch backend & frontend"
if ! port_in_use 8000; then
  echo "  starting backend on http://127.0.0.1:8000 ..."
  nohup "$CHOSEN_PY" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 \
    > "$ROOT/vibe-logs/backend.log" 2>&1 &
else
  warn "port 8000 occupied, skip backend launch"
fi

if ! port_in_use 3000; then
  echo "  starting frontend on http://localhost:3000 ..."
  ( cd "$FRONTEND" && nohup npm run dev > "$ROOT/vibe-logs/frontend.log" 2>&1 & )
else
  warn "port 3000 occupied, skip frontend launch"
fi

sleep 4

echo ""
echo "============================================================"
echo "  SolarMind Studio is starting.  Please wait ~10 seconds."
echo "  Frontend :  http://localhost:3000"
echo "  Backend  :  http://127.0.0.1:8000/api/health"
echo "  Python   :  $CHOSEN_PY"
echo "============================================================"
echo ""
