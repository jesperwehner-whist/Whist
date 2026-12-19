#!/usr/bin/env bash
# Finder en IPv4-forbindelse til databasen via Supabases pooler (GitHubs maskiner kan ikke IPv6).
# Bruger projektets region (læses med access token) og database-adgangskoden.
# Skriver DB_URL til $GITHUB_ENV – adressen vises aldrig i loggen.
set -euo pipefail
# Projektets region via Management API (kræver kun læseadgang til Project settings)
REGION=$(curl -s "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_ID" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" | jq -r '.region // empty' 2>/dev/null || true)
if [ -z "$REGION" ] || [ "$REGION" = "null" ]; then
  echo "Kunne ikke læse projektets region – bruger eu-west-1."
  REGION="eu-west-1"
fi
echo "region: $REGION"
PW=$(python3 -c 'import os, urllib.parse; print(urllib.parse.quote(os.environ["SUPABASE_DB_PASSWORD"], safe=""))')
for vaert in "aws-0-$REGION" "aws-1-$REGION"; do
  URL="postgresql://postgres.$SUPABASE_PROJECT_ID:$PW@$vaert.pooler.supabase.com:5432/postgres?sslmode=require"
  echo "::add-mask::$URL"
  if psql "$URL" -tAc "select 1" >/dev/null 2>/tmp/psql-fejl.txt; then
    echo "database: forbundet via $vaert (IPv4)"
    echo "DB_URL=$URL" >> "$GITHUB_ENV"
    exit 0
  fi
  echo "database: ikke via $vaert ($(head -c 160 /tmp/psql-fejl.txt | sed -E 's#postgresql://[^ ]+#[skjult]#g' | tr '\n' ' '))"
done
echo "Kunne ikke forbinde til databasen. Tjek SUPABASE_DB_PASSWORD."
exit 1
