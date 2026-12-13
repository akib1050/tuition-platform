@echo off
cd /d "%~dp0\.."
echo Checking tools... > local-run\check.log
echo --- node >> local-run\check.log
where node >> local-run\check.log 2>&1
node -v >> local-run\check.log 2>&1
echo --- npm >> local-run\check.log
call npm -v >> local-run\check.log 2>&1
echo --- docker >> local-run\check.log
docker --version >> local-run\check.log 2>&1
docker info --format "{{.ServerVersion}}" >> local-run\check.log 2>&1
echo --- psql >> local-run\check.log
where psql >> local-run\check.log 2>&1
echo --- postgres services >> local-run\check.log
sc query state= all | findstr /I "postgres" >> local-run\check.log 2>&1
echo --- git >> local-run\check.log
git --version >> local-run\check.log 2>&1
echo --- port 3000 / 5432 >> local-run\check.log
netstat -ano | findstr ":3000 :5432" >> local-run\check.log 2>&1
echo DONE >> local-run\check.log
type local-run\check.log
echo.
echo Finished. You can close this window.
pause
