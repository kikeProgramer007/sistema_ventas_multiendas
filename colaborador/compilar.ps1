#Requires -Version 5.1
<#
  Compila el lanzador de colaboradores (AccesoFarmacia.exe) con el compilador de C#
  que ya trae Windows (.NET Framework 4.x). No hace falta instalar nada.

  Uso (desde la carpeta del proyecto):
    powershell -ExecutionPolicy Bypass -File colaborador\compilar.ps1

  Resultado: colaborador\salida\AccesoFarmacia.exe
#>
$ErrorActionPreference = 'Stop'
$Aqui = $PSScriptRoot
$Salida = Join-Path $Aqui 'salida'
$Icono = Join-Path $Aqui '..\instalador\recursos\farmacia.ico'

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
if (-not (Test-Path $csc)) { throw 'No se encontró csc.exe de .NET Framework 4 en esta PC.' }
$fw = Split-Path $csc

New-Item -ItemType Directory -Force $Salida | Out-Null
$exe = Join-Path $Salida 'AccesoFarmacia.exe'

$argumentos = @(
  '/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/codepage:65001',
  "/out:$exe",
  '/reference:System.dll', '/reference:System.Core.dll', '/reference:System.Drawing.dll',
  '/reference:System.Windows.Forms.dll', "/reference:$fw\System.Web.Extensions.dll"
)
if (Test-Path $Icono) { $argumentos += "/win32icon:$((Resolve-Path $Icono).Path)" }
$argumentos += (Join-Path $Aqui 'AccesoFarmacia.cs')

# csc avisa que solo soporta hasta C# 5: es esperado (el código está escrito para C# 5).
& $csc @argumentos 2>&1 | Where-Object { $_ -notmatch 'only supports language versions up to C# 5|solo admite versiones de lenguaje hasta C# 5|^\s*$|Microsoft \(R\)|Copyright|This compiler is provided|Este compilador se proporciona|https?://go\.microsoft\.com' }
if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el lanzador.' }
Write-Host "Listo: $exe ($([math]::Round((Get-Item $exe).Length / 1KB)) KB)" -ForegroundColor Green
