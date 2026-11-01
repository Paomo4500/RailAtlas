# RailAtlas iOS 开发与安装

2026-10-31 起按用户要求进入实际 App 开发。第一版采用 Capacitor，复用现有界面和权威数据库。Web 文件不需要改成另一套页面，也不加载远程网站作为 App 首页。

## 工程入口

最新 App 专用布局为1.2 / build 3（native-3），已安装真机；底部导航、移除网站页眉、返回和左边缘右滑见 [APP-MOBILE-UI.md](APP-MOBILE-UI.md)。本次遵照用户要求没有发布网站。

- Xcode：`ios/App/App.xcodeproj`，scheme 为 `App`。
- App 名称：RailAtlas；临时开发 Bundle ID：`com.gongziming.railatlas`。正式分发前确认归属和唯一性。
- Capacitor core / CLI / iOS 8.6.0，Preferences 8.0.1，Browser 8.0.5；npm 锁定版本，iOS 使用 Swift Package Manager。
- 本机核验环境：Node 26.13.0、Xcode 27.2、iOS 27.2 模拟器。最低支持系统由当前 Capacitor 工程设置为 iOS 15。

## 更新并打开

在项目根目录执行：

```sh
npm ci
npm run ios:sync
npm run ios:open
```

首次接入才需要 `npx cap add ios`；已有工程不要重新生成。`ios:sync` 依次运行现有验证构建、生成本地 App 资源、同步到 Xcode。`ios:open` 只打开，不刷新资源。不要编辑 `mobile/www/` 或 `ios/App/App/public/`，它们都是生成目录。

也可以在 Finder 中双击项目根目录的 `Open-iOS.command`，自动完成依赖检查、构建同步和打开工程。

数据链路：`data/vehicles/*.json` → 原有 `build.py` → `dist/` → `scripts/prepare-ios.mjs` → `mobile/www/` → Capacitor iOS 资源。

原 Web `app.js` 由 esbuild 打包；仅在 native 编译时将裸 `localStorage` 标识符接到 `window.RAStorage`，替换一处设备存储文案。网站的 HTML、JavaScript、CSS、数据及发布流程保持原样。原生入口等待 Preferences 读取完成，再执行同一个 `app.js`；加载失败展示重试入口，避免把已有收藏误写为空。保存失败展示提示。

## 安装到自己的 iPhone

1. 用数据线连接 iPhone，解锁并按设备提示信任 Mac；按 Xcode 提示启用设备开发者模式。
2. 在 Xcode Settings → Accounts 登录自己的 Apple ID。
3. 打开工程，选择 App target → Signing & Capabilities，启用 Automatically manage signing，选择自己的 Team。若 Bundle ID 冲突，先同步修改 `capacitor.config.json` 与 Xcode 中两个配置的 Bundle Identifier。
4. 顶部目标设备选择自己的 iPhone，点击 Run。签名、信任及真机授权由用户在设备和 Xcode 中完成。
5. 检查输入法、返回导航、长参数表、横屏、收藏重启保存和断网范围。

