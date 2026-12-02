#!/bin/sh
set -eu
cd /build
apt-get update
apt-get install -y --no-install-recommends python3 build-essential curl ca-certificates
curl -fL https://codeload.github.com/Amigo909090/ih-lib60870-node/tar.gz/252ac7e7e6e194610378a04a0c54bf04e0eb3fb7 -o upstream.tar.gz
mkdir -p source
tar xzf upstream.tar.gz -C source --strip-components=1
node /build/patch-native.cjs /build/source
cd source
npm install --ignore-scripts --no-audit --no-fund
./node_modules/.bin/node-gyp rebuild
cp build/Release/addon_iec60870.node /build/addon_iec60870.node
node -e 'const n=require("./build/Release/addon_iec60870.node");if(!n.gatewayLocalAddressSupport)process.exit(1);console.log("Patched Linux x64 native module built");process.exit(0)'
