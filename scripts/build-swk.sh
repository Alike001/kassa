#!/bin/sh
# Bundles Stellar Wallets Kit (JSR @creit-tech/stellar-wallets-kit) into one ESM file the desk
# serves at /demo/swk.js, for "use your own wallet" on /demo/wallet. Run again to update it.
set -e
# esbuild runs from its platform package (linux-x64 here); its install script is skipped.
dir=$(mktemp -d); here=$(cd "$(dirname "$0")/.." && pwd)
cd "$dir"
echo '@jsr:registry=https://npm.jsr.io' > .npmrc
npm init -y >/dev/null
npm install --no-audit --no-fund --ignore-scripts @creit-tech/stellar-wallets-kit@npm:@jsr/creit-tech__stellar-wallets-kit@2.8.0 esbuild@0.25.0
cat > entry.js <<'JS'
export { StellarWalletsKit } from '@creit-tech/stellar-wallets-kit/sdk';
export { Networks } from '@creit-tech/stellar-wallets-kit/types';
export { defaultModules } from '@creit-tech/stellar-wallets-kit/modules/utils';
JS
./node_modules/@esbuild/linux-x64/bin/esbuild entry.js --alias:@creit.tech/stellar-wallets-kit=@creit-tech/stellar-wallets-kit/types --bundle --format=esm --minify --platform=browser --target=es2022 --outfile="$here/src/demo/vendor/swk.js"
