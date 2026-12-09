<#
  Đóng gói MasterVoca thành MSIX từ file .exe do Tauri build (không cần bundler của Tauri).

  Cách dùng (sau khi đã `npx tauri build --no-bundle`):
    .\tools\pack-msix.ps1                                  # gói để nộp Store (không ký; Store tự ký)
    .\tools\pack-msix.ps1 -Sign                            # gói ký thử bằng chứng chỉ tự tạo để cài thử trên máy
    .\tools\pack-msix.ps1 -IdentityName "12345Name.MasterVoca" -Publisher "CN=AAAA-BBBB" -PublisherDisplay "Tên bạn"

  Giá trị Identity/Publisher thật lấy ở Partner Center -> Product identity.
#>
param(
  [string]$IdentityName = 'MTDStudio.StudyVoca',
  [string]$Publisher = 'CN=F6CFEAEE-C755-4C7E-BDC5-FD89DA169656',
  [string]$PublisherDisplay = 'MTD Studio',
  [string]$Version = '',
  [switch]$Sign
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root 'src-tauri\target\release'
$outDir = Join-Path $root 'dist-msix'
$stage = Join-Path $outDir 'stage'

# 1. Tìm .exe do Tauri build
$exe = @('MasterVoca.exe', 'MasterVoca.exe', 'wordshooter.exe', 'app.exe') | ForEach-Object { Join-Path $release $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) { throw "Không thấy file .exe trong $release. Chạy trước: npx tauri build --no-bundle" }

# 2. Phiên bản: MSIX cần 4 số (a.b.c.d); lấy từ tauri.conf.json nếu không truyền
if (-not $Version) {
  $conf = Get-Content (Join-Path $root 'src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json
  $Version = $conf.version
}
if ($Version -notmatch '^\d+\.\d+\.\d+(\.\d+)?$') { throw "Phiên bản không hợp lệ: $Version" }
if (($Version -split '\.').Count -eq 3) { $Version = "$Version.0" }
# Store yêu cầu số cuối (revision) = 0
if (($Version -split '\.')[3] -ne '0') { throw "Store yêu cầu số thứ 4 của phiên bản phải là 0 (hiện: $Version)" }

# 3. Tìm makeappx / signtool trong Windows SDK (bản mới nhất)
$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$sdk = Get-ChildItem $kits -Directory | Where-Object { $_.Name -match '^10\.' } | Sort-Object { [version]$_.Name } -Descending |
  Where-Object { Test-Path (Join-Path $_.FullName 'x64\makeappx.exe') } | Select-Object -First 1
if (-not $sdk) { throw 'Không thấy makeappx.exe. Cài Windows SDK (winget install Microsoft.WindowsSDK.10.0.26100).' }
$makeappx = Join-Path $sdk.FullName 'x64\makeappx.exe'
$signtool = Join-Path $sdk.FullName 'x64\signtool.exe'

# 4. Dựng thư mục stage
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $stage 'Assets') | Out-Null
Copy-Item $exe (Join-Path $stage 'MasterVoca.exe')
foreach ($n in 'StoreLogo', 'Square44x44Logo', 'Square71x71Logo', 'Square150x150Logo') {
  Copy-Item (Join-Path $root "src-tauri\icons\$n.png") (Join-Path $stage "Assets\$n.png")
}
$manifest = Get-Content (Join-Path $PSScriptRoot 'msix\AppxManifest.template.xml') -Raw -Encoding UTF8
$manifest = $manifest.Replace('@@IDENTITY_NAME@@', $IdentityName).Replace('@@PUBLISHER@@', $Publisher).Replace('@@PUBLISHER_DISPLAY@@', $PublisherDisplay).Replace('@@VERSION@@', $Version)
[System.IO.File]::WriteAllText((Join-Path $stage 'AppxManifest.xml'), $manifest, (New-Object System.Text.UTF8Encoding($false)))

# 5. Đóng gói
$msix = Join-Path $outDir "MasterVoca_${Version}_x64.msix"
if (Test-Path $msix) { Remove-Item $msix -Force }
& $makeappx pack /d $stage /p $msix /o
if ($LASTEXITCODE -ne 0) { throw 'makeappx thất bại' }

# 6. (Tuỳ chọn) ký thử để cài trên máy dev. Gói nộp Store KHÔNG cần ký.
if ($Sign) {
  $trusted = @(Get-ChildItem 'Cert:\LocalMachine\TrustedPeople' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Thumbprint)
  $now = Get-Date
  $cert = Get-ChildItem 'Cert:\CurrentUser\My' -ErrorAction SilentlyContinue |
    Where-Object { $_.Subject -eq $Publisher -and $_.HasPrivateKey -and $_.NotAfter -gt $now -and ($trusted -contains $_.Thumbprint) } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1
  $reused = $null -ne $cert
  if (-not $reused) {
    $cert = New-SelfSignedCertificate -Type Custom -Subject $Publisher -KeyUsage DigitalSignature -FriendlyName 'MasterVoca Dev' -CertStoreLocation 'Cert:\CurrentUser\My' -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
  }
  $pfx = Join-Path $outDir 'dev-cert.pfx'
  $pwd = ConvertTo-SecureString -String 'dev' -Force -AsPlainText
  Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $pwd | Out-Null
  & $signtool sign /fd SHA256 /a /f $pfx /p dev $msix
  if ($LASTEXITCODE -ne 0) { throw 'signtool thất bại' }
  if ($reused) {
    Write-Host "`nĐã tái sử dụng chứng chỉ dev đã tin cậy ($($cert.Thumbprint)) — có thể cài/cập nhật ngay." -ForegroundColor Green
  } else {
    Write-Host "`nĐể cài thử: nhập chứng chỉ $pfx vào 'Trusted People' (PowerShell Admin):" -ForegroundColor Yellow
    Write-Host "  Import-PfxCertificate -FilePath '$pfx' -CertStoreLocation Cert:\LocalMachine\TrustedPeople -Password (ConvertTo-SecureString 'dev' -AsPlainText -Force)"
    Write-Host "  Add-AppxPackage '$msix'"
  }
}

Write-Host "`nXong: $msix" -ForegroundColor Green
