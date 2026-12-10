# JARVIS Backtest Lab - Windows PowerShell 5.1+
# Use only a dedicated, demo-connected MT5 portable installation.
param([string]$JobPath, [string]$Mt5Folder)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
function Pick-File($title, $filter) {
  $d = New-Object System.Windows.Forms.OpenFileDialog
  $d.Title=$title; $d.Filter=$filter
  if ($d.ShowDialog() -ne 'OK') { throw 'Dibatalkan.' }
  return $d.FileName
}
function Pick-Folder {
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description='Pilih folder MT5 PORTABLE khusus demo (terminal64.exe dan metaeditor64.exe)'
  if ($d.ShowDialog() -ne 'OK') { throw 'Dibatalkan.' }
  return $d.SelectedPath
}
function Check($v, $pattern, $label) {
  if ([string]$v -cnotmatch $pattern) { throw "Nilai tidak valid: $label" }
  return [string]$v
}
function Num($v,$min,$max,$label) {
  $s=[Convert]::ToString($v,[Globalization.CultureInfo]::InvariantCulture)
  if ($s -notmatch '^\d+(\.\d+)?$') { throw "Angka tidak valid: $label" }
  $n=[double]::Parse($s,[Globalization.CultureInfo]::InvariantCulture)
  if ($n -lt $min -or $n -gt $max) { throw "Di luar batas: $label" }
  return $s
}
function Run-Process($exe,$arguments,$timeout) {
  $p=Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory (Split-Path $exe) -PassThru
  Write-Host "PID $($p.Id) - $exe"
  if (!$p.WaitForExit($timeout*1000)) {
    throw "Batas waktu tercapai. PID $($p.Id) masih mungkin berjalan. Periksa terminal portable sebelum mencoba ulang."
  }
}
$out=$null
try {
  if (!$JobPath) { $JobPath=Pick-File 'Pilih job dari JARVIS Backtest Lab' 'JARVIS JSON (*.json)|*.json' }
  if ((Get-Item -LiteralPath $JobPath).Length -gt 20MB) { throw 'Job terlalu besar.' }
  $j=Get-Content -LiteralPath $JobPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($j.version -ne 1) { throw 'Versi job tidak didukung.' }
  $symbol=Check $j.symbol '^[A-Za-z0-9_#.+!/-]{1,40}$' 'Symbol'
  $period=Check $j.period '^(M1|M5|M15|M30|H1|H4|D1)$' 'Timeframe'
  $currency=Check $j.currency '^[A-Z]{3}$' 'Currency'
  $leverage=Check $j.leverage '^1:(10|20|30|50|100|200|300|400|500|1000|2000|3000)$' 'Leverage'
  $model=Check $j.model '^(0|1|4)$' 'Model'
  $optimization=Check $j.optimization '^(0|1|2)$' 'Optimization'
  $criterion=Check $j.criterion '^(0|3|4|5|7)$' 'Criterion'
  $delay=Check $j.delay '^(-1|0|[1-9][0-9]{0,4})$' 'Delay'
  $deposit=Num $j.deposit 1 1000000000 'Deposit'
  $timeout=[int](Num $j.timeout 60 43200 'Timeout')
  $from=Check $j.from '^\d{4}-\d{2}-\d{2}$' 'Start date'
  $to=Check $j.to '^\d{4}-\d{2}-\d{2}$' 'End date'
  $fd=[datetime]::ParseExact($from,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture)
  $td=[datetime]::ParseExact($to,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture)
  if ($fd -ge $td) { throw 'Tanggal akhir harus setelah tanggal mulai.' }
  $srcBytes=[Convert]::FromBase64String([string]$j.source)
  if (!$srcBytes.Length -or $srcBytes.Length -gt 5MB) { throw 'Ukuran MQ5 tidak valid.' }
  $setBytes=$null
  if ($j.set) {
    $setBytes=[Convert]::FromBase64String([string]$j.set)
    if ($setBytes.Length -gt 1MB) { throw 'SET terlalu besar.' }
  }
  if ($optimization -ne '0' -and !$setBytes) { throw 'Optimasi membutuhkan file SET dengan rentang parameter.' }
  if (!$Mt5Folder) { $Mt5Folder=Pick-Folder }
  $root=(Resolve-Path -LiteralPath $Mt5Folder).Path
  if ($root -match '(?i)\\Program Files( \(x86\))?(\\|$)') { throw 'Gunakan folder portable terpisah di luar Program Files.' }
  $terminal=Join-Path $root 'terminal64.exe'
  $editor=Join-Path $root 'metaeditor64.exe'
  if (!(Test-Path -LiteralPath $terminal) -or !(Test-Path -LiteralPath $editor)) { throw 'terminal64.exe / metaeditor64.exe tidak ditemukan.' }
  if (!(Test-Path -LiteralPath (Join-Path $root 'MQL5\Include'))) { throw 'Inisialisasi terminal portable dulu dan periksa pustaka MQL5.' }
  $running=Get-Process -Name terminal64,metaeditor64 -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $terminal -or $_.Path -eq $editor }
  if ($running) { throw 'Tutup MT5 dan MetaEditor dari folder portable ini dulu.' }
  $ok=[System.Windows.Forms.MessageBox]::Show("Jalankan hanya EA yang Anda percaya, di MT5 PORTABLE khusus DEMO. Pastikan broker demo dan data historis siap. EA tidak diperiksa sebagai sandbox keamanan. Lanjut?","JARVIS - Konfirmasi","YesNo","Warning")
  if ($ok -ne 'Yes') { throw 'Dibatalkan.' }
  $id='JARVIS_'+[datetime]::Now.ToString('yyyyMMdd_HHmmss')+'_'+[guid]::NewGuid().ToString('N').Substring(0,8)
  $out=Join-Path $PSScriptRoot ("results\"+$id)
  $work=Join-Path $root ("JARVIS_LAB\"+$id)
  $expert=Join-Path $root ("MQL5\Experts\JARVIS_LAB\"+$id)
  $profiles=Join-Path $root 'MQL5\Profiles\Tester'
  New-Item -ItemType Directory -Path $out,$work,$expert,$profiles -Force | Out-Null
  $src=Join-Path $expert 'EA.mq5'
  $bin=Join-Path $expert 'EA.ex5'
  $log=Join-Path $expert 'EA.log'
  [IO.File]::WriteAllBytes($src,$srcBytes)
  Write-Host '[1/3] Kompilasi MetaEditor...'
  Run-Process $editor ('/portable /compile:"'+$src+'" /log') 180
  if (!(Test-Path -LiteralPath $log)) { throw 'Log kompilasi tidak ditemukan.' }
  Copy-Item -LiteralPath $log -Destination (Join-Path $out 'compile.log')
  $compile=[IO.File]::ReadAllText($log)
  Write-Host $compile
  if ($compile -notmatch '(?im)Result:\s*0\s+errors,\s*\d+\s+warnings' -or !(Test-Path -LiteralPath $bin)) { throw 'Kompilasi tidak terverifikasi. Periksa compile.log.' }
  $setLine=''
  if ($setBytes) {
    $setName=$id+'.set'
    [IO.File]::WriteAllBytes((Join-Path $profiles $setName),$setBytes)
    [IO.File]::WriteAllBytes((Join-Path $out 'inputs.set'),$setBytes)
    $setLine="ExpertParameters=$setName"
  }
  $extension=if ($optimization -eq '0') {'htm'} else {'xml'}
  $reportRel="JARVIS_LAB\$id\report.$extension"
  $iniPath=Join-Path $work 'tester.ini'
  $ini=@"
[Experts]
AllowLiveTrading=0
AllowDllImport=0
Enabled=1
[Tester]
Expert=JARVIS_LAB\$id\EA.ex5
$setLine
Symbol=$symbol
Period=$period
Model=$model
ExecutionMode=$delay
Optimization=$optimization
OptimizationCriterion=$criterion
FromDate=$($fd.ToString('yyyy.MM.dd'))
ToDate=$($td.ToString('yyyy.MM.dd'))
ForwardMode=0
Deposit=$deposit
Currency=$currency
Leverage=$leverage
UseLocal=1
UseRemote=0
UseCloud=0
Visual=0
Report=$reportRel
ReplaceReport=0
ShutdownTerminal=1
"@
  [IO.File]::WriteAllText($iniPath,$ini,[Text.Encoding]::Unicode)
  Copy-Item -LiteralPath $iniPath -Destination $out
  Write-Host '[2/3] MT5 Strategy Tester berjalan. Tunggu sampai terminal menutup otomatis.'
  Run-Process $terminal ('/portable /config:"'+$iniPath+'"') $timeout
  $report=Join-Path $root $reportRel
  if (!(Test-Path -LiteralPath $report) -or (Get-Item -LiteralPath $report).Length -eq 0) { throw 'Tidak ada report. Cek Journal MT5, simbol, histori broker, parameter optimasi dan akun demo.' }
  Get-ChildItem -LiteralPath $work -File | Where-Object {$_.Name -like 'report*'} | Copy-Item -Destination $out
  Write-Host "[3/3] Report dibuat MT5: $out" -ForegroundColor Green
  Write-Host 'Buka website, impor report.htm atau report.xml. Untuk optimasi, gunakan inputs.set sebagai basis ekspor.'
  Invoke-Item -LiteralPath $out
} catch {
  Write-Host ("GAGAL: "+$_.Exception.Message) -ForegroundColor Red
  if ($out -and (Test-Path -LiteralPath $out)) {
    $_.ToString() | Out-File -LiteralPath (Join-Path $out 'error.txt') -Encoding utf8
    Write-Host "Log: $out"
  }
  exit 1
}
