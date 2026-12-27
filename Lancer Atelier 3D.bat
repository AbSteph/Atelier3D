@echo off
setlocal
chcp 65001 >nul
title Atelier 3D - Serveur local
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js est requis pour lancer Atelier 3D.
  echo  Installez Node.js 20 ou superieur depuis https://nodejs.org puis relancez ce fichier.
  echo.
  pause
  exit /b 1
)

if not exist "dist\index.html" (
  if not exist "node_modules\vite\package.json" (
    echo Installation des dependances de construction, un instant...
    call npm.cmd ci --no-audit --no-fund
    if errorlevel 1 (
      echo L'installation des dependances a echoue. Verifiez votre connexion Internet puis relancez ce fichier.
      pause
      exit /b 1
    )
  )
  echo Construction de l'interface, un instant...
  call npm.cmd run build
  if errorlevel 1 (
    echo La construction a echoue. Consultez les messages ci-dessus.
    pause
    exit /b 1
  )
)

echo.
echo  Demarrage d'Atelier 3D... La fenetre de l'application va s'ouvrir.
echo  Laissez cette fenetre ouverte. Ctrl+C pour arreter le serveur.
echo.
node server.js
if errorlevel 1 (
  echo.
  echo Le serveur s'est arrete avec une erreur. Consultez les messages ci-dessus.
  pause
)
endlocal
