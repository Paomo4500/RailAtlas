# RailAtlas iOS 原生架构审查与迁移

日期：2026-11-15。当前交付：2.3 / build 11。用户明确要求 App 完全脱离网页式开发；这次决定取代此前 Capacitor 复用网页界面的路线。

## 审查结论

1.x 的主要问题不是某一条动画曲线，而是界面有两套所有者：HTML/CSS/DOM 负责页面和路由，UIKit 负责底部栏与覆盖表单。安全区域、滚动位置、键盘、按钮显隐和导航提交需要跨 JS 桥接同步。此前交互返回快照又裁切到浮动 tab bar 的上沿，造成用户截图中上半页移动、底部区域分离。

2.x 已在原 Xcode 工程内迁为 UIKit + SwiftUI。运行时、编译依赖和安装包中都不再包含 Capacitor、WKWebView、HTML/CSS/JavaScript 页面、hash 路由或自制页面快照转场。网站继续独立存在；两端只共享权威车型数据和稳定 ID。

## 当前边界与职责

| 层 | 入口 | 职责 |
| --- | --- | --- |
| 权威资料 | `data/vehicles/*.json`、`data/catalog.json` | 唯一车型来源，照片及许可保持原记录 |
| 原生数据构建 | `scripts/prepare-native-ios.py` | 直接 assemble/validate 权威源，生成 Xcode JSON 资源；不运行网站构建或 Node |
| 领域层 | `NativeDomain.swift` | 类型化车型、系列浏览投影、搜索/筛选/排序、参数显示、旧收藏兼容 |
| 数据与图片服务 | `NativeServices.swift` | 原生持久化、JSON 内容更新校验/原子替换、URLSession、图片解码及内存/磁盘缓存 |
| 导航 | `NativeNavigation.swift` | 三个栏目各自的真实 UINavigationController；UIKit 管理 push、交互式 pop、安全区域及底部栏 |
| 页面 | `NativeViews.swift` | SwiftUI 首页、搜索、筛选、详情、子型号、收藏、对比、关于 |
| 图片查看 | `NativeGallery.swift` | 原生分页、UIScrollView 缩放、分享和作者/许可/原文件入口 |
| 启动 | `AppDelegate.swift`、`SceneDelegate.swift` | 直接创建原生 UI；读取失败保留数据并显示错误 |

## 导航与视觉

- 详情为全屏原生导航页，`hidesBottomBarWhenPushed` 由系统导航协调。首页、对比、收藏根页显示系统 tab bar。侧滑不再只搬动网页上半部，也没有独立滞留的 HTML 返回按钮。
- 每个栏目有独立导航栈，系统管理返回取消、导航栏、旋转及滚动区域。切换子型号改变同一详情中的独立车型，不追加伪历史页。
- 2.1 搜索焦点有明确“取消搜索”，清空查询并收键盘；提交搜索保留结果并收键盘；清除文本按钮独立保留。
- iOS 26+ 搜索/筛选采用系统 `glassEffect(.clear.interactive())`，菜单禁用默认按钮底层，避免普通 Material 与默认菜单背景叠成灰色双胶囊；详情动作采用系统 GlassButtonStyle。较旧系统有 Material 回退。
- 导航栏 standard/scrollEdge/compact 使用统一不透明黑色，滚动后不再把照片透成一块模糊背景。系统 tab bar 保留原生玻璃。
- 2.2 收藏页采用紧凑的“我的收藏”标题，数量/搜索/卡片直接衔接；保留原生左滑取消收藏。缩略图及子型号按钮显式使用 plain 样式，图片只保留小圆角与选中描边，避免 iOS 自动按钮样式添加灰色椭圆。
- 2.3 首页品牌标题由 SwiftUI 原生滚动内容承载，导航栏只显示滚动后的紧凑标题。取消 UIKit 大标题与详情小标题之间的自动交接，修复详情返回后文字不可见但空白占位仍在的问题。紧凑标题保留固定容器，只改变容器内文字的可见性，不改导航项或滚动布局，也不让系统转场改写文字的显隐；iOS18+使用系统滚动几何回调，旧系统保留位置偏好回退。


