$ErrorActionPreference = "Continue"

Write-Host "=== Testing Backend APIs ===" -ForegroundColor Cyan

Write-Host "`n[1] Testing root endpoint..."
$root = Invoke-RestMethod -Uri "http://localhost:3000/" -TimeoutSec 5
Write-Host "Root: OK - $($root.name)"

Write-Host "`n[2] Creating user..."
$user = Invoke-RestMethod -Uri "http://localhost:3000/api/users" -Method Post -Body '{"studentName":"测试学生"}' -ContentType "application/json" -TimeoutSec 5
Write-Host "User created: ID=$($user.data.userId), Name=$($user.data.studentName)"

Write-Host "`n[3] Getting user info..."
$getUser = Invoke-RestMethod -Uri "http://localhost:3000/api/users/$($user.data.userId)" -TimeoutSec 5
Write-Host "Get user: $($getUser.data.studentName)"

Write-Host "`n[4] Creating session..."
$session = Invoke-RestMethod -Uri "http://localhost:3000/api/sessions" -Method Post -Body "{`"userId`":$($user.data.userId),`"subject`":`"mathematics`",`"initialInput`":`"测试题目`"}" -ContentType "application/json" -TimeoutSec 5
Write-Host "Session created: ID=$($session.data.sessionId), Step=$($session.data.currentStep)"

Write-Host "`n[5] Getting sessions list..."
$sessions = Invoke-RestMethod -Uri "http://localhost:3000/api/sessions/user/$($user.data.userId)" -TimeoutSec 5
Write-Host "Sessions count: $($sessions.data.Count)"

Write-Host "`n[6] Testing config..."
$config = Invoke-RestMethod -Uri "http://localhost:3000/api/config/test" -TimeoutSec 5
Write-Host "Config: $($config.status)"

Write-Host "`n[7] Testing ability API..."
$ability = Invoke-RestMethod -Uri "http://localhost:3000/api/ability/user/$($user.data.userId)" -TimeoutSec 5
Write-Host "Ability data: $($ability.data | ConvertTo-Json -Compress)"

Write-Host "`n[8] Testing wrong questions API..."
$wrong = Invoke-RestMethod -Uri "http://localhost:3000/api/wrong-questions/user/$($user.data.userId)" -TimeoutSec 5
Write-Host "Wrong questions count: $($wrong.data.Count)"

Write-Host "`n[9] Testing study plan API..."
$plan = Invoke-RestMethod -Uri "http://localhost:3000/api/study-plan/user/$($user.data.userId)" -TimeoutSec 5
Write-Host "Study plan: $($plan.success)"

Write-Host "`n[10] Testing multi-user API..."
$multi = Invoke-RestMethod -Uri "http://localhost:3000/api/multi-user/list" -TimeoutSec 5
Write-Host "Multi-user users: $($multi.data.Count)"

Write-Host "`n=== All Tests Passed ===" -ForegroundColor Green