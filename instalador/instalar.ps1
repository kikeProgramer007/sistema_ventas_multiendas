#Requires -Version 5.1
#Requires -RunAsAdministrator
<#
  Configura el Sistema de Farmacia en la PC del cliente. Lo ejecuta el instalador
  (también sirve para reparar o actualizar: se puede correr las veces que haga falta).

  - Datos (base, respaldos, registros y configuración): C:\ProgramData\Farmacia
  - Servicio de Windows "Farmacia": arranca solo al encender la PC
  - Firewall: abre el puerto para que entren las otras PCs de la red
#>
param(
  [string]$Datos = "$env:ProgramData\Farmacia",
  [int]$Puerto = 3000
)
$ErrorActionPreference = 'Stop'
$App = $PSScriptRoot
$Node = Join-Path $App 'node\node.exe'
$Nssm = Join-Path $App 'nssm.exe'
$Main = Join-Path $App 'app\backend\dist\main.js'
$Servicio = 'Farmacia'

New-Item -ItemType Directory -Force $Datos, "$Datos\logs", "$Datos\respaldos" | Out-Null
Start-Transcript -Path "$Datos\logs\instalacion.log" -Append | Out-Null
try {
  # 1) Configuración (.env): se crea una sola vez con una clave secreta propia de esta instalación.
  $env_ = Join-Path $Datos '.env'
  if (-not (Test-Path $env_)) {
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secreto = [Convert]::ToBase64String($bytes)
    $ruta = $Datos -replace '\\', '/'
    $lineas = @(
      "PORT=$Puerto",
      "DATABASE_URL=`"file:$ruta/farmacia.db`"",
      "JWT_SECRET=`"$secreto`"",
      "SWAGGER=false",
      "TRUST_PROXY=false",
      "RESPALDOS_DIR=`"$ruta/respaldos`"",
      "RESPALDOS_CONSERVAR=30"
    )
    [IO.File]::WriteAllLines($env_, $lineas, (New-Object Text.UTF8Encoding $false))
    Write-Host 'Configuración creada.'
  }

  # 2) Detener el servicio si ya existe (actualización). Si quedó trabado, se cierra su node.exe.
  if (Get-Service $Servicio -ErrorAction SilentlyContinue) {
    Stop-Service $Servicio -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
  }
  Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ExecutablePath -eq $Node } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

  # 2b) Puerto: el de la configuración; si otro programa lo ocupa (ej: un servicio de Windows en el 3000),
  #     se elige uno libre y se guarda. Todo lo demás (firewall, acceso directo, COMO-ENTRAR) usa ese puerto.
  $lineaPuerto = Select-String -Path $env_ -Pattern '^PORT=(\d+)' | Select-Object -First 1
  if ($lineaPuerto) { $Puerto = [int]$lineaPuerto.Matches[0].Groups[1].Value }
  $ocupado = { param($p) [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) }
  if (& $ocupado $Puerto) {
    $libre = @(3000, 3080, 3081, 3082, 3090, 8080, 8081, 8090) | Where-Object { -not (& $ocupado $_) } | Select-Object -First 1
    if (-not $libre) { throw 'No se encontró un puerto libre (3000, 3080-3082, 3090, 8080, 8081, 8090).' }
    Write-Host "El puerto $Puerto está ocupado por otro programa: se usará el $libre."
    $Puerto = $libre
    $contenido = [IO.File]::ReadAllLines($env_) | ForEach-Object { if ($_ -match '^PORT=') { "PORT=$Puerto" } else { $_ } }
    [IO.File]::WriteAllLines($env_, $contenido, (New-Object Text.UTF8Encoding $false))
  }
  Write-Host "Puerto del sistema: $Puerto"
  $abrir = Join-Path $App 'abrir-farmacia.cmd'
  if (Test-Path $abrir) {
    $cmd = [IO.File]::ReadAllText($abrir) -replace 'set URL=http://localhost:\d+', "set URL=http://localhost:$Puerto"
    [IO.File]::WriteAllText($abrir, $cmd, (New-Object Text.ASCIIEncoding))
  }

  # 3) Base de datos: crea o actualiza las tablas y carga los datos iniciales.
  #    Antes de actualizar, una copia de seguridad.
  $db = Join-Path $Datos 'farmacia.db'
  if (Test-Path $db) {
    $copia = Join-Path $Datos ("respaldos\antes-de-actualizar_{0:yyyy-MM-dd_HHmmss_fff}.db" -f (Get-Date))
    & $Node (Join-Path $App 'app\backend\dist\sistema\instalacion\respaldar-base.js') $db $copia
    if ($LASTEXITCODE -ne 0) { throw 'La copia de seguridad no pudo validarse. No se aplicaron migraciones.' }
  }
  Push-Location $Datos
  try {
    & $Node (Join-Path $App 'app\backend\dist\sistema\instalacion\preparar-base.js')
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar la base de datos.' }
  } finally { Pop-Location }

  # 4) Servicio de Windows con NSSM (se reinicia solo si se cae)
  if (-not (Get-Service $Servicio -ErrorAction SilentlyContinue)) {
    & $Nssm install $Servicio $Node | Out-Null
  }
  & $Nssm set $Servicio Application $Node | Out-Null
  # La ruta tiene espacios (C:\Program Files): PowerShell 5.1 pierde las comillas al pasarla a nssm
  # y node recibía solo "C:\Program". Se escribe directo en el registro del servicio, con comillas.
  Set-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Services\$Servicio\Parameters" -Name AppParameters -Value "`"$Main`""
  & $Nssm set $Servicio AppDirectory $Datos | Out-Null
  & $Nssm set $Servicio DisplayName 'BITSYS Comercial' | Out-Null
  & $Nssm set $Servicio Description 'Servidor de BITSYS Comercial (ventas, inventario y reportes).' | Out-Null
  & $Nssm set $Servicio Start SERVICE_AUTO_START | Out-Null
  & $Nssm set $Servicio AppStdout "$Datos\logs\farmacia.log" | Out-Null
  & $Nssm set $Servicio AppStderr "$Datos\logs\farmacia.log" | Out-Null
  & $Nssm set $Servicio AppRotateFiles 1 | Out-Null
  & $Nssm set $Servicio AppRotateBytes 5000000 | Out-Null
  & $Nssm set $Servicio AppExit Default Restart | Out-Null
  & $Nssm set $Servicio AppRestartDelay 3000 | Out-Null
  # Windows 10/11: sin esto NSSM 2.24 puede no arrancar el servicio (la 2.24-101 ya lo corrige; no molesta).
  Set-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Services\$Servicio\Parameters" -Name AppNoConsole -Value 1 -Type DWord
  Start-Service $Servicio -ErrorAction Stop

  # 5) Firewall: permitir que entren las otras PCs de la red local (no desde internet).
  #    -Profile Any: Windows marca casi todas las redes Wi-Fi como "Públicas"; con solo Privada/Dominio
  #    las otras PCs no podían entrar. -RemoteAddress LocalSubnet: solo equipos de la misma red local.
  #    No se cambia el tipo de red de Windows: al desinstalar se quita solo esta regla y todo queda como estaba.
  #    Se rehace siempre por si cambió el puerto.
  Get-NetFirewallRule -DisplayName 'Sistema de Farmacia' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -DisplayName 'Sistema de Farmacia' -Description 'Sistema de Farmacia: acceso desde las PCs de la red local' -Direction Inbound -Protocol TCP -LocalPort $Puerto -Action Allow -Profile Any -RemoteAddress LocalSubnet | Out-Null

  # 6) Esperar a que responda
  $listo = $false
  for ($i = 0; $i -lt 30 -and -not $listo; $i++) {
    # 127.0.0.1 y sin proxy: con "localhost" Windows puede ir por el proxy de la red o por IPv6
    # (el sistema escucha en IPv4) y la verificación se quedaba esperando aunque el sistema funcionara.
    try {
      $peticion = [Net.HttpWebRequest]::Create("http://127.0.0.1:$Puerto/api/salud")
      $peticion.Proxy = $null
      $peticion.Timeout = 2000
      $respuesta = $peticion.GetResponse()
      $listo = [int]$respuesta.StatusCode -eq 200
      $respuesta.Close()
    } catch { Start-Sleep -Seconds 1 }
  }
  if (-not $listo) { throw "El servicio no respondió. Revisa $Datos\logs\farmacia.log" }

  # 7) Cómo entrar desde las otras PCs.
  #    Solo las IPs de la red real (con puerta de enlace), sin adaptadores virtuales (VirtualBox, WSL, Hyper-V, VPN).
  $virtuales = 'VirtualBox|VMware|Hyper-V|vEthernet|WSL|Loopback|Bluetooth|TAP|VPN|Tailscale|ZeroTier'
  $ips = @(Get-NetIPConfiguration -ErrorAction SilentlyContinue |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' -and "$($_.InterfaceAlias) $($_.InterfaceDescription)" -notmatch $virtuales } |
    ForEach-Object { $_.IPv4Address.IPAddress } | Where-Object { $_ -and $_ -notlike '169.254.*' })
  if (-not $ips) {
    $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notmatch $virtuales } | ForEach-Object { $_.IPAddress })
  }
  $principal = if ($ips) { $ips[0] } else { $env:COMPUTERNAME }
  $texto = @(
    'SISTEMA DE FARMACIA - CÓMO ENTRAR',
    '',
    "En esta PC:            http://localhost:$Puerto",
    "Desde otras PCs:       http://$($env:COMPUTERNAME):$Puerto"
  ) + ($ips | ForEach-Object { "                       http://${_}:$Puerto" }) + @(
    '',
    'RECOMENDADO para las otras PCs: instalar Farmacia Connect. Busca solo esta PC',
    'aunque cambie su dirección y abre el sistema en una ventana propia:',
    "  http://${principal}:$Puerto/descargas/FarmaciaConnect.exe",
    '  (o, dentro del sistema: menú del usuario > Compartir acceso, para enviarlo por WhatsApp)',
    '',
    'Primer ingreso: registra tu tienda y administrador en esta PC.',
    "Respaldos diarios: $Datos\respaldos"
  )
  [IO.File]::WriteAllLines((Join-Path $Datos 'COMO-ENTRAR.txt'), $texto, (New-Object Text.UTF8Encoding $true))
  $texto | ForEach-Object { Write-Host $_ }
} finally {
  Stop-Transcript | Out-Null
}
