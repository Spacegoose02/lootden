<#
.SYNOPSIS
  Builds LootDen Home (the Xbox mode home app package) into release\LootDen-XboxHome-<version>.zip.

.DESCRIPTION
  Needs Windows with the Windows 10/11 SDK (makeappx.exe, signtool.exe), as on GitHub's windows-latest runners.
  The launcher is compiled with the C# compiler that ships with Windows (.NET Framework 4.x), so no .NET SDK is needed.

  Signing: with LOOTDEN_HOME_PFX (base64 .pfx whose subject is CN=LootDen) and LOOTDEN_HOME_PFX_PASSWORD set, that
  certificate signs the package, so every release has the same one. Without them a new self-signed CN=LootDen
  certificate is made for this build; Install-LootDenHome.ps1 trusts whichever certificate ships in the zip.
#>
[CmdletBinding()]
param(
    [string]$Version,
    [string]$OutDir = (Join-Path $PSScriptRoot 'release')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

if (-not $Version) { $Version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version }
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Version '$Version' isn't x.y.z." }
$packageVersion = "$Version.0"

function Find-SdkTool([string]$name) {
    $tool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\$name" -ErrorAction SilentlyContinue |
        Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
    if (-not $tool) { throw "$name not found. Install the Windows 10/11 SDK." }
    $tool.FullName
}
$makeappx = Find-SdkTool 'makeappx.exe'
$signtool = Find-SdkTool 'signtool.exe'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { throw "The .NET Framework C# compiler wasn't found at $csc." }

$work = Join-Path ([IO.Path]::GetTempPath()) ("lootden-home-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$stage = Join-Path $work 'package'
New-Item -ItemType Directory -Path $stage -Force | Out-Null
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

try {
    # Package layout: manifest (with the version), capability descriptor, assets, public folder, launcher.
    Copy-Item -Path (Join-Path $PSScriptRoot 'Package\*') -Destination $stage -Recurse
    $manifest = Join-Path $stage 'AppxManifest.xml'
    (Get-Content $manifest -Raw).Replace('__VERSION__', $packageVersion) | Set-Content -Path $manifest -Encoding UTF8

    & $csc /nologo /target:winexe /optimize+ /platform:anycpu "/out:$(Join-Path $stage 'LootDenHome.exe')" (Join-Path $PSScriptRoot 'Launcher\Program.cs')
    if ($LASTEXITCODE) { throw "csc failed ($LASTEXITCODE)." }

    $msix = Join-Path $OutDir "LootDen-Home-$Version.msix"
    & $makeappx pack /o /d $stage /p $msix
    if ($LASTEXITCODE) { throw "makeappx failed ($LASTEXITCODE)." }

    # Signing certificate.
    $pfx = Join-Path $work 'LootDen-Home.pfx'
    $cer = Join-Path $OutDir 'LootDen-Home.cer'
    if ($env:LOOTDEN_HOME_PFX) {
        [IO.File]::WriteAllBytes($pfx, [Convert]::FromBase64String($env:LOOTDEN_HOME_PFX))
        $password = $env:LOOTDEN_HOME_PFX_PASSWORD
        $cert = New-Object Security.Cryptography.X509Certificates.X509Certificate2($pfx, $password)
        if ($cert.Subject -ne 'CN=LootDen') { throw "LOOTDEN_HOME_PFX's subject is '$($cert.Subject)', but the manifest's publisher is CN=LootDen." }
        [IO.File]::WriteAllBytes($cer, $cert.Export([Security.Cryptography.X509Certificates.X509ContentType]::Cert))
    }
    else {
        Write-Warning 'No LOOTDEN_HOME_PFX: signing with a new self-signed certificate.'
        $password = [guid]::NewGuid().ToString('N')
        $cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=LootDen' -KeyUsage DigitalSignature `
            -FriendlyName 'LootDen Home' -CertStoreLocation 'Cert:\CurrentUser\My' -NotAfter (Get-Date).AddYears(10) `
            -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
        $secure = ConvertTo-SecureString -String $password -Force -AsPlainText
        Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $secure | Out-Null
        Export-Certificate -Cert $cert -FilePath $cer | Out-Null
        Remove-Item -Path "Cert:\CurrentUser\My\$($cert.Thumbprint)"
    }

    & $signtool sign /fd SHA256 /f $pfx /p $password $msix
    if ($LASTEXITCODE) { throw "signtool failed ($LASTEXITCODE)." }

    # The download: package, certificate and the setup script.
    Copy-Item (Join-Path $PSScriptRoot 'Install-LootDenHome.ps1'), (Join-Path $PSScriptRoot 'Install.cmd') -Destination $OutDir
    $zip = Join-Path $OutDir "LootDen-XboxHome-$Version.zip"
    if (Test-Path $zip) { Remove-Item $zip }
    Compress-Archive -Path $msix, $cer, (Join-Path $OutDir 'Install-LootDenHome.ps1'), (Join-Path $OutDir 'Install.cmd') -DestinationPath $zip
    Write-Host "Built $zip"
}
finally {
    Remove-Item -Path $work -Recurse -Force -ErrorAction SilentlyContinue
}
