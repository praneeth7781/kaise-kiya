#!/bin/sh
set -eu

for route in interpret speech; do
  npx --yes vercel@68.0.0 firewall rules add "$route per IP" \
    --condition "{\"type\":\"path\",\"op\":\"eq\",\"value\":\"/api/$route\"}" \
    --condition '{"type":"method","op":"eq","value":"POST"}' \
    --action rate_limit --rate-limit-algo fixed_window \
    --rate-limit-keys ip --rate-limit-window 60 --rate-limit-requests 20 \
    --rate-limit-action rate_limit --yes "$@"
done
