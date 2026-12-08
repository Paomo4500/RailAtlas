# 已退役的混合 App 实现

2026-11-15 用户明确要求 App 完全脱离网页式开发，活跃 Xcode 工程已切换为 UIKit + SwiftUI。

此目录保留旧 Capacitor 桥接、mobile 模块、依赖描述、Web UI 打包脚本和旧测试，供历史查阅；旧相对路径/依赖不再保证可运行。它们不进入当前 App 安装包，不是后续 iOS 开发入口。

当前入口：`ios/App/App/Native*.swift`、`scripts/prepare-native-ios.py`、`scripts/test-native-ios.py`、`docs/IOS-NATIVE-ARCHITECTURE.md`。不要重新把这些旧桥接模块接回活跃工程。
