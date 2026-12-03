$Host.UI.RawUI.WindowTitle = "QuranMemoriser LAN server"
Set-Location -LiteralPath $PSScriptRoot

Write-Host "Starting QuranMemoriser on your local network..."
Write-Host "Keep this window open while you use the app. Closing it stops the server."
Write-Host

npm run serve:lan

Write-Host
Write-Host "The server stopped. If this was unexpected, read any error above."
Read-Host "Press Enter to close" | Out-Null
