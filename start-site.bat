@echo off
chcp 65001 >nul
title I-agency — сайт
rem Запуск сайта I-agency на этом компьютере: http://localhost:3000
rem Сайт доступен только с этого ПК (127.0.0.1). Закрыть сайт — закрыть это окно или Ctrl+C.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Не найден Node.js — без него сайт не запустится.
  echo Скачайте версию LTS 22.5 или новее с https://nodejs.org , установите и запустите этот файл снова.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Первый запуск: устанавливаю зависимости, это займёт пару минут...
  call npm install
  if errorlevel 1 (
    echo.
    echo Не получилось установить зависимости. Проверьте интернет и запустите файл снова.
    pause
    exit /b 1
  )
)

if not exist "data\" mkdir data

echo.
echo Запускаю сайт. Через несколько секунд он откроется в браузере: http://localhost:3000
echo Админка: http://localhost:3000/admin  (аккаунт: npm run admin -- add ЛОГИН)
echo.
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 8; Start-Process 'http://127.0.0.1:3000'"
call npm run dev
pause
