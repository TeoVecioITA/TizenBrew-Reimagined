#!/usr/bin/env bash
# Builds the app for macOS or Linux, on that system: macOS only starts files that were signed there.
# Usage: ./build-unix-app.sh <pkg target> <name>, for example: ./build-unix-app.sh node22-linux-x64 Linux_x64
set -euo pipefail

target="$1"
name="$2"
packaging="$(cd "$(dirname "$0")/.." && pwd)"
client="$(dirname "$packaging")"
app="TizenBrew-Reimagined_$name"
folder="$client/dist/$name"

(cd "$client/services/tizenbrew-installer-service" && npm run build)
(cd "$client/ui" && npm run build)

rm -rf "$folder"
rm -f "$client/dist/$app".*
mkdir -p "$folder"
(cd "$client" && ./node_modules/.bin/pkg -C GZip . --targets "$target" --no-bytecode --public --output "$folder/$app")
chmod +x "$folder/$app"
node "$packaging/test-packaged-app.js" "$folder/$app"
node "$packaging/test-self-update.js" "$folder/$app"

case "$name" in
    MacOS_*)
        cp "$packaging/unix/README-macos.txt" "$folder/README.txt"
        (cd "$folder" && zip -q -X "$client/dist/$app.zip" "$app" README.txt)
        ;;
    *)
        cp "$packaging/unix/README-linux.txt" "$folder/README.txt"
        tar -czf "$client/dist/$app.tar.gz" -C "$folder" "$app" README.txt
        ;;
esac
echo "Built: $app"
