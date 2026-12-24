#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -f .env.production.local ]; then
  echo "Missing .env.production.local with the production Supabase URL and anon key." >&2
  exit 1
fi
set -a
. ./.env.production.local
set +a
case "${VITE_SUPABASE_URL:-}" in
  *prod-runtime.all-hands.dev*|"")
    echo "VITE_SUPABASE_URL is missing or points at the dev proxy." >&2
    exit 1
    ;;
esac
npm run build
