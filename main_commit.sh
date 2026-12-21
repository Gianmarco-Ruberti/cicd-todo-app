#!/usr/bin/env bash
set -euo pipefail

# Le script distant convertit le CSV du journal en XLSX avec openpyxl.
# Il choisit le premier python3/python du PATH, qui peut ne pas avoir openpyxl
# (ex. Python 3.14 Scoop sans pip, alors que le lanceur py a openpyxl).
# Si besoin, on expose un python3 temporaire vers un interpréteur qui a openpyxl.

TMP_BIN=""
cleanup() {
    if [ -n "$TMP_BIN" ]; then
        rm -rf "$TMP_BIN"
    fi
}
trap cleanup EXIT

has_openpyxl() {
    "$@" -c "import openpyxl" >/dev/null 2>&1
}

add_python3_shim() {
    local interpreter
    interpreter="$(command -v "$1")"
    TMP_BIN="$(mktemp -d)"
    printf '#!/usr/bin/env bash\nexec "%s" "$@"\n' "$interpreter" > "$TMP_BIN/python3"
    chmod +x "$TMP_BIN/python3"
    export PATH="$TMP_BIN:$PATH"
}

if command -v python3 >/dev/null 2>&1 && has_openpyxl python3; then
    : # python3 convient déjà
elif command -v python >/dev/null 2>&1 && has_openpyxl python; then
    add_python3_shim python
elif command -v py >/dev/null 2>&1 && has_openpyxl py; then
    add_python3_shim py
fi

curl -sSL https://raw.githubusercontent.com/BlackAngelTVdev/Get-Commit/main/get_commit.sh | bash
