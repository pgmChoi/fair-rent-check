$log = Join-Path $env:TEMP 'fair-rent-port_log.txt'
"[before]" | Out-File $log -Encoding utf8
$owners = @(Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
foreach ($o in $owners) {
  "listener PID $o alive=" + [bool](Get-Process -Id $o -ErrorAction SilentlyContinue) | Out-File $log -Append -Encoding utf8
  Get-CimInstance Win32_Process -Filter "ParentProcessId=$o" | ForEach-Object {
    "child $($_.ProcessId) $($_.Name) $($_.CommandLine)" | Out-File $log -Append -Encoding utf8
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
  Stop-Process -Id $o -Force -ErrorAction SilentlyContinue
}
Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Where-Object { $_.CommandLine -match 'uvicorn|multiprocessing|spawn_main' } | ForEach-Object {
  "python $($_.ProcessId) $($_.CommandLine)" | Out-File $log -Append -Encoding utf8
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2
"[after]" | Out-File $log -Append -Encoding utf8
Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Format-Table -AutoSize | Out-String | Out-File $log -Append -Encoding utf8
