@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$s=Read-Host 'Paste new DeepSeek API Key (hidden)' -AsSecureString; $v=[Net.NetworkCredential]::new('', $s).Password.Trim(); if($v.Length -lt 12){Write-Host 'Invalid or cancelled. Nothing changed.';exit 1}; [Environment]::SetEnvironmentVariable('DEEPSEEK_API_KEY',$v,'User'); Write-Host 'Saved. Restart PaperMind.'"
pause
