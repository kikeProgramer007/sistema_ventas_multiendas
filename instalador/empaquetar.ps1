#Requires -Version 5.1
<#
  Arma el instalador de BITSYS Comercial (BITSYSComercial-x.y.z.exe).
  Se ejecuta en TU PC de desarrollo (Windows), no en la del cliente:

    powershell -ExecutionPolicy Bypass -File instalador\empaquetar.ps1

  Requisitos: Node 22 (el mismo que se empaqueta), npm 11 e Inno Setup 6 o 7 (https://jrsoftware.org/isdl.php).
  Antes de ejecutarlo, cierra el sistema en modo desarrollo (npm run dev / npm run start:dev):
  Windows no deja reemplazar archivos que están en uso.
  Resultado: instalador\salida\BITSYSComercial-<versión>.exe y BITSYSConnect-<versión>.exe
#>
param(
  [ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version = '2.4.1',
  [switch]$UsarDependenciasLocales,
  [switch]$SinPruebas
)
$ErrorActionPreference = 'Stop'
$Raiz = Split-Path -Parent $PSScriptRoot
$Salida = Join-Path $PSScriptRoot 'salida'
$Paquete = Join-Path $Salida ("BITSYS-" + $Version + '-' + [guid]::NewGuid().ToString('N').Substring(0,8))
$Herramientas = Join-Path $PSScriptRoot 'herramientas'

function Paso([string]$texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }
function Ejecutar([string]$carpeta, [string]$programa, [string[]]$argumentos) {
  Push-Location $carpeta
  try {
    & $programa @argumentos
    if ($LASTEXITCODE -ne 0) { throw "Falló: $programa $($argumentos -join ' ') (en $carpeta)" }
  } finally { Pop-Location }
}

Paso 'Verificando herramientas'
$nodeExe = (Get-Command node -ErrorAction Stop).Source
Write-Host "Node $(& node -v) en $nodeExe"
# Inno Setup 6 o 7, instalado para todos los usuarios o solo para el actual (la versión más nueva primero).
$iscc = @("${env:ProgramFiles(x86)}", "$env:ProgramFiles", "$env:LOCALAPPDATA\Programs") |
  Where-Object { $_ -and (Test-Path $_) } |
  ForEach-Object { Get-ChildItem $_ -Directory -Filter 'Inno Setup *' -ErrorAction SilentlyContinue } |
  Sort-Object Name -Descending |
  ForEach-Object { Join-Path $_.FullName 'ISCC.exe' } |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { $iscc = (Get-Command ISCC.exe -ErrorAction SilentlyContinue).Source }
if ($iscc) { Write-Host "Inno Setup en $iscc" }
else { Write-Warning 'No se encontró Inno Setup (6 o 7): se armará la carpeta, pero no el .exe.' }

# El sistema en modo desarrollo bloquea archivos de node_modules (EPERM al reinstalar).
$enUso = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains($Raiz.ToLower()) }
# Vite puede permanecer abierto si no se reinstalan sus dependencias.
if ($UsarDependenciasLocales -and (Test-Path "$Raiz\frontend\node_modules")) {
  $enUso = $enUso | Where-Object { $_.CommandLine -notmatch 'vite[\\/]bin[\\/]vite\.js' }
}
if ($enUso) {
  $enUso | ForEach-Object { Write-Host "  PID $($_.ProcessId): $($_.CommandLine)" -ForegroundColor Yellow }
  throw 'El sistema está corriendo en modo desarrollo (npm run dev / start:dev). Ciérralo (Ctrl+C en esas ventanas) y vuelve a ejecutar.'
}

# npm ci borra node_modules entero; si ya existe, npm install solo cambia lo que falta (más rápido y sin EPERM).
function Instalar([string]$carpeta) {
  if ($UsarDependenciasLocales -and (Test-Path (Join-Path $carpeta "node_modules"))) { return }
  if (Test-Path (Join-Path $carpeta 'node_modules')) { Ejecutar $carpeta 'npm' @('install', '--no-audit', '--no-fund') }
  else { Ejecutar $carpeta 'npm' @('ci', '--no-audit', '--no-fund') }
}

Paso 'Compilando frontend'
Instalar "$Raiz\frontend"
Ejecutar "$Raiz\frontend" 'npm' @('run', 'build')

Paso 'Compilando backend'
Instalar "$Raiz\backend"
Ejecutar "$Raiz\backend" 'npx' @('prisma', 'generate', '--config', 'prisma7.config.ts')
Ejecutar "$Raiz\backend" 'npm' @('run', 'build')
if (-not $SinPruebas) {
  Paso 'Ejecutando pruebas automáticas'
  Ejecutar "$Raiz\backend" 'npm' @('test', '--', '--maxWorkers=3')
  Ejecutar "$Raiz\backend" 'npm' @('run', 'test:e2e','--','--maxWorkers=3')
}

Paso 'Armando la carpeta del paquete'
if (Test-Path -LiteralPath $Paquete) { throw 'La carpeta temporal ya existe' }
$backend = "$Paquete\app\backend"
New-Item -ItemType Directory -Force "$backend\prisma", "$Paquete\app\frontend", "$Paquete\node" | Out-Null
Copy-Item "$Raiz\backend\dist" "$backend\dist" -Recurse
Copy-Item "$Raiz\backend\prisma\migrations" "$backend\prisma\migrations" -Recurse
Copy-Item "$Raiz\backend\package.json", "$Raiz\backend\package-lock.json" $backend
Copy-Item "$Raiz\frontend\dist" "$Paquete\app\frontend\dist" -Recurse

Paso 'Acceso para colaboradores (lanzador e instalador)'
# Lanzador AccesoFarmacia.exe (C#, se compila con el csc.exe que trae Windows)
& powershell -NoProfile -ExecutionPolicy Bypass -File "$Raiz\colaborador\compilar.ps1"
if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el lanzador de colaboradores (colaborador\compilar.ps1).' }
if ($iscc) {
  & $iscc '/Q' "/DVersion=$Version" "$PSScriptRoot\colaborador.iss"
  if ($LASTEXITCODE -ne 0) { throw 'Inno Setup no pudo generar el instalador de colaboradores.' }
  # Va dentro del sistema: el servidor lo ofrece en http://PC:3000/descargas/FarmaciaConnect.exe ("Compartir acceso").
  New-Item -ItemType Directory -Force "$Paquete\app\descargas" | Out-Null
  Copy-Item "$Salida\BITSYSConnect-$Version.exe" "$Paquete\app\descargas\FarmaciaConnect.exe"
  Write-Host "Instalador de colaboradores: $Salida\BITSYSConnect-$Version.exe"
} else {
  Write-Warning 'Sin Inno Setup no se genera el instalador de colaboradores: "Compartir acceso" enviará solo la dirección.'
}
Paso 'Protegiendo el código (ofuscación)'
# Solo en la copia del paquete: el proyecto queda intacto. Quita también los .map y .d.ts.
Ejecutar $Raiz 'node' @("$Raiz\backend\scripts\ofuscar-paquete.mjs", "$backend\dist", "$Paquete\app\frontend\dist\assets")

# Solo las dependencias de producción (incluye el binario de better-sqlite3 para este Node).
# --omit=peer: @prisma/client declara "prisma" y "typescript" como dependencias compañeras y npm las
# instalaría igual (CLI de Prisma, Studio, Postgres embebido, React…, ~250 MB). En el cliente no hacen
# falta: preparar-base aplica las migraciones leyendo los .sql, sin la CLI de Prisma.
Ejecutar $backend 'npm' @('ci', '--omit=dev', '--omit=peer', '--omit=optional', '--prefer-offline')

Paso 'Quitando archivos que no se usan en el cliente'
$modulos = Join-Path $backend 'node_modules'
# El cliente de Prisma trae el motor de consultas de 5 bases de datos; el sistema solo usa SQLite.
$runtimePrisma = Join-Path $modulos '@prisma\client\runtime'
if (Test-Path $runtimePrisma) {
  Get-ChildItem $runtimePrisma -File |
    Where-Object { $_.Name -match '\.(postgresql|mysql|sqlserver|cockroachdb)\.' } |
    Remove-Item -Force
}
# Mapas de código y definiciones de tipos: solo sirven para programar.
Get-ChildItem $modulos -Recurse -File -Include '*.map', '*.d.ts', '*.d.mts', '*.d.cts' -ErrorAction SilentlyContinue |
  Remove-Item -Force -ErrorAction SilentlyContinue
# Verificación: con lo que quedó, el sistema debe poder abrir una base SQLite con Prisma.
Ejecutar $Raiz $nodeExe @("$Raiz\backend\scripts\verificar-paquete.mjs", $backend)
# El mismo node.exe con el que se compiló: así el binario de SQLite coincide.
Copy-Item $nodeExe "$Paquete\node\node.exe"

Paso 'NSSM (para instalar el sistema como servicio de Windows)'
$nssm = Join-Path $Herramientas 'nssm.exe'
# Se descarga una sola vez y queda guardado en instalador\herramientas.
# Versión 2.24-101: la 2.24 puede no arrancar el servicio en Windows 10/11 (ver nssm.cc/bugs).
# nssm.cc a veces está caído: se reintenta y, si no, se usa el paquete de Chocolatey (trae el mismo zip).
if (-not (Test-Path $nssm)) {
  New-Item -ItemType Directory -Force $Herramientas | Out-Null
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $temp = Join-Path $env:TEMP 'farmacia-nssm'
  $fuentes = @(
    @{ Url = 'https://nssm.cc/ci/nssm-2.24-101-g897c7ad.zip'; Chocolatey = $false },
    @{ Url = 'https://community.chocolatey.org/api/v2/package/nssm/2.24.101.20180116'; Chocolatey = $true },
    @{ Url = 'https://nssm.cc/release/nssm-2.24.zip'; Chocolatey = $false }
  )
  foreach ($f in $fuentes) {
    for ($intento = 1; $intento -le 3 -and -not (Test-Path $nssm); $intento++) {
      try {
        Write-Host "Descargando $($f.Url) (intento $intento de 3)"
        if (Test-Path $temp) { Remove-Item $temp -Recurse -Force }
        New-Item -ItemType Directory -Force $temp | Out-Null
        $archivo = Join-Path $temp 'descarga.zip'
        Invoke-WebRequest $f.Url -OutFile $archivo -UseBasicParsing -TimeoutSec 60
        Expand-Archive $archivo -DestinationPath "$temp\a" -Force
        if ($f.Chocolatey) {
          $interno = Get-ChildItem "$temp\a" -Recurse -Filter 'nssm-*.zip' | Select-Object -First 1
          if (-not $interno) { throw 'El paquete no trae el zip de NSSM.' }
          Expand-Archive $interno.FullName -DestinationPath "$temp\b" -Force
        }
        $exe = Get-ChildItem $temp -Recurse -Filter 'nssm.exe' | Where-Object { $_.Directory.Name -eq 'win64' } | Select-Object -First 1
        if (-not $exe) { throw 'La descarga no trae win64\nssm.exe.' }
        Copy-Item $exe.FullName $nssm
        Write-Host "NSSM listo ($($exe.FullName | Split-Path -Parent | Split-Path -Parent | Split-Path -Leaf))"
      } catch {
        Write-Warning "No se pudo: $($_.Exception.Message)"
        Start-Sleep -Seconds 3
      }
    }
    if (Test-Path $nssm) { break }
  }
  if (-not (Test-Path $nssm)) {
    throw "No se pudo descargar NSSM. Descarga 'nssm 2.24-101' de https://nssm.cc/download, copia win64\nssm.exe en $Herramientas y vuelve a ejecutar."
  }
}
Copy-Item $nssm $Paquete
Copy-Item "$PSScriptRoot\instalar.ps1", "$PSScriptRoot\desinstalar.ps1", "$PSScriptRoot\abrir-farmacia.cmd", "$PSScriptRoot\LEEME.txt", "$PSScriptRoot\recursos\farmacia.ico", "$PSScriptRoot\recursos\terminos-y-condiciones.txt" $Paquete
Set-Content "$Paquete\version.txt" $Version

if ($iscc) {
  Paso 'Generando el instalador'
  & $iscc '/Q' "/DVersion=$Version" "/DPaquete=$Paquete" "$PSScriptRoot\farmacia.iss"
  if ($LASTEXITCODE -ne 0) { throw 'Inno Setup no pudo generar el instalador.' }
  Write-Host "`nListo: $Salida\BITSYSComercial-$Version.exe" -ForegroundColor Green
  Write-Host "       $Salida\BITSYSConnect-$Version.exe (también va dentro del sistema)" -ForegroundColor Green
} else {
  Write-Host "`nListo: carpeta $Paquete (instala Inno Setup 6 para generar el .exe)" -ForegroundColor Yellow
}
