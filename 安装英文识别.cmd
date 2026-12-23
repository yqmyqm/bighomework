@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; New-Item -ItemType Directory -Force .local | Out-Null; Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata' -OutFile .local/eng.download; if ((Get-FileHash .local/eng.download).Hash -ne '7D4322BD2A7749724879683FC3912CB542F19906C83BCC1A52132556427170B2'){throw 'Unexpected model checksum'}; Move-Item -Force -LiteralPath .local/eng.download -Destination .local/eng.traineddata; Write-Host 'OCR ready.'"
pause
