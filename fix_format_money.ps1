$f = "Frontend\admin\src\components\OrderManagement\OrderDetail.jsx"
$c = [System.IO.File]::ReadAllText($f)
$c = $c.Replace("{formatMoney(order.walletAmount)}", "{Number(order.walletAmount || 0).toFixed(2)}")
$c = $c.Replace("{formatMoney(order.razorpayAmount)}", "{Number(order.razorpayAmount || 0).toFixed(2)}")
[System.IO.File]::WriteAllText($f, $c)
Write-Host "Done - replaced formatMoney calls"
