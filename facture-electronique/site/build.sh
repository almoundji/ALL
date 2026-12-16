#!/usr/bin/env bash
# Assemble le site statique dans site/dist (non versionné), à publier sur Netlify.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf site/dist && mkdir -p site/dist/prototype site/dist/schema site/dist/docs site/dist/architecture
cp site/index.html site/dist/index.html
cp index.html site/dist/prototype/index.html
cp schema/index.html site/dist/schema/index.html
cp docs/*.pdf docs/*.docx docs/*.xlsx site/dist/docs/
cp architecture/schema.sql site/dist/architecture/
printf '[build]\n  publish = "."\n\n' > site/dist/netlify.toml
printf '[[headers]]\n  for = "/*"\n  [headers.values]\n    X-Robots-Tag = "noindex, nofollow"\n' >> site/dist/netlify.toml
echo "Site prêt dans site/dist"
