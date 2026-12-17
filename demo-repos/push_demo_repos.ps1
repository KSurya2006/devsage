param(
    [Parameter(Mandatory = $true)]
    [string]$GitHubUser,
    [string]$RepoAName = "devsage-demo-repo-a",
    [string]$RepoBName = "devsage-demo-repo-b"
)

$ErrorActionPreference = "Stop"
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
        git commit -m "Initial commit: DevSage demo repo" 2>$null
        $RemoteUrl = "https://github.com/$GitHubUser/$RepoName.git"
        git remote remove origin 2>$null
        git remote add origin $RemoteUrl
        git push -u origin main
        Write-Host "Pushed https://github.com/$GitHubUser/$RepoName" -ForegroundColor Green
    } finally {
        Pop-Location
    }
}

Push-DemoRepo -Folder "repo-a-jwt-auth" -RepoName $RepoAName
Push-DemoRepo -Folder "repo-b-session-guard" -RepoName $RepoBName
