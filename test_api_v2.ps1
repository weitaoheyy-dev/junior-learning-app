$ErrorActionPreference = "Continue"

Write-Host "=== Comprehensive Backend API Test ===" -ForegroundColor Cyan

Write-Host "`n[1] Root endpoint..."
$root = Invoke-RestMethod -Uri "http://localhost:3000/" -TimeoutSec 5
Write-Host "Status: $($root.status)" -ForegroundColor Green

Write-Host "`n[2] Create user (correct JSON)..."
$body = @{studentName = "测试学生"} | ConvertTo-Json
$user = Invoke-RestMethod -Uri "http://localhost:3000/api/users" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
if ($user.success) {
    $userId = $user.data.userId
    Write-Host "User created: ID=$userId" -ForegroundColor Green
} else {
    Write-Host "Failed: $($user.message)" -ForegroundColor Red
    exit
}

Write-Host "`n[3] Get user info..."
$getUser = Invoke-RestMethod -Uri "http://localhost:3000/api/users/$userId" -TimeoutSec 5
Write-Host "Name: $($getUser.data.student_name)"

Write-Host "`n[4] Create session (correct JSON with questionContent)..."
$body = @{
    userId = $userId
    questionContent = "已知直线AB平行于CD，EF是截线，角1=60度，求角2=？"
    subject = "mathematics"
} | ConvertTo-Json
$session = Invoke-RestMethod -Uri "http://localhost:3000/api/sessions" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
if ($session.success) {
    $sessionId = $session.data.sessionId
    Write-Host "Session created: ID=$sessionId, Step=$($session.data.currentStep)" -ForegroundColor Green
} else {
    Write-Host "Failed: $($session.message)" -ForegroundColor Red
}

Write-Host "`n[5] Get session list..."
$sessions = Invoke-RestMethod -Uri "http://localhost:3000/api/sessions/user/$userId" -TimeoutSec 5
Write-Host "Sessions: $($sessions.data.Count)"

Write-Host "`n[6] Config API - GET..."
$config = Invoke-RestMethod -Uri "http://localhost:3000/api/config" -TimeoutSec 5
Write-Host "Config success: $($config.success)"

Write-Host "`n[7] Config API - POST test..."
try {
    $configTest = Invoke-RestMethod -Uri "http://localhost:3000/api/config/test" -Method Post -TimeoutSec 5
    Write-Host "Config test: $($configTest.message)"
} catch {
    Write-Host "Config test not available" -ForegroundColor Yellow
}

Write-Host "`n[8] Get knowledge points..."
$kp = Invoke-RestMethod -Uri "http://localhost:3000/api/models/knowledge-points?subject=mathematics" -TimeoutSec 5
Write-Host "KP count: $($kp.data.Count)"

Write-Host "`n[9] Get geometry models..."
$models = Invoke-RestMethod -Uri "http://localhost:3000/api/geometry-models" -TimeoutSec 5
Write-Host "Models: $($models.data.Count)"

Write-Host "`n[10] Create interaction record..."
$body = @{
    sessionId = $sessionId
    userId = $userId
    studentInput = "我的解题步骤：角1=60度"
    aiResponse = "很好，请继续推导"
} | ConvertTo-Json
$interaction = Invoke-RestMethod -Uri "http://localhost:3000/api/interactions" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
Write-Host "Interaction: $($interaction.success)"

Write-Host "`n[11] Get user ability..."
$ability = Invoke-RestMethod -Uri "http://localhost:3000/api/ability/user/$userId" -TimeoutSec 5
Write-Host "Ability: $($ability.success)"

Write-Host "`n[12] Get wrong questions..."
$wrong = Invoke-RestMethod -Uri "http://localhost:3000/api/wrong-questions/user/$userId" -TimeoutSec 5
Write-Host "Wrong questions: $($wrong.data.Count)"

Write-Host "`n[13] Learning profile..."
$profile = Invoke-RestMethod -Uri "http://localhost:3000/api/learning-profile/$userId" -TimeoutSec 5
Write-Host "Profile: $($profile.success)"

Write-Host "`n[14] Create study plan (correct JSON)..."
$body = @{
    userId = $userId
    planName = "每日数学练习"
    durationMinutes = 30
    scheduleType = "daily"
} | ConvertTo-Json
$plan = Invoke-RestMethod -Uri "http://localhost:3000/api/study-plan" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 5
if ($plan.success) {
    Write-Host "Plan created: $($plan.data.planId)" -ForegroundColor Green
} else {
    Write-Host "Plan failed: $($plan.message)" -ForegroundColor Yellow
}

Write-Host "`n[15] Get study plan list..."
$planList = Invoke-RestMethod -Uri "http://localhost:3000/api/study-plan/user/$userId" -TimeoutSec 5
Write-Host "Plans: $($planList.data.Count)"

Write-Host "`n[16] Multi-user API..."
$multi = Invoke-RestMethod -Uri "http://localhost:3000/api/multi-user/list" -TimeoutSec 5
Write-Host "Users: $($multi.data.Count)"

Write-Host "`n=== Test Complete ===" -ForegroundColor Green