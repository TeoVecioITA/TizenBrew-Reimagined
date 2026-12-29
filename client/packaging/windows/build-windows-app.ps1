$ErrorActionPreference = 'Stop'

$client = Split-Path (Split-Path $PSScriptRoot)
$service = Join-Path $client 'services\tizenbrew-installer-service'
$ui = Join-Path $client 'ui'
$launcher = $PSScriptRoot
$serviceExe = Join-Path $client 'dist\TizenBrewInstaller.exe'
$appExe = Join-Path $client 'dist\TizenBrew-Reimagined_Windows_x64.exe'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path -LiteralPath $csc)) {
    $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $csc)) { throw 'The Windows .NET Framework C# compiler was not found.' }

Push-Location $service
try { npm run build; if ($LASTEXITCODE -ne 0) { throw 'Service build failed.' } }
finally { Pop-Location }

Push-Location $ui
try { npm run build; if ($LASTEXITCODE -ne 0) { throw 'UI build failed.' } }
finally { Pop-Location }

Push-Location $client
try {
    & (Join-Path $client 'node_modules\.bin\pkg.cmd') -C GZip . --targets node22-win-x64 --no-bytecode --public
    if ($LASTEXITCODE -ne 0) { throw 'Windows service packaging failed.' }
}
finally { Pop-Location }

if (-not (Test-Path -LiteralPath $serviceExe)) { throw "Packaged service not found: $serviceExe" }
$icon = Join-Path $launcher 'TizenBrewReimagined.ico'
$source = Join-Path $launcher 'TizenBrewReimaginedLauncher.cs'
$args = @(
    '/nologo',
    '/target:winexe',
    '/platform:anycpu',
    '/reference:System.dll',
    '/reference:System.Core.dll',
    '/reference:System.Drawing.dll',
    '/reference:System.Windows.Forms.dll',
    "/win32icon:$icon",
    "/resource:$serviceExe,TizenBrewReimagined.Service.exe",
    "/out:$appExe",
    $source
)
& $csc @args
if ($LASTEXITCODE -ne 0) { throw 'Windows launcher compilation failed.' }
Write-Host "Built: $appExe"
