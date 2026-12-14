#Requires -Version 5.1
<#
  Quita el servicio y la regla del firewall. Los DATOS NO SE BORRAN:
  la base y los respaldos quedan en C:\ProgramData\Farmacia por seguridad.
#>
$ErrorActionPreference = 'Continue'
$Nssm = Join-Path $PSScriptRoot 'nssm.exe'
if (Get-Service 'Farmacia' -ErrorAction SilentlyContinue) {
  Stop-Service 'Farmacia' -Force -ErrorAction SilentlyContinue
  & $Nssm remove 'Farmacia' confirm | Out-Null
}
# Firewall: se quita la única regla que creó el instalador. El tipo de red de Windows nunca se cambió,
# así que el firewall queda exactamente como estaba antes de instalar.
Get-NetFirewallRule -DisplayName 'Sistema de Farmacia' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
Write-Host "Servicio quitado. Los datos siguen en $env:ProgramData\Farmacia"
