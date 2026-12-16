$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvRoot = Join-Path $ProjectRoot ".venv"
$VenvPython = Join-Path $VenvRoot "Scripts\python.exe"
$DependencyLock = Join-Path $ProjectRoot "requirements-lock.txt"

Set-Location -LiteralPath $ProjectRoot

if (-not (Test-Path -LiteralPath $VenvPython)) {
    $PythonCommand = $null
    $PythonArguments = @()

    $PythonExe = Get-Command python -ErrorAction SilentlyContinue
    if ($PythonExe) {
        $Version = & $PythonExe.Source -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
        if ($LASTEXITCODE -eq 0 -and $Version -eq "3.12") {
            $PythonCommand = $PythonExe.Source
        }
    }

    if (-not $PythonCommand) {
        $PythonLauncher = Get-Command py -ErrorAction SilentlyContinue
        if ($PythonLauncher) {
            & $PythonLauncher.Source -3.12 -c "import sys; print(sys.version_info.minor)" *> $null
            if ($LASTEXITCODE -eq 0) {
                $PythonCommand = $PythonLauncher.Source
                $PythonArguments = @("-3.12")
            }
        }
    }

    if (-not $PythonCommand) {
        throw "Python 3.12 is required. Install Python 3.12, then run this script again."
    }

    & $PythonCommand @PythonArguments -m venv $VenvRoot
    if ($LASTEXITCODE -ne 0) {
        throw "Could not create the project virtual environment. Confirm Python 3.12 is installed."
    }
}

& $VenvPython -m pip install -r $DependencyLock
if ($LASTEXITCODE -ne 0) {
    throw "Locked dependency installation failed. Check your internet connection and try again."
}

& $VenvPython -m location_lab.server
if ($LASTEXITCODE -ne 0) {
    throw "Location Lab closed with an error. Review the message above."
}