账号说明见 [Apple 开发者账号](https://developer.apple.com/help/account/basics/about-your-developer-account)。首次工程搭建时尚未配置真机；后续已由用户配置 Personal Team 并完成签名安装，当前状态见下方真机进度。未创建 TestFlight 或 App Store 发布。

## 当前能力与边界

- 首页、搜索、分类、子型号详情、图片、收藏、对比共用网站实现。
- 车型资料、程序与样式随安装包提供。照片仍由远程原图/缩略图加载；没有全量图片离线缓存。
- 收藏和对比写入 iOS Preferences / UserDefaults，WebKit 缓存之外持久保存；卸载 App 仍会移除本机收藏。
- App 与 Safari 网站分别保存收藏；不提供账号或跨端云同步。
- 本机旧 WebKit 列表可迁入原生存储；已有原生空列表优先，避免旧缓存恢复已删除的收藏。
- 1.1 / build 2 起接入自动更新，需首次覆盖安装；以后网页与资料随原站点发布自动检查下载，原生功能变更仍需重新安装。发布步骤、兼容范围和验证状态见 [APP-UPDATES.md](APP-UPDATES.md)。
- 参考资料和授权链接通过系统 Safari 视图打开；不会替换 App 内的本地首页。
- 原生 CSS 处理状态栏、底部手势区、对比栏和图片浮层。隐私清单声明 Preferences 的 UserDefaults 使用理由 CA92.1。

## 已执行验证（2026-10-31）

- 原有构建：144 车型、705 图片；22 项基础逻辑检查和 17 项扩展 UI 逻辑检查通过，覆盖所有 144 详情页。
- `python3 tests/test_pipeline.py`：10 项通过。
- `npm run test:ios`：5 项通过，覆盖 WebKit 清空后的重启恢复、快速增删顺序、旧收藏迁移、读取失败防覆盖和浏览器存储不可用。
- `xcodebuild` Debug / iPhone 18 Pro / iOS Simulator：BUILD SUCCEEDED；已安装、启动。
- 模拟器可见操作：搜索 CR400AF → 打开详情 → 收藏 → 加入对比 → 打开收藏；终止进程并重新启动后，再打开收藏仍有 CR400AF，对比栏也保留 CR400AF。
- 直接读取模拟器本 App 的 Preferences 文件，确认两个列表写入原生存储。
- 真机、飞行模式、外链实际打开、两车型完整对比和其他屏幕尺寸尚未做可见操作验收；已有网页逻辑测试不能替代这些设备验收。
- 本轮只新增本地 iOS 工程与打包适配，没有变更网站运行源码，没有重新发布网站，也未提交 Git。

## 真机安装进度（2026-10-31）

- 用户已在 Xcode 配置 Personal Team，并亲自完成钥匙串密码授权及 iPhone 开发者模式启用。
- `Debug-iphoneos/App.app` 已生成；`codesign --verify --deep --strict --verbose=2` 返回 valid on disk / satisfies its Designated Requirement，Bundle ID 为 `com.gongziming.railatlas`。
- 设备为 iPhone 16 Pro Max / iOS 26.6.2。Xcode 已完成首次系统符号复制与解压。
- `xcrun devicectl device info apps --device <本机连接的设备> --bundle-id com.gongziming.railatlas` 已查询到 RailAtlas 1.0、Bundle Version 1，确认真机安装完成。
- 证书信任提示后，用户回复“可以用了”，确认真机已能启动使用。搜索、收藏重启保存、断网、完整对比和布局等专项真机验收尚未逐项完成。
- 此前签名进程等待系统安全服务，授权窗口在输入密码后无响应。取消本次 Xcode 构建后，用户手动结束残留 SecurityAgent 窗口；之后用户输入密码并点允许，重新构建已通过签名。没有重置钥匙串、删除证书或更改密钥访问控制；具体导致窗口无响应的根因尚未确定。
- 电脑曾有较高内存压力；关闭本任务测试模拟器后，系统压力恢复正常。以后真机调试不必同时启动模拟器。

## 参考

- [Capacitor iOS](https://capacitorjs.com/docs/ios)
- [Capacitor Preferences](https://capacitorjs.com/docs/apis/preferences)
- [Capacitor Browser](https://capacitorjs.com/docs/apis/browser)
- [Capacitor 配置](https://capacitorjs.com/docs/config)

2026-11-01：App 1.3/build4/native-4 接入真正系统UITabBarController及原生玻璃搜索、筛选和排序控件；统一首页与可取消的边缘返回见 APP-MOBILE-UI.md。SceneDelegate是实际启动入口。此次只安装App，没有部署网站或OTA。

2026-11-01 解锁后最终启动检查：1.3/build4已在真机启动；控制台确认系统UITabBarController、RailAtlasShell setState/setForms及native-4 notifyAppReady成功。旧线上包被兼容检查拒绝，未覆盖新版。此检查不替代全部真机手势验收。


2026-11-01：App 1.4/build5/native-5 已覆盖安装并启动。恢复原生纵向回弹，加入协调原生表单定位的页面快照过渡，重排对比页比例，复用子型号缓存并保持滚动位置。25项App检查及网页/数据回归通过，模拟器与真机构建通过。真机日志记录顶部/底部回弹越界，视觉手感和逐帧流畅度未完成真机专项；具体边界见 APP-MOBILE-UI.md。网站和OTA未发布。