## 数据与已有用户数据

- 当前 144 款车型、106 个浏览系列、705 张照片引用。车型不因系列分组而合并，收藏与对比继续保存稳定车型 ID；AF/BF 等独立系列保持边界。
- 直接读取已有 `UserDefaults.standard` 下的 `CapacitorStorage.railatlas-favorites-v2` 和 `CapacitorStorage.railatlas-compare` JSON 字符串。这个键名前缀仅为兼容已有数据，不依赖 Capacitor。
- v2 空收藏是权威空列表，不复活旧收藏；旧系列收藏可迁至独立 ID；读取损坏数据时不覆盖。首次写入前保留原列表备份。暂缺的未知 ID 保留以免内容更新丢失收藏。
- 真机升级前后已备份并比较收藏/对比原始值，两者保持一致。没有卸载 App，也没有更改 Bundle Identifier。
- 网络只下载资料 JSON 和车型照片。前台激活限频检查资料清单，手动更新也可使用；校验 HTTPS 来源、SHA-256、车型/引用约束及现存 ID 后才原子替换。失败继续使用当前资料。没有下载或执行远程界面代码。
- 图片按实际 URL 缓存并后台降采样：内存约 48 MiB，磁盘约 200 MiB，按旧文件逐出；系统也可能清理 Caches。不是所有图片预下载，离线照片范围取决于已有缓存。
- App 原生代码更新通过 Xcode/安装包交付，不再使用 HTML OTA。网站构建不再顺带生成 App UI 包。

## 构建与检查

```sh
python3 scripts/prepare-native-ios.py
python3 scripts/test-native-ios.py
open ios/App/App.xcodeproj
```

Xcode 的 Prepare Native Catalog 构建阶段会自动刷新数据资源。最低部署目标 iOS 16；当前个人测试设备为 iPhone 16 Pro Max / iOS 27.2。

已完成的检查：

- 2233 条原生领域、筛选、照片元信息、参数显示及持久化断言，其中 1348 条历史参数展示兼容样例；包括重启、快速连续收藏改动、旧收藏迁移、空列表优先、坏数据拒绝和读取失败防覆盖。
- iOS 活跃构建图审查：无旧桥接控制器、SPM/Capacitor、public Web 资源、网页 storyboard 或 JS 快照导航。
- 网站 22 + 17 项检查及 10 项管线测试通过，确认原生分离没有破坏现有网站构建。
- 原生 Debug 真机构建、模拟器构建及签名检查通过。真机已覆盖安装启动，用户亲手确认 2.0 慢侧滑/停顿松手“现在衔接自然了”。
- 模拟器实操确认搜索、系列/子型号及对应照片切换、收藏、添加两款车型对比、原生图库及许可入口、系统返回。2.1 搜索取消、单层玻璃和滚动顶部再按真机画面核对，真机确认取消 ICE 查询后恢复106系列、收藏标题/卡片紧凑显示、详情缩略图无灰色胶囊。物理设备由Mac控制时使用外接键盘，不能将该输入环境等同屏幕键盘的全部交互验收。具体结论见 APP-MOBILE-UI.md 最新记录。

没有做全设备性能基准、长时间内存压力测试或逐帧帧率测量；不能把本轮检查称为所有机型/所有手势的完整验收。网站和 App Store 均未发布；代码未提交。

## 历史实现

旧桥接源、mobile 模块、Capacitor 配置、旧 App 测试和 prepare 脚本移入 `legacy/hybrid/` 供历史查阅，不参与任何当前 iOS 构建。Git 保留历史。现有网站源码 `app.js`、`styles.css`、`template.html` 不参与 iOS UI 构建。
