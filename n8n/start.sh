#!/bin/sh
# Loads LendLoop's credentials and workflows into n8n, then starts it.
# The repository is the source of truth: when a workflow or setting changes
# there, everything is loaded again and replaces edits made in the editor.
set -eu

for name in CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET CONVEX_SITE_URL APP_URL \
  OPERATOR_EMAIL SMTP_HOST SMTP_PORT; do
  eval "value=\${$name:-}"
  [ -n "$value" ] || { echo "Missing $name. Run: npm run setup" >&2; exit 1; }
done

# Loading takes a minute or two, so skip it when nothing has changed.
loaded=/home/node/.n8n/.lendloop-loaded
current=$( (cat "$0" /lendloop/workflows/*.json; env | grep -E \
  '^(CONVEX_|N8N_TO_|N8N_ENCRYPTION_KEY|APP_URL|OPERATOR_|SMTP_)' | sort) \
  | sha256sum)
if [ "$(cat "$loaded" 2>/dev/null || true)" = "$current" ]; then
  exec n8n start
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# n8n encrypts these with N8N_ENCRYPTION_KEY as it imports them.
node -e '
  const e = process.env;
  const crypto = (id, name, hmacSecret) => ({ id, name, type: "crypto", data: { hmacSecret } });
  process.stdout.write(JSON.stringify([
    crypto("LendLoopCredIn01", "LendLoop: verify Convex to n8n", e.CONVEX_TO_N8N_SECRET),
    crypto("LendLoopCredOut1", "LendLoop: sign n8n to Convex", e.N8N_TO_CONVEX_SECRET),
    { id: "LendLoopCredSmtp", name: "LendLoop: SMTP", type: "smtp", data: {
      host: e.SMTP_HOST, port: Number(e.SMTP_PORT), secure: e.SMTP_SECURE === "true",
      user: e.SMTP_USER ?? "", password: e.SMTP_PASSWORD ?? "" } },
  ]));
' > "$work/credentials.json"
n8n import:credentials --input="$work/credentials.json"
rm "$work/credentials.json"

mkdir "$work/workflows"
for file in /lendloop/workflows/*.json; do
  sed -e "s|__CONVEX_SITE_URL__|$CONVEX_SITE_URL|g" \
      -e "s|__APP_URL__|$APP_URL|g" \
      -e "s|__OPERATOR_EMAIL__|$OPERATOR_EMAIL|g" \
      "$file" > "$work/workflows/$(basename "$file")"
done
n8n import:workflow --separate --input="$work/workflows"

# Shared workflows first: the others refer to them.
for id in LendLoopConvex01 LendLoopSendMsg1 LendLoopErrors01 LendLoopNotify01 \
  LendLoopOverdue1; do
  n8n publish:workflow --id="$id"
done

rm -rf "$work"
echo "$current" > "$loaded"
exec n8n start
