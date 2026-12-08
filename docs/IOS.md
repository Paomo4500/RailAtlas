# RailAtlas iOS 开发与安装

当前为原生 UIKit + SwiftUI App（2.3 / build 11）。2026-11-15 用户明确要求脱离网页式开发，已在原 Xcode 工程迁移；此前 Capacitor 实现归档于 `legacy/hybrid/`。

架构、迁移理由与验证范围：[原生架构审查](IOS-NATIVE-ARCHITECTURE.md)。

## 打开与构建

双击根目录 `Open-iOS.command`，或执行：

```sh
python3 scripts/prepare-native-ios.py
python3 scripts/test-native-ios.py
open ios/App/App.xcodeproj
```

- 工程：`ios/App/App.xcodeproj`，scheme：`App`。
- Bundle Identifier：`com.gongziming.railatlas`，保持不变，覆盖安装保留本机数据。
- 最低部署目标：iOS 16；当前真机：iPhone 16 Pro Max / iOS 27.2。
- Xcode 构建阶段会直接验证并汇总权威车辆 JSON。无需 Node、Capacitor、网站构建或 Web 资源同步。
- `NativeData/catalog.json` 为自动生成资源，不手工编辑或维护第二套车型源。

## 真机运行与续签

连接并解锁 iPhone，在 Xcode 选择自己的 Team 和自动管理签名，运行目标选择自己的手机，按 ⌘R。不要先卸载 App。系统信任、钥匙串密码或设备授权由用户亲自处理。

## 当前原生功能

首页、搜索、国家/类型/速度筛选、排序、系列浏览与精确子型号、详情、参数、收藏、最多三车型对比及差异过滤、照片分页/缩放/许可、系统分享、外部来源链接。

三个栏目各自使用真实 UINavigationController。详情全屏显示，底部栏由系统管理出入；不存在 DOM 路由、网页快照或 JS/原生双份滚动定位。

收藏和对比继续读取旧 UserDefaults 键，保留稳定车型 ID。读取失败不初始化成空值；第一次写入前保存旧列表备份。App 与 Safari 各自保存收藏，没有云同步。

资料随安装包离线提供，也可使用原生 URLSession 检查/下载 JSON 更新（HTTPS、SHA-256、引用和 ID 校验、原子替换）；不再下载远程 HTML/JS。原生程序更新需要新安装包。照片浏览后缓存，未浏览照片仍需联网；不是全量图片离线库。

## 验证

`python3 scripts/test-native-ios.py` 执行原生 Swift 领域/存储测试和 iOS 构建图审查。UI 修改还应运行 Xcode 构建并做实际界面检查；自动测试不等同主观手感或帧率验收。

导航/标题/布局改动还须执行 [界面回归检查](IOS-UI-REGRESSION.md)，不能只验收改动的单页。

当前验证证据与边界见 [原生架构审查](IOS-NATIVE-ARCHITECTURE.md) 和 [App UI 记录](APP-MOBILE-UI.md)。网站发布与 App Store 分发仍是独立任务。
