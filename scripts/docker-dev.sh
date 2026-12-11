#!/bin/sh
# OpenDM docker dev entrypoint (#12): one clear instruction instead of
# a stack of Compose errors when .env.local is missing.
set -eu

if [ ! -f .env.local ]; then
  echo "======================================================================" >&2
  echo "OpenDM needs .env.local before the dev server can start." >&2
  echo "" >&2
  echo "Copy the example env file and fill in your Supabase keys:" >&2
  echo "" >&2
  echo "  cp .env.example .env.local" >&2
  echo "" >&2
  echo "Then set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and" >&2
  echo "SUPABASE_SERVICE_ROLE_KEY (plus TOKEN_ENCRYPTION_KEY) in .env.local —" >&2
  echo "see docs/SELF_HOSTING.md. Re-run docker compose up afterwards." >&2
  echo "======================================================================" >&2
  exit 1
fi

# Install first (no exec: it would replace the shell and the dev server
# would never start), then exec so npm becomes PID 1 and receives signals.
npm install --ignore-scripts && exec npm run dev -- -H 0.0.0.0
