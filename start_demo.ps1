# SolarMind Studio - Windows 一键启动脚本
# 用法：在项目根目录执行  powershell -ExecutionPolicy Bypass -File .\start_demo.ps1

$ErrorActionPreference = "Stop"

$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
$PY = "E:\anaconda\envs\pvforecast\python.exe"
$BACKEND = Join-Path $ROOT "backend"
$FRONTEND = Join-Path $ROOT "frontend"

function Test-Port($port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue)
}

Write-Host "[SolarMind] 检查端口..." -ForegroundColor Cyan

if (Test-Port 8000) {
    Write-Host "  端口 8000 已被占用，请先结束旧进程：taskkill /F /IM python.exe" -ForegroundColor Yellow
} else {
    Write-Host "  启动 FastAPI 后端 http://127.0.0.1:8000 ..." -ForegroundColor Green
    Start-Process -FilePath $PY `
        -ArgumentList "-m","uvicorn","app.main:app","--host","127.0.0.1","--port","8000" `
        -WorkingDirectory $BACKEND
}

if (Test-Port 3000) {
    Write-Host "  端口 3000 已被占用" -ForegroundColor Yellow
} else {
    Write-Host "  启动 Next.js 前端 http://localhost:3000 ..." -ForegroundColor Green
    Start-Process -FilePath "npm.cmd" `
        -ArgumentList "run","dev" `
        -WorkingDirectory $FRONTEND
}

Start-Sleep -Seconds 4

Write-Host ""
Write-Host "[SolarMind] 启动完成" -ForegroundColor Cyan
Write-Host "  前端:    http://localhost:3000"
Write-Host "  后端:    http://127.0.0.1:8000/api/health"
Write-Host "  文档:    同目录 README.md"
Write-Host ""
