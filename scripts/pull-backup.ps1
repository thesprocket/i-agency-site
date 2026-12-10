# Третья копия базы сайта — на компьютере руководителя (правило 3-2-1, docs/security-plan-2026-12-08.md, п. 2.12).
#
# Сервер делает копию базы каждую ночь в 03:30 по Москве (cron, data/backups, 30 штук). Этот скрипт забирает
# самую свежую копию к себе, проверяет её целостность и хранит последние 60. Пишет журнал в pull.log рядом с копиями.
#
#   powershell -ExecutionPolicy Bypass -File scripts\pull-backup.ps1            # забрать сейчас
#   powershell -ExecutionPolicy Bypass -File scripts\pull-backup.ps1 -Install   # задание в Планировщике: каждый день в 04:00
#
# Нужен SSH-ключ этого компьютера (как для выкладки). Пароли и ключи в скрипте не хранятся.
# Папка для копий — D:\backups\i-agency или переменная окружения IA_BACKUP_DIR.
# Файл сохранён в UTF-8 с BOM — иначе Windows PowerShell 5.1 портит русские буквы.

param([switch]$Install)

$ErrorActionPreference = "Stop"
$Server = "root@62.217.182.48"
$Remote = "/srv/i-agency/data/backups"
$Keep = 60
$Dst = if ($env:IA_BACKUP_DIR) { $env:IA_BACKUP_DIR } else { "D:\backups\i-agency" }
$TaskName = "I-agency - копия базы сайта"  # двоеточие в имени задания Windows не принимает

if ($Install) {
  $action = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  $trigger = New-ScheduledTaskTrigger -Daily -At "04:00"
  # Компьютер был выключен в 04:00 — задание выполнится, как только его включат.
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 15) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
    -Description "Забирает ночную копию базы i-agency-web.ru (scripts\pull-backup.ps1)" -Force | Out-Null
  Write-Output "Задание «$TaskName» создано: каждый день в 04:00, копии — в $Dst"
  exit 0
}

New-Item -ItemType Directory -Force $Dst | Out-Null
$Log = Join-Path $Dst "pull.log"
function Write-Log([string]$msg) {
  $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg
  Add-Content -Path $Log -Value $line -Encoding UTF8
  Write-Output $line
}

try {
  $name = (& ssh -o BatchMode=yes -o ConnectTimeout=20 $Server "ls -t $Remote/*.db | head -1" | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw "сервер не ответил (ssh, код $LASTEXITCODE)" }
  if ($name -notmatch "^$Remote/iagency-[0-9T-]+\.db$") { throw "неожиданное имя копии на сервере: '$name'" }
  $file = Split-Path $name -Leaf
  $local = Join-Path $Dst $file

  if (Test-Path $local) {
    Write-Log "уже есть: $file"
  } else {
    # Сначала во временный файл: под своим именем копия появится только после проверки.
    $part = "$local.part"
    & scp -q -o BatchMode=yes -o ConnectTimeout=20 "${Server}:$name" $part
    if ($LASTEXITCODE -ne 0) { Remove-Item $part -Force -ErrorAction SilentlyContinue; throw "не удалось скачать $file (scp, код $LASTEXITCODE)" }

    # Целостность: SQLite сам проверяет файл; заодно считаем брифы и админов.
    # Предупреждение node «SQLite is experimental» идёт в stderr — отключаем, иначе PowerShell считает его ошибкой.
    $env:NODE_NO_WARNINGS = "1"
    $check = (& node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1],{readOnly:true});const ok=d.prepare('PRAGMA integrity_check').get().integrity_check;const b=d.prepare('SELECT COUNT(*) n FROM briefs').get().n;const a=d.prepare('SELECT COUNT(*) n FROM admins').get().n;console.log(ok+' briefs='+b+' admins='+a)" $part | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $check.StartsWith("ok ")) {
      Move-Item $part "$local.broken" -Force
      throw "копия $file не прошла проверку: $check"
    }
    Move-Item $part $local -Force
    $kb = [math]::Round((Get-Item $local).Length / 1KB)
    Write-Log "скачано: $file ($kb КБ), проверка: $check"
  }

  # Фото к отзывам (data/uploads, с 10 декабря 2026): полная копия папки, без истории. Удалённые на сайте фото
  # исчезают и здесь — копия всегда совпадает с сервером. Сначала в uploads.part, потом подменяем.
  & ssh -o BatchMode=yes -o ConnectTimeout=20 $Server "test -d /srv/i-agency/data/uploads"
  if ($LASTEXITCODE -eq 0) {
    $up = Join-Path $Dst "uploads"
    $upPart = "$up.part"
    if (Test-Path $upPart) { Remove-Item $upPart -Recurse -Force }
    & scp -q -r -o BatchMode=yes -o ConnectTimeout=20 "${Server}:/srv/i-agency/data/uploads" $upPart
    if ($LASTEXITCODE -ne 0) { Remove-Item $upPart -Recurse -Force -ErrorAction SilentlyContinue; throw "не удалось скачать фото отзывов (scp, код $LASTEXITCODE)" }
    if (Test-Path $up) { Remove-Item $up -Recurse -Force }
    Move-Item $upPart $up
    $n = (Get-ChildItem $up -Recurse -File | Measure-Object).Count
    Write-Log "фото отзывов: $n файлов"
  }

  # Свежесть: в имени — время копии по UTC. Старше 26 часов — ночная копия на сервере не сделалась.
  $stamp = [datetime]::ParseExact(($file -replace '^iagency-|\.db$', ''), "yyyy-MM-dd'T'HH-mm-ss", $null)
  $age = ((Get-Date).ToUniversalTime() - $stamp).TotalHours
  if ($age -gt 26) { Write-Log ("ВНИМАНИЕ: самой свежей копии на сервере {0:N0} ч — проверьте cron на сервере (data/backup.log)" -f $age) }

  # Храним последние $Keep копий.
  Get-ChildItem $Dst -Filter "iagency-*.db" | Sort-Object Name -Descending | Select-Object -Skip $Keep | ForEach-Object {
    Remove-Item $_.FullName -Force
    Write-Log "удалена старая копия: $($_.Name)"
  }
  exit 0
} catch {
  Write-Log "ОШИБКА: $($_.Exception.Message)"
  exit 1
}
