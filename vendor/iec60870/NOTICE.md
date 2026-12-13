# Bundled IEC 60870 native binding

Based on `ih-lib60870-node` 1.0.79 by Amigo909090.

- npm integrity: `sha512-Qkeg9dpawvYC5FWOyVWAkPGYlrFvNDuL3bdYhtxSuViK4b1wq3bieiJI9tn3nE6WVdOuW704iAJEheXHSled/A==`
- upstream commit: `252ac7e7e6e194610378a04a0c54bf04e0eb3fb7`
- source: https://github.com/Amigo909090/ih-lib60870-node/tree/252ac7e7e6e194610378a04a0c54bf04e0eb3fb7
- upstream npm metadata declares MIT for the wrapper. The upstream package does not include a separate MIT license text.
- the included lib60870 native components carry GPLv3 terms; see the original headers in upstream `lib/src` and https://github.com/mz-automation/lib60870.

The Linux x64 binding is rebuilt for this gateway with a small local-address
extension: `IEC104Server.start({ip: ...})` calls `CS104_Slave_setLocalAddress`.
It also reports the actual listener-running state and exposes
`gatewayLocalAddressSupport`. The Linux ARM64 binding was rebuilt from the same
patched sources with GCC 12 for Raspberry Pi OS Bookworm 64 Bit (glibc >=2.36).
It is the tested native binding first delivered in 0.7.0-rpi.1; the JavaScript
gateway is now distributed at the same current version on x64 and ARM64.
Other bundled upstream platform builds are
unchanged and do not expose this extension. Explicit IEC bind addresses are
rejected on such builds rather than silently listening on every interface.

Reproduction: `tools/build-native.sh` and `tools/patch-native.cjs` in the project
source. These tools are build-time only; installation and normal operation do
not need Python or a compiler. The native sources are not an additional service.

Local command-extension builds replace the Linux x64/ARM64 bindings with the
same wrapper sources plus command metadata, reply flags and normalized-setpoint
reply support. See `docs/NATIVE-BEFEHLE.md` for exact build targets, hashes,
local test results and remaining platform verification. This local build record
supersedes the compiler details above for these two files. Other builds and all
license notices remain unchanged. The command patch is reproducible with
`tools/patch-command-native.cjs`.
