#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
VENV_ROOT="$PROJECT_ROOT/.venv"
VENV_PYTHON="$VENV_ROOT/bin/python"

cd "$PROJECT_ROOT"

if [[ ! -x "$VENV_PYTHON" ]]; then
  if command -v python3.12 >/dev/null 2>&1; then
    PYTHON_COMMAND="$(command -v python3.12)"
  else
    echo "Python 3.12 is required. Install Python 3.12, then run this script again." >&2
    exit 1
  fi

  "$PYTHON_COMMAND" -m venv "$VENV_ROOT"
fi

"$VENV_PYTHON" -m pip install -r "$PROJECT_ROOT/requirements-lock.txt"
exec "$VENV_PYTHON" -m location_lab.server "$@"

