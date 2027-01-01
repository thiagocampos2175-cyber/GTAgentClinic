#!/bin/bash
# npm run gemini: start the game with Gemini characters on a Mac. The key is asked for once and kept in
# the login Keychain, so it never lands in a file, the shell history or the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
SERVICE="gtagentclinic-gemini"

if ! command -v security >/dev/null; then
  echo "Este arranque usa el Llavero de macOS. En otro sistema, defina GEMINI_API_KEY y ejecute: npm start -- --llm gemini" >&2
  exit 1
fi

# --prueba: ask the AI patients a fixed set of questions instead of starting the game (tests/npc-battery.ts)
probe=""
if [ "${1:-}" = "--prueba" ]; then probe=1; shift; fi
new=""
if [ "${1:-}" = "--nueva-clave" ]; then new=1; shift; fi
key="$(security find-generic-password -a "$USER" -s "$SERVICE" -w 2>/dev/null || true)"
if [ -n "$new" ] || [ -z "$key" ]; then
  read -rsp "Pegue su clave de la API de Gemini y pulse Intro (no se verá): " key
  echo
  key="${key//[[:space:]]/}"
  [ -n "$key" ] || { echo "No se ha pegado ninguna clave." >&2; exit 1; }
  # commands go in through stdin (-i): as an argument the key would show in the process list
  printf 'add-generic-password -U -a "%s" -s "%s" -w "%s"\n' "$USER" "$SERVICE" "$key" | security -i >/dev/null || true
  if [ "$(security find-generic-password -a "$USER" -s "$SERVICE" -w 2>/dev/null || true)" = "$key" ]; then
    echo "Clave guardada en el Llavero."
  else
    echo "No se pudo guardar en el Llavero: se usará solo esta vez." >&2
  fi
fi
if [ -n "$probe" ]; then GEMINI_API_KEY="$key" exec npx tsx tests/npc-battery.ts --live gemini --out=prueba-personajes.md "$@"; fi
GEMINI_API_KEY="$key" exec npm start -- --llm gemini "$@"
