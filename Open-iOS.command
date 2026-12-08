#!/bin/zsh
set -eu
cd "$(dirname "$0")"
/usr/bin/python3 scripts/prepare-native-ios.py
open ios/App/App.xcodeproj
