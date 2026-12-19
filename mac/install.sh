#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
# One local signing preference may be stored outside version control.
if [[ -z "${APP_IDENTITY:-}" && -s .local/signing-identity ]]; then
  APP_IDENTITY=$(cat .local/signing-identity)
fi
APP_IDENTITY="${APP_IDENTITY:--}"
export APP_IDENTITY
app="$HOME/Applications/Interview Scope.app"
if [[ -d "$app" && "$(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist")" != "local.spiros.InterviewScope" ]]; then
  echo "Another app already uses this path." >&2
  exit 1
fi
mkdir -p .local
swiftc -swift-version 5 -O mac/Scope.swift -o .local/InterviewScope
swift mac/Icon.swift
iconutil -c icns .local/Scope.iconset -o .local/Scope.icns
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
install -m 755 .local/InterviewScope "$app/Contents/MacOS/InterviewScope"
install -m 644 mac/Info.plist "$app/Contents/Info.plist"
install -m 644 .local/Scope.icns "$app/Contents/Resources/Scope.icns"
codesign --force --sign "$APP_IDENTITY" "$app"
codesign --verify --strict --verbose=2 "$app"
codesign -dv --verbose=4 "$app" 2>&1 | grep -E 'Signature=|Authority=|flags='
