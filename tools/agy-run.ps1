<#
.SYNOPSIS
  Giao một thẻ việc (docs/tasks/*.md) cho Antigravity CLI (agy) làm, rồi tự kiểm tra kết quả.

.DESCRIPTION
  1. Đọc thẻ việc: front matter có `files:` (danh sách file agy ĐƯỢC sửa) và `model:` (tuỳ chọn).
  2. Chụp bản sao src/ và test/ vào .agy-runs/<id>/before/ (repo chưa chắc đã commit, đây là đường lui).
  3. Chạy agy ở chế độ --mode accept-edits (chỉ tự sửa file, KHÔNG tự chạy lệnh shell; không dùng --dangerously-skip-permissions).
  4. So sánh với bản chụp: liệt kê file đổi NGOÀI phạm vi cho phép. Mặc định chỉ báo; thêm -Revert để khôi phục các file ngoài phạm vi.
  5. Chạy tsc, eslint (file đã đổi), vitest và ghi .agy-runs/<id>/report.md.

.EXAMPLE
  powershell -File tools/agy-run.ps1 -Task docs/tasks/002-account-modal.md
  powershell -File tools/agy-run.ps1 -Task docs/tasks/002-account-modal.md -DryRun   # chỉ kiểm tra thẻ việc, không gọi agy
#>
param(
  [Parameter(Mandatory = $true)][string]$Task,
  [switch]$DryRun,
  [switch]$Revert,
  [string]$Model = '',
  [int]$TimeoutSec = 1500
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $Root
$Agy = Join-Path $env:LOCALAPPDATA 'agy\bin\agy.exe'
if (-not $DryRun -and -not (Test-Path $Agy)) { throw "Không thấy agy tại $Agy. Cài: irm https://antigravity.google/cli/install.ps1 | iex" }

# ---------- 1. đọc thẻ việc ----------
$taskPath = (Resolve-Path $Task).Path
$raw = Get-Content -Raw -Encoding UTF8 $taskPath
if ($raw -notmatch '(?s)^---\r?\n(.*?)\r?\n---\r?\n(.*)$') { throw 'Thẻ việc phải bắt đầu bằng front matter --- ... ---' }
$front = $Matches[1]; $body = $Matches[2]
$files = @()
$inFiles = $false
foreach ($line in ($front -split "\r?\n")) {
  if ($line -match '^files:\s*$') { $inFiles = $true; continue }
  if ($inFiles -and $line -match '^\s*-\s*(.+?)\s*$') { $files += ($Matches[1] -replace '\\', '/'); continue }
  if ($line -match '^\S') { $inFiles = $false }
  if ($line -match '^model:\s*(\S+)') { if (-not $Model) { $Model = $Matches[1] } }
}
if ($files.Count -eq 0) { throw 'Thẻ việc thiếu danh sách `files:` (file được phép sửa).' }
foreach ($f in $files) { if (-not (Test-Path (Join-Path $Root $f))) { Write-Warning "File trong thẻ việc chưa tồn tại (agy được phép tạo mới): $f" } }
if (-not $Model) { $Model = 'gemini-3.8-flash-high' }
# Agy không chạy được shell (mkdir), nên tạo sẵn thư mục cha của các file được phép
foreach ($f in $files) { $dir = Split-Path (Join-Path $Root $f) -Parent; if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null } }

$id = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [IO.Path]::GetFileNameWithoutExtension($taskPath)
$runDir = Join-Path $Root ".agy-runs\$id"
$before = Join-Path $runDir 'before'
New-Item -ItemType Directory -Force $before | Out-Null

# ---------- 2. chụp bản sao ----------
foreach ($d in 'src', 'test') { Copy-Item -Recurse -Force (Join-Path $Root $d) (Join-Path $before $d) }
function Get-Manifest([string]$base) {
  $m = @{}
  foreach ($d in 'src', 'test') {
    $p = Join-Path $base $d
    if (Test-Path $p) {
      Get-ChildItem -Recurse -File $p | ForEach-Object {
        $rel = $_.FullName.Substring($base.Length + 1) -replace '\\', '/'
        $m[$rel] = (Get-FileHash -Algorithm SHA1 $_.FullName).Hash
      }
    }
  }
  $m
}
$manifest = Get-Manifest $before

# ---------- 3. gọi agy ----------
$preamble = @"
Bạn là lập trình viên được giao một thẻ việc trong dự án này (Next.js 16 + Tailwind v4, giao diện tiếng Việt, chữ hiển thị dùng ``t('<khoá tiếng Việt>')``).
Đọc ``AGENTS.md`` trước. Quy tắc chung, luôn áp dụng:
- CHỈ được sửa/tạo các file liệt kê dưới "File được phép sửa". Không sửa thư mục ``test/`` trừ khi nó nằm trong danh sách đó.
- Không có công cụ shell/Bash: mọi lệnh Bash bị từ chối và làm kết thúc cả lượt làm việc. Đọc file bằng công cụ đọc file, tạo/sửa file bằng công cụ ghi file (thư mục cha của file mới đã được tạo sẵn, không cần mkdir). Không xoá file, không cài thư viện. Người điều phối sẽ chạy tsc/eslint/vitest sau.
- Không đổi hành vi, props, ``aria-*``, ``role``, ``data-testid`` hoặc chữ hiển thị nếu thẻ việc không yêu cầu.
- Không dùng ``toLocaleString()`` trần trong component (lỗi hydration); dùng ``formatInt`` ở ``@/lib/format``.
- Mọi chuỗi tiếng Việt mới trong ``t()`` phải được liệt kê ở báo cáo cuối kèm bản dịch tiếng Anh gợi ý (người điều phối sẽ thêm vào ``src/i18n/en.ts``).
- Báo cáo cuối: file đã sửa, tóm tắt mỗi file, chuỗi ``t()`` mới, điều chưa chắc chắn.

File được phép sửa:
$(($files | ForEach-Object { "- $_" }) -join "`n")

===== THẺ VIỆC =====
$body
"@
$promptFile = Join-Path $runDir 'prompt.md'
Set-Content -Encoding UTF8 -Path $promptFile -Value $preamble
$log = Join-Path $runDir 'agy.log'

if ($DryRun) {
  Write-Host "[DryRun] Thẻ việc hợp lệ. Model: $Model. File được phép sửa: $($files.Count)"; $files | ForEach-Object { Write-Host "  - $_" }
  Write-Host "Prompt đầy đủ: $promptFile"
  exit 0
}

Write-Host "[agy-run] $id | model $Model | bắt đầu $(Get-Date -Format HH:mm:ss)"
$prompt = Get-Content -Raw -Encoding UTF8 $promptFile
# PowerShell 5.1 không tự escape dấu " khi gọi chương trình ngoài: tự thêm \ phía trước
$prompt = $prompt -replace '"', '\"'
# stderr của agy (ví dụ "print timeout") không được làm script dừng: luôn đi tiếp sang kiểm tra và báo cáo
$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
& $Agy -p $prompt --mode accept-edits --model $Model --print-timeout "${TimeoutSec}s" *> $log
$ErrorActionPreference = $prevEap
$agyExit = $LASTEXITCODE
Write-Host "[agy-run] agy xong (exit $agyExit) $(Get-Date -Format HH:mm:ss)"

# Phát hiện công cụ bị từ chối (agy ở chế độ print sẽ im lặng kết thúc lượt)
$denied = @()
$cliLog = Get-ChildItem (Join-Path $env:USERPROFILE '.gemini/antigravity-cli/log/cli-*.log') -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($cliLog) { $denied = @(Select-String -Path $cliLog.FullName -Pattern 'soft-denying tool confirmation' | ForEach-Object { ($_.Line -replace '^.*soft-denying tool confirmation ', '').Trim() }) }

# ---------- 4. so sánh phạm vi ----------
$after = Get-Manifest $Root
$allowed = $files | ForEach-Object { $_.ToLower() }
$changed = @(); $outOfScope = @()
foreach ($k in $after.Keys) {
  if (-not $manifest.ContainsKey($k)) { $changed += "$k (mới)" ; if ($allowed -notcontains $k.ToLower()) { $outOfScope += "$k (mới)" } }
  elseif ($manifest[$k] -ne $after[$k]) { $changed += $k; if ($allowed -notcontains $k.ToLower()) { $outOfScope += $k } }
}
foreach ($k in $manifest.Keys) { if (-not $after.ContainsKey($k)) { $changed += "$k (đã xoá)"; $outOfScope += "$k (đã xoá)" } }
if ($Revert -and $outOfScope.Count -gt 0) {
  foreach ($o in $outOfScope) {
    $rel = $o -replace ' \(.*\)$', ''
    if ($o -like '*(mới)') { Write-Warning "File mới ngoài phạm vi, KHÔNG tự xoá, hãy xem tay: $rel" }
    else { Copy-Item -Force (Join-Path $before $rel) (Join-Path $Root $rel); Write-Host "[revert] đã khôi phục $rel" }
  }
}

# ---------- 5. kiểm tra ----------
function Run-Check([string]$name, [scriptblock]$cmd) {
  # stderr của lệnh con (eslint/tsc) không được làm script dừng: luôn phải ra báo cáo
  $ErrorActionPreference = 'Continue'
  $out = & $cmd 2>&1 | Out-String
  $ok = ($LASTEXITCODE -eq 0)
  [pscustomobject]@{ Name = $name; Ok = $ok; Out = $out }
}
$tsFiles = @($changed | Where-Object { $_ -match '\.(ts|tsx)( |$)' } | ForEach-Object { ($_ -replace ' \(.*\)$', '') } | Where-Object { Test-Path (Join-Path $Root $_) })
$checks = @()
$checks += Run-Check 'tsc --noEmit' { npx tsc --noEmit }
if ($tsFiles.Count -gt 0) { $checks += Run-Check 'eslint (file đã đổi)' { npx eslint @tsFiles } }
$checks += Run-Check 'vitest run' { npx vitest run }

$report = New-Object System.Text.StringBuilder
[void]$report.AppendLine("# Báo cáo agy-run $id")
[void]$report.AppendLine("")
[void]$report.AppendLine("- Thẻ việc: $Task | model: $Model | agy exit: $agyExit")
if ($denied.Count -gt 0) { [void]$report.AppendLine("- **CẢNH BÁO: agy bị từ chối công cụ** (lượt có thể kết thúc dở): " + ($denied -join "; ")) }
[void]$report.AppendLine("- File đổi ($($changed.Count)):"); $changed | ForEach-Object { [void]$report.AppendLine("  - $_") }
[void]$report.AppendLine("- **Ngoài phạm vi ($($outOfScope.Count))**:" + $(if ($Revert) { ' (đã khôi phục nếu là file sửa)' } else { '' })); $outOfScope | ForEach-Object { [void]$report.AppendLine("  - $_") }
[void]$report.AppendLine("")
[void]$report.AppendLine("## Kiểm tra")
foreach ($c in $checks) {
  [void]$report.AppendLine("- $($c.Name): " + $(if ($c.Ok) { 'ĐẠT' } else { 'LỖI' }))
}
foreach ($c in $checks | Where-Object { -not $_.Ok }) {
  $lines = ($c.Out -split "\r?\n" | Select-Object -First 40) -join "`n"
  [void]$report.AppendLine("`n### $($c.Name) (40 dòng đầu)`n``````n$lines`n``````")
}
[void]$report.AppendLine("`n## Báo cáo của agy`n"); [void]$report.AppendLine((Get-Content -Raw -Encoding UTF8 $log))
$reportPath = Join-Path $runDir 'report.md'
Set-Content -Encoding UTF8 -Path $reportPath -Value $report.ToString()
Write-Host "[agy-run] Báo cáo: $reportPath"
if ($denied.Count -gt 0) { Write-Warning "agy bị từ chối công cụ: $($denied -join '; '). Lượt làm việc có thể dở dang, xem report.md." }
Write-Host ("[agy-run] " + (($checks | ForEach-Object { "$($_.Name)=" + $(if ($_.Ok) { 'OK' } else { 'LỖI' }) }) -join ' | ') + " | ngoài phạm vi: $($outOfScope.Count)")
