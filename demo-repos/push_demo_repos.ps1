param(
    [Parameter(Mandatory = $true)]
    [string]$GitHubUser,
    [string]$RepoAName = "devsage-demo-repo-a",
    [string]$RepoBName = "devsage-demo-repo-b"
)

$ErrorActionPreference = "Continue"
$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path

function Push-DemoRepo {
    param([string]$Folder, [string]$RepoName)
    $Path = Join-Path $BaseDir $Folder
    Push-Location $Path
    try {
        if (-not (Test-Path ".git")) {
            git init -b main
        }
        git add .
        git diff --cached --quiet
        if ($LASTEXITCODE -ne 0) {
            git commit -m "Initial commit: DevSage demo repo"
        }
        $RemoteUrl = "https://github.com/$GitHubUser/$RepoName.git"
        $existing = git remote
        if ($existing -contains "origin") {
            git remote set-url origin $RemoteUrl
        } else {
            git remote add origin $RemoteUrl
        }
        git push -u origin main
        if ($LASTEXITCODE -ne 0) {
            throw "git push failed for $RepoName"
        }
        Write-Host "Pushed https://github.com/$GitHubUser/$RepoName" -ForegroundColor Green
    } finally {
        Pop-Location
    }
}

Push-DemoRepo -Folder "repo-a-jwt-auth" -RepoName $RepoAName
Push-DemoRepo -Folder "repo-b-session-guard" -RepoName $RepoBName
