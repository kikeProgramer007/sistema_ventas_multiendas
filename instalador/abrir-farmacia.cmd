@echo off
rem Abre el sistema como aplicacion (ventana propia, sin barra del navegador).
set URL=http://localhost:3000
for %%E in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
  if exist %%E (
    start "" %%E --app=%URL%
    exit /b
  )
)
start "" %URL%
