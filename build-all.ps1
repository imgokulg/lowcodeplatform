# Builds the frontend, bundles it into the backend and produces a single runnable jar.
#   .\build-all.ps1          -> backend\target\lowcode-platform-*.jar
#   java -jar backend\target\lowcode-platform-*.jar   (UI + API on http://localhost:8080)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

Push-Location "$root\frontend"
if (-not (Test-Path node_modules)) { npm ci }
npm run build
Pop-Location

$static = "$root\backend\src\main\resources\static"
if (Test-Path $static) { Remove-Item "$static\*" -Recurse -Force } else { New-Item -ItemType Directory $static | Out-Null }
Copy-Item "$root\frontend\dist\*" $static -Recurse

mvn -q -s "$root\backend\.mvn\maven-settings.xml" -f "$root\backend\pom.xml" -DskipTests package
Get-ChildItem "$root\backend\target\*.jar" | Where-Object Name -notlike '*original*'
