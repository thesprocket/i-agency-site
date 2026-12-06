@echo off
chcp 65001 >nul
title I-agency — администраторы
rem Создать администратора или сменить ему пароль. Пароль вводится в этом окне и на экране не виден.
setlocal EnableDelayedExpansion
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Не найден Node.js. Установите версию LTS с https://nodejs.org и запустите файл снова.
  pause
  exit /b 1
)

echo.
echo Администраторы сейчас:
node --no-warnings scripts\admin.mjs list
echo.
echo Введите логин: латиница, цифры, точка, дефис, подчёркивание.
echo Если такой логин уже есть, ему будет задан новый пароль.
set "LOGIN="
set /p "LOGIN=Логин: "
if "!LOGIN!"=="" (
  echo Логин не введён.
  pause
  exit /b 1
)
echo.
echo Сейчас нужно дважды набрать пароль и нажать Enter.
echo Символы на экране не появляются — так и должно быть.
node --no-warnings scripts\admin.mjs set "!LOGIN!"
echo.
pause
