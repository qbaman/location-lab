$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvRoot = Join-Path $ProjectRoot ".venv"
$VenvPython = Join-Path $VenvRoot "Scripts\python.exe"

Set-Location -LiteralPath $ProjectRoot

if (-not (Test-Path -LiteralPath $VenvPython)) {
    $PythonLauncher = Get-Command py -ErrorAction SilentlyContinue
    if (-not $PythonLauncher) {
        throw "Python 3.12 is required. Install Python 3.12 with the Windows Python launcher, then run this script again."
    }

    & $PythonLauncher.Source -3.12 -m venv $VenvRoot
    if ($LASTEXITCODE -ne 0) {
        throw "Could not create the project virtual environment. Confirm Python 3.12 is installed."
    }
}

& $VenvPython -m pip install -e $ProjectRoot
if ($LASTEXITCODE -ne 0) {
    throw "Dependency installation failed. Check your internet connection and try again."
}

& $VenvPython -m location_lab.server
if ($LASTEXITCODE -ne 0) {
    throw "Location Lab closed with an error. Review the message above."
}
