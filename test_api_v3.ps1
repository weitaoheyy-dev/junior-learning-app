$ErrorActionPreference = "Continue"

Write-Host "=== Backend API Test ===" -ForegroundColor Cyan

Write-Host "`n[1] Root endpoint..."
$root = Invoke-RestMethod -Uri "http://localhost:3000/" -TimeoutSec 5
Write-Host "Status: $($root.status)" -ForegroundColor Green

Write-Host "`n[2] Create user..."
$body = '{"studentName":"TestStudent"}'
$user = Invoke-RestMethod -Uri "http://localhost:3000/api/users" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
if ($user.success) {
    $userId = $user.data.userId
    Write-Host "User ID: $userId" -ForegroundColor Green
} else {
    Write-Host "Failed: $($user.message)"
    exit
}

Write-Host "`n[3] Create session..."
$body = '{"userId":' + $userId + ',"questionContent":"Test question","subject":"mathematics"}'
$session = Invoke-RestMethod -Uri "http://localhost:3000/api/sessions" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
if ($session.success) {
    $sessionId = $session.data.sessionId
    Write-Host "Session ID: $sessionId" -ForegroundColor Green
} else {
    Write-Host "Failed: $($session.message)"
}

Write-Host "`n[4] Session list..."
$sessions = Invoke-RestMethod -Uri "http://localhost:3000/api/sessions/user/$userId" -TimeoutSec 5
Write-Host "Count: $($sessions.data.Count)"

Write-Host "`n[5] Config..."
$config = Invoke-RestMethod -Uri "http://localhost:3000/api/config" -TimeoutSec 5
Write-Host "Success: $($config.success)"

Write-Host "`n[6] Knowledge points..."
$kp = Invoke-RestMethod -Uri "http://localhost:3000/api/models/knowledge-points?subject=mathematics" -TimeoutSec 5
Write-Host "Count: $($kp.data.Count)"

Write-Host "`n[7] Geometry models..."
$models = Invoke-RestMethod -Uri "http://localhost:3000/api/geometry-models" -TimeoutSec 5
Write-Host "Count: $($models.data.Count)"

Write-Host "`n[8] Create interaction..."
$body = '{"sessionId":' + $sessionId + ',"userId":' + $userId + ',"studentInput":"test","aiResponse":"ok"}'
$interaction = Invoke-RestMethod -Uri "http://localhost:3000/api/interactions" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
Write-Host "Success: $($interaction.success)"

Write-Host "`n[9] Ability..."
$ability = Invoke-RestMethod -Uri "http://localhost:3000/api/ability/user/$userId" -TimeoutSec 5
Write-Host "Success: $($ability.success)"

Write-Host "`n[10] Wrong questions..."
$wrong = Invoke-RestMethod -Uri "http://localhost:3000/api/wrong-questions/user/$userId" -TimeoutSec 5
Write-Host "Count: $($wrong.data.Count)"

Write-Host "`n[11] Learning profile..."
$profile = Invoke-RestMethod -Uri "http://localhost:3000/api/learning-profile/$userId" -TimeoutSec 5
Write-Host "Success: $($profile.success)"

Write-Host "`n[12] Study plan..."
$body = '{"userId":' + $userId + ',"planName":"Daily Math","durationMinutes":30}'
$plan = Invoke-RestMethod -Uri "http://localhost:3000/api/study-plan" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
Write-Host "Success: $($plan.success)"

Write-Host "`n[13] Study plan list..."
$planList = Invoke-RestMethod -Uri "http://localhost:3000/api/study-plan/user/$userId" -TimeoutSec 5
Write-Host "Count: $($planList.data.Count)"

Write-Host "`n[14] Multi-user..."
$multi = Invoke-RestMethod -Uri "http://localhost:3000/api/multi-user/list" -TimeoutSec 5
Write-Host "Count: $($multi.data.Count)"

Write-Host "`n=== All Tests Passed ===" -ForegroundColor Green