# Build Limitless Management for iPhone.
# Apple only allows this on a Mac with Xcode.
#
#   chmod +x scripts/build-ios.sh
#   ./scripts/build-ios.sh

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/school-app"

command -v xcodebuild >/dev/null || { echo "Xcode is required. Install it from the Mac App Store."; exit 1; }
command -v cargo >/dev/null || { echo "Install Rust from https://rustup.rs/"; exit 1; }
command -v npm >/dev/null || { echo "Install Node.js LTS."; exit 1; }

rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
test -f src-tauri/public.key || { echo "Missing school-app/src-tauri/public.key. Run scripts/setup-keys.ps1 on the admin PC first."; exit 1; }

if [ ! -d src-tauri/gen/apple ]; then
  npm install
  npm run ios:init
fi

npm run ios:build
echo "Open the Xcode project under school-app/src-tauri/gen/apple to sign and install on an iPhone."
