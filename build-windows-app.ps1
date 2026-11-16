# ==============================================================================
# Script Tu Dong Dong Goi MasterVoca Thanh Windows Desktop App (.msix)
# Tham so truyen them se chuyen cho tools/pack-msix.ps1 (vd: -Sign, -IdentityName ..., -Publisher ...)
# ==============================================================================

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   MasterVoca - Windows Desktop App Builder        " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Kiểm tra WebView2
Write-Host "`n[1/4] Kiem tra thanh phan Windows WebView2..." -ForegroundColor Yellow
$wv2 = Get-ItemProperty -Path "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-F301-4726-9222-A27D32837267}" -ErrorAction SilentlyContinue
if ($null -ne $wv2) {
    Write-Host "  -> Windows WebView2 da san sang!" -ForegroundColor Green
} else {
    Write-Host "  -> Windows 10/11 da tich hop san WebView2." -ForegroundColor Green
}

# 2. Build Next.js Static Export
Write-Host "`n[2/4] Dang bien dich Next.js sang ban tinh Offline (Static Export)..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "  -> Loi khi bien dich Next.js. Vui long kiem tra lai!" -ForegroundColor Red
    Exit 1
}
Write-Host "  -> Thu muc 'out/' da duoc tao thanh cong (100% Offline ready)!" -ForegroundColor Green

# 3. Kiem tra Rust Toolchain
Write-Host "`n[3/4] Kiem tra Rust Toolchain de dong goi native..." -ForegroundColor Yellow
$hasRust = Get-Command "rustc" -ErrorAction SilentlyContinue
if ($null -eq $hasRust) {
    Write-Host "  -> May ban chua cai dat Rust." -ForegroundColor Yellow
    Write-Host "  -> Dang tu dong tai & cai dat Rustup bang winget..." -ForegroundColor Cyan
    winget install --id Rustlang.Rustup -e --accept-package-agreements --accept-source-agreements
    Write-Host "  -> Neu winget hoan tat, vui long khoi dong lai PowerShell roi chay lai script nay!" -ForegroundColor Green
    Exit 0
} else {
    Write-Host "  -> Rust da duoc cai dat: $(rustc --version)" -ForegroundColor Green
}

# 4. Chay Tauri Build
Write-Host "`n[4/4] Dang tien hanh dong goi Tauri sang file cai dat Windows (.exe / .msix)..." -ForegroundColor Yellow
# Tauri khong tao MSIX: build ra .exe (--no-bundle) roi dong goi MSIX bang tools/pack-msix.ps1
npx tauri build --no-bundle

if ($LASTEXITCODE -eq 0) {
    & "$PSScriptRoot\tools\pack-msix.ps1" @args
}

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n==========================================================" -ForegroundColor Green
    Write-Host " DONG GOI THANH CONG! File san sang tai:                 " -ForegroundColor Green
    Write-Host " -> dist-msix/MasterVoca_<version>_x64.msix             " -ForegroundColor Cyan
    Write-Host " (cai dat NSIS cho ban ngoai Store: npx tauri build)     " -ForegroundColor Cyan
    Write-Host "==========================================================" -ForegroundColor Green
} else {
    Write-Host "`nLuu y: Tauri build can Visual Studio C++ Build Tools de lien ket file .exe." -ForegroundColor Yellow
    Write-Host "Ban co the cai nhanh bang lenh: winget install Microsoft.VisualStudio.2022.BuildTools" -ForegroundColor Cyan
}
