"""Run the native domain's real Swift tests and audit the active iOS build graph."""
from pathlib import Path
import subprocess
import re
root = Path(__file__).resolve().parents[1]
subprocess.run(["python3", "scripts/prepare-native-ios.py"], cwd=root, check=True)
output = root / "work/native-migration"
output.mkdir(parents=True, exist_ok=True)
subprocess.run(["swiftc", "ios/App/App/NativeDomain.swift", "tests/NativeDomainTests.swift", "-o", str(output / "native-domain-tests")], cwd=root, check=True)
subprocess.run([str(output / "native-domain-tests"), str(root)], check=True)
project = (root / "ios/App/App.xcodeproj/project.pbxproj").read_text()
for forbidden in ["CapApp-SPM", "public in Resources", "Main.storyboard", "capacitor.config.json", "RailAtlasViewController.swift"]:
    assert forbidden not in project, f"Legacy runtime remains in active target: {forbidden}"
for path in (root / "ios/App/App").glob("*.swift"):
    text = path.read_text()
    assert not re.search(r"import (Capacitor|WebKit)|WKWebView|snapshotView|evaluateJavaScript|HashChangeEvent", text), path
assert "UINavigationController(rootViewController:" in (root / "ios/App/App/NativeNavigation.swift").read_text()
assert "hidesBottomBarWhenPushed = true" in (root / "ios/App/App/NativeNavigation.swift").read_text()
assert "prepare-ios.mjs" not in (root / "build.py").read_text()
print("PASS: native iOS build graph contains no WebView, JS renderer, DOM routing, snapshot navigation or Capacitor dependency")
