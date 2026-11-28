#!/bin/sh
set -eu

npx --yes vercel@68.0.0 firewall rules add "Interpret per IP" \
  --condition '{"type":"path","op":"eq","value":"/api/interpret"}' \
  --condition '{"type":"method","op":"eq","value":"POST"}' \
  --action rate_limit --rate-limit-algo fixed_window \
  --rate-limit-keys ip --rate-limit-window 60 --rate-limit-requests 20 \
  --rate-limit-action rate_limit --yes "$@"
