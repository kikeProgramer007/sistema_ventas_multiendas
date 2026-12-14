; Instalador del acceso para colaboradores (las demás PCs de la farmacia).
; Lo genera empaquetar.ps1 y queda dentro del sistema: se descarga desde "Compartir acceso".
; Solo instala el lanzador AccesoFarmacia.exe (no el sistema ni la base): no pide ser administrador
; ni toca el firewall de esa PC.

#define MiApp "BITSYS Connect"
#ifndef Version
  #define Version "1.0.0"
#endif

[Setup]
; Distinto del instalador principal: en una misma PC pueden convivir.
AppId={{5E2B7C1D-9A43-4F6E-8D21-7C3A9B0E4F12}
AppName={#MiApp}
AppVersion={#Version}
AppVerName={#MiApp} {#Version}
AppPublisher=Bitsys
VersionInfoVersion={#Version}
DefaultDirName={autopf}\Acceso Farmacia
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableReadyPage=yes
; Sin permisos de administrador: se instala para el usuario actual
PrivilegesRequired=lowest
OutputDir=salida
OutputBaseFilename=BITSYSConnect-{#Version}
SetupIconFile=recursos\farmacia.ico
UninstallDisplayIcon={app}\AccesoFarmacia.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Messages]
WelcomeLabel1=BITSYS Connect
WelcomeLabel2=Esto instala en esta PC el acceso al Sistema de Farmacia.%n%nEl sistema funciona en la PC principal de la farmacia: este acceso la busca solo en la red, aunque cambie su dirección, y abre el sistema en una ventana propia.%n%nEsta PC tiene que estar conectada a la misma red que la PC principal.
FinishedLabel=Listo. Abre el icono "BITSYS Connect" del escritorio para entrar al sistema con tu usuario.

[Files]
Source: "..\colaborador\salida\AccesoFarmacia.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autodesktop}\BITSYS Connect"; Filename: "{app}\AccesoFarmacia.exe"
Name: "{autoprograms}\BITSYS Connect"; Filename: "{app}\AccesoFarmacia.exe"
Name: "{autoprograms}\BITSYS Connect - Buscar el sistema de nuevo"; Filename: "{app}\AccesoFarmacia.exe"; Parameters: "/buscar"

[Run]
Filename: "{app}\AccesoFarmacia.exe"; Description: "Abrir BITSYS Connect"; Flags: postinstall nowait skipifsilent

[Code]
// Solo retirar accesos del usuario que apuntan al lanzador anterior.
procedure RetirarAccesoAnterior(Ruta: String);
var
  Shell, Enlace: Variant;
  Destino: String;
begin
  if not FileExists(Ruta) then Exit;
  try
    Shell := CreateOleObject('WScript.Shell');
    Enlace := Shell.CreateShortcut(Ruta);
    Destino := Enlace.TargetPath;
    if CompareText(Destino, ExpandConstant('{app}\AccesoFarmacia.exe')) = 0 then
      DeleteFile(Ruta);
  except
    Log('No se pudo comprobar el acceso anterior: ' + Ruta);
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then begin
    RetirarAccesoAnterior(ExpandConstant('{userdesktop}\Farmacia.lnk'));
    RetirarAccesoAnterior(ExpandConstant('{userprograms}\Farmacia.lnk'));
    RetirarAccesoAnterior(ExpandConstant('{userprograms}\Farmacia - Buscar el sistema de nuevo.lnk'));
  end;
end;
