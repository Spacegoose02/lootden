<#
.SYNOPSIS
  Installs LootDen Home, which lets you pick LootDen under Settings > Gaming > Xbox mode > Choose home app.

.DESCRIPTION
  To be listed under Choose home app, a package needs Microsoft's restricted "gaming home" capability. Outside
  Developer Mode, Windows only accepts that capability with a descriptor signed by Microsoft. Windows checks it only
  while the package installs, so this script:

    1. trusts LootDen Home's signing certificate (LocalMachine\TrustedPeople),
    2. turns Developer Mode on (HKLM\...\AppModelUnlock\AllowDevelopmentWithoutDevLicense = 1),
    3. installs LootDen Home.msix,
    4. puts Developer Mode back exactly as it was, even if the install fails.

  It asks for administrator approval once. The LootDen desktop app itself must already be installed; LootDen Home only
  starts it full screen, and LootDen keeps updating itself as before.

  The same approach, and the gaming home capability descriptor, come from Scarlett (MIT licence,
  https://github.com/Eltarras/scarlett).

.PARAMETER Uninstall
  Removes LootDen Home. Choose another home app in Xbox mode settings first.
#>
[CmdletBinding()]
param([switch]$Uninstall, [switch]$Elevated)

$ErrorActionPreference = 'Stop'
# The admin copy runs in its own window: keep it open so its messages can be read.
trap {
    Write-Host "LootDen Home setup failed: $_" -ForegroundColor Red
    if ($Elevated) { Read-Host 'Press Enter to close' | Out-Null }
    exit 1
}
$here = Split-Path -Parent $PSCommandPath
$packageName = 'LootDen.Home'

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    (New-Object Security.Principal.WindowsPrincipal $id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if ($Uninstall) {
    $installed = Get-AppxPackage -Name $packageName
    if (-not $installed) { Write-Host 'LootDen Home is not installed.'; return }
    $installed | Remove-AppxPackage
    Write-Host 'LootDen Home removed. Xbox mode goes back to the Xbox app as its home.'
    return
}

# ---- Checks -------------------------------------------------------------------------------------------------------
$cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$build = [int]$cv.CurrentBuildNumber
$ubr = [int]$cv.UBR
if ($build -lt 26100 -or ($build -eq 26100 -and $ubr -lt 7019)) {
    throw "Windows $build.$ubr is too old. Xbox mode home apps need Windows 11 24H2 build 26100.7019 or later. Run Windows Update, then try again."
}
$oem = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\OEM' -ErrorAction SilentlyContinue
if (-not $oem -or $oem.DeviceForm -ne 46) {
    Write-Warning 'This PC does not report the handheld edition of Xbox mode, which is where Choose home app appears. LootDen Home will install, but may not be offered until that option exists.'
}

$msix = Get-ChildItem -Path $here -Filter 'LootDen-Home-*.msix' | Sort-Object Name | Select-Object -Last 1
$cer = Join-Path $here 'LootDen-Home.cer'
if (-not $msix) { throw "LootDen-Home-*.msix is missing next to this script. Download the LootDen-XboxHome zip again." }
if (-not (Test-Path $cer)) { throw "LootDen-Home.cer is missing next to this script. Download the LootDen-XboxHome zip again." }

# ---- The admin part: certificate, Developer Mode for the install, then put it back ---------------------------------
if (-not (Test-Admin)) {
    Write-Host 'Asking Windows for administrator approval (to trust the certificate and turn on Developer Mode while LootDen Home installs)...'
    $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -ArgumentList @(
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Elevated')
    exit $p.ExitCode
}

$cert = New-Object Security.Cryptography.X509Certificates.X509Certificate2 $cer
if (-not (Get-ChildItem Cert:\LocalMachine\TrustedPeople | Where-Object Thumbprint -eq $cert.Thumbprint)) {
    Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
    Write-Host "Trusted LootDen Home's signing certificate ($($cert.Thumbprint))."
}

$devKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
$devValue = 'AllowDevelopmentWithoutDevLicense'
if (-not (Test-Path $devKey)) { New-Item -Path $devKey -Force | Out-Null }
$previous = (Get-ItemProperty -Path $devKey -Name $devValue -ErrorAction SilentlyContinue).$devValue
$changed = $previous -ne 1
try {
    if ($changed) {
        Set-ItemProperty -Path $devKey -Name $devValue -Value 1 -Type DWord
        Write-Host 'Developer Mode on while LootDen Home installs...'
    }
    Add-AppxPackage -Path $msix.FullName -ForceApplicationShutdown
    Write-Host "Installed $($msix.Name)."
}
finally {
    if ($changed) {
        if ($null -eq $previous) { Remove-ItemProperty -Path $devKey -Name $devValue -ErrorAction SilentlyContinue }
        else { Set-ItemProperty -Path $devKey -Name $devValue -Value $previous -Type DWord }
        Write-Host 'Developer Mode put back as it was.'
    }
}

Write-Host ''
Write-Host 'Done. In Settings > Gaming > Xbox mode > Choose home app, pick LootDen.'
if ($Elevated) { Read-Host 'Press Enter to close' | Out-Null }
