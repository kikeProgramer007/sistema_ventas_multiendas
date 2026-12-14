; Instalador de BITSYS Comercial (Inno Setup 6 o 7).
; No se compila a mano: lo hace empaquetar.ps1 después de armar la carpeta salida\Farmacia.
;
; El mismo instalador sirve para instalar por primera vez y para actualizar (se ejecuta encima).
; Detecta solo qué caso es y lo explica con palabras simples:
;   - Instalación nueva: pide aceptar los términos.
;   - Actualización (versión más nueva): "se actualizará de 2.2.0 a 2.3.0, tus datos se conservan",
;     botón "Actualizar", sin volver a pedir los términos.
;   - Misma versión: "Reparar" (vuelve a configurar servicio, firewall y accesos; no toca los datos).
;   - Versión más vieja: pide confirmación (solo si lo indicó Bitsys).

#define MiApp "BITSYS Comercial"
; No cambiar: es lo que permite instalar encima de la versión anterior.
#define MiAppId "B6C1E3A2-5F4D-4C8B-9A7E-2D1F0C3B4A59"
#ifndef Version
  #define Version "2.0.0"
#endif

[Setup]
; {{ = una llave literal: queda AppId={B6C1E3A2-5F4D-4C8B-9A7E-2D1F0C3B4A59}, igual que siempre.
AppId={{{#MiAppId}}
AppName={#MiApp}
AppVersion={#Version}
AppVerName={#MiApp} {#Version}
AppPublisher=Bitsys
VersionInfoVersion={#Version}
DefaultDirName={autopf}\Farmacia
DisableProgramGroupPage=yes
; Bienvenida con el texto de cada caso (nueva / actualizar / reparar)
DisableWelcomePage=no
OutputDir=salida
OutputBaseFilename=BITSYSComercial-{#Version}
SetupIconFile=recursos\farmacia.ico
; Pantalla "Acuerdo de licencia": hay que aceptar los términos para continuar (solo al instalar por primera vez).
LicenseFile=recursos\terminos-y-condiciones.txt
UninstallDisplayIcon={app}\farmacia.ico
Compression=lzma2/max
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Files]
Source: "{#Paquete}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{commondesktop}\BITSYS Comercial"; Filename: "{app}\abrir-farmacia.cmd"; IconFilename: "{app}\farmacia.ico"
Name: "{commonprograms}\BITSYS Comercial"; Filename: "{app}\abrir-farmacia.cmd"; IconFilename: "{app}\farmacia.ico"
Name: "{commonprograms}\BITSYS Comercial - Cómo entrar desde otras PCs"; Filename: "{commonappdata}\Farmacia\COMO-ENTRAR.txt"

[Run]
Filename: "{app}\abrir-farmacia.cmd"; Description: "Abrir BITSYS Comercial"; Flags: postinstall nowait skipifsilent shellexec

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\desinstalar.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "QuitarServicio"

[Code]
const
  NUEVA = 0;
  ACTUALIZAR = 1;
  REPARAR = 2;
  VOLVER_ATRAS = 3;

var
  VersionInstalada: String;
  Modo: Integer;

// Versión ya instalada (la deja Inno Setup en el registro de "Aplicaciones"). Vacío = no hay.
function LeerVersionInstalada(): String;
var
  Clave, Valor: String;
begin
  Result := '';
  Clave := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{' + '{#MiAppId}' + '}_is1';
  if IsWin64 and RegQueryStringValue(HKLM64, Clave, 'DisplayVersion', Valor) then
    Result := Valor
  else if RegQueryStringValue(HKLM32, Clave, 'DisplayVersion', Valor) then
    Result := Valor;
end;

// Saca el primer número de "2.3.0" y lo quita del texto.
function SiguienteNumero(var Texto: String): Integer;
var
  P: Integer;
begin
  P := Pos('.', Texto);
  if P = 0 then
  begin
    Result := StrToIntDef(Texto, 0);
    Texto := '';
  end
  else
  begin
    Result := StrToIntDef(Copy(Texto, 1, P - 1), 0);
    Delete(Texto, 1, P);
  end;
end;

// > 0 si A es más nueva que B.
function CompararVersiones(A, B: String): Integer;
var
  I, X, Y: Integer;
begin
  Result := 0;
  for I := 1 to 3 do
  begin
    X := SiguienteNumero(A);
    Y := SiguienteNumero(B);
    if X <> Y then
    begin
      Result := X - Y;
      Exit;
    end;
  end;
end;

function InitializeSetup(): Boolean;
var
  Comparacion: Integer;
begin
  Result := True;
  VersionInstalada := LeerVersionInstalada();
  if VersionInstalada = '' then
    Modo := NUEVA
  else
  begin
    Comparacion := CompararVersiones('{#Version}', VersionInstalada);
    if Comparacion > 0 then
      Modo := ACTUALIZAR
    else if Comparacion = 0 then
      Modo := REPARAR
    else
    begin
      Modo := VOLVER_ATRAS;
      Result := MsgBox(
        'Esta PC ya tiene la versión ' + VersionInstalada + ' de BITSYS Comercial, que es MÁS NUEVA que este instalador ({#Version}).' + #13#10#13#10 +
        'Volver a una versión anterior solo se hace si te lo indicó Bitsys (antes hay que restaurar el respaldo de la base).' + #13#10#13#10 +
        '¿Instalar igual la versión {#Version}?',
        mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
    end;
  end;
end;

procedure InitializeWizard();
begin
  case Modo of
    ACTUALIZAR:
      begin
        WizardForm.Caption := 'Actualizar - {#MiApp}';
        WizardForm.WelcomeLabel1.Caption := 'Actualizar BITSYS Comercial';
        WizardForm.WelcomeLabel2.Caption :=
          'Se actualizará de la versión ' + VersionInstalada + ' a la versión {#Version}.' + #13#10#13#10 +
          'Tus datos se conservan: antes de actualizar se hace un respaldo automático de la base.' + #13#10#13#10 +
          'Durante unos minutos el sistema no estará disponible en ninguna PC. Pide que no se registren ventas mientras tanto.';
      end;
    REPARAR:
      begin
        WizardForm.Caption := 'Reparar - {#MiApp}';
        WizardForm.WelcomeLabel1.Caption := 'Reparar BITSYS Comercial';
        WizardForm.WelcomeLabel2.Caption :=
          'Esta PC ya tiene la versión {#Version}.' + #13#10#13#10 +
          'Se volverá a instalar la misma versión para reparar el servicio, el acceso desde otras PCs y los accesos directos.' + #13#10#13#10 +
          'Tus datos no se tocan.';
      end;
    VOLVER_ATRAS:
      begin
        WizardForm.Caption := 'Volver a la versión {#Version} - {#MiApp}';
        WizardForm.WelcomeLabel1.Caption := 'Volver a una versión anterior';
        WizardForm.WelcomeLabel2.Caption :=
          'Se reemplazará la versión ' + VersionInstalada + ' por la versión {#Version}.' + #13#10#13#10 +
          'Antes se hace un respaldo automático de la base.';
      end;
  else
    begin
      WizardForm.WelcomeLabel1.Caption := 'Instalar BITSYS Comercial';
      WizardForm.WelcomeLabel2.Caption :=
        'Se instalará BITSYS Comercial {#Version} en esta PC.' + #13#10#13#10 +
        'Esta será la PC principal: guarda los datos y las demás PCs de la tienda entran a ella por la red.' + #13#10#13#10 +
        'Incluye 30 días de prueba. Para activarlo, usa el serial que te entregó Bitsys.';
    end;
  end;
end;

// Al actualizar o reparar no se vuelven a pedir los términos (ya se aceptaron al instalar).
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (Modo <> NUEVA) and (PageID = wpLicense);
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpReady then
  begin
    if Modo = ACTUALIZAR then WizardForm.NextButton.Caption := 'Actualizar'
    else if Modo = REPARAR then WizardForm.NextButton.Caption := 'Reparar';
  end;

  if CurPageID = wpFinished then
  begin
    if Modo = ACTUALIZAR then
    begin
      WizardForm.FinishedHeadingLabel.Caption := 'Actualización completada';
      WizardForm.FinishedLabel.Caption :=
        'BITSYS Comercial se actualizó a la versión {#Version}. Tus datos se conservaron.' + #13#10#13#10 +
        'En las demás PCs aparecerá el aviso "El sistema se actualizó · Recargar" (o recarguen con Ctrl+F5).';
    end
    else if Modo = REPARAR then
    begin
      WizardForm.FinishedHeadingLabel.Caption := 'Reparación completada';
      WizardForm.FinishedLabel.Caption := 'BITSYS Comercial {#Version} quedó reparado. Tus datos no se tocaron.';
    end
    else if Modo = NUEVA then
      WizardForm.FinishedLabel.Caption :=
        'BITSYS Comercial quedó instalado.' + #13#10#13#10 +
        'Primer ingreso: registra tu tienda y administrador en esta PC.' + #13#10 +
        'Para entrar desde otras PCs, en el sistema: menú del usuario → Compartir acceso.';
  end;
end;

// Actualización: detener el servicio antes de copiar (libera node.exe y los archivos).
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Codigo: Integer;
begin
  Exec(ExpandConstant('{sys}\sc.exe'), 'stop Farmacia', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Sleep(2000);
  Result := '';
end;

// Después de copiar: configurar base, servicio y firewall. Si falla, avisar con el registro.
procedure CurStepChanged(CurStep: TSetupStep);
var
  Codigo: Integer;
begin
  if CurStep = ssPostInstall then
  begin
    WizardForm.StatusLabel.Caption := 'Configurando la base de datos y el servicio...';
    if not Exec('powershell.exe', '-NoProfile -ExecutionPolicy Bypass -File "' + ExpandConstant('{app}\instalar.ps1') + '"',
      '', SW_HIDE, ewWaitUntilTerminated, Codigo) or (Codigo <> 0) then
      MsgBox('No se pudo terminar la configuración.' + #13#10 +
        'Revisa el registro en ' + ExpandConstant('{commonappdata}') + '\Farmacia\logs\instalacion.log', mbError, MB_OK);
  end;
end;
