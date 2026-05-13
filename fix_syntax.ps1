$filePath = "c:\Users\Ankur Kushwaha\Desktop\lucent-app\Frontend\website\src\app\refund\[orderId]\page.js"
$content = Get-Content -LiteralPath $filePath
$newContent = $content[0..638] + $content[640..($content.Length - 1)]
$newContent | Set-Content -LiteralPath $filePath -Encoding UTF8
