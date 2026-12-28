#!/bin/sh
# Builds the front page and docs (site/, Next.js + Fumadocs) into site/out, which `npm start` then serves.
# The site imports the widget from src/, so src/ must resolve the same React as the site.
set -e
cd "$(dirname "$0")/.."
(cd site && npm ci --no-audit --no-fund)
mkdir -p node_modules/@types
[ -e node_modules/react ] || ln -s ../site/node_modules/react node_modules/react
[ -e node_modules/@types/react ] || ln -s ../../site/node_modules/@types/react node_modules/@types/react
cd site && npx next build
echo "Built site/out. Restart Kassa (npm start) and open the front page."
