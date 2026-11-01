# App 首页与原生 Liquid Glass 导航

2026-11-01，App 1.3 / build 4 / native-4。本轮只交付 App，没有部署正式网站。

## 已实施

- 三个主栏目按“首页、对比、收藏”排列。首页接入既有搜索、国家/类型/速度筛选、名称/投运年份/更新排序，系列卡片每批12张，发现顺序在同次启动内固定。搜索和筛选在同一子型号上共同匹配，点击建议保留具体 variant。
- App 的 `/vehicles`、`/explore`、`/search` 旧 hash 路径映射到统一首页并保留参数。桌面网站仍沿用原有页面与导航，没有改动数据文件、ID或存储键。
- `RailAtlasTabController: UITabBarController` 提供真正系统 Tab Bar，系统负责玻璃材质、选中透镜、尺寸与交互。不是自画背景、选中矩形或CSS模糊。三个栏目共用一个 Capacitor bridge，通过轻量容器切换复用，不创建第二套数据库/WebView。
- 首页与对比页搜索为 `UISearchTextField`，玻璃容器使用官方 `UIGlassEffect(.clear)`，轻微黑色 tint。筛选/排序按钮使用 `UIButton.Configuration.clearGlass()`，菜单为系统 `UIMenu/UIAction`，选项直接取自既有 select，选择后继续触发原来的搜索/筛选逻辑；没有新增或移除筛选维度，也没有重做一套 Bottom Sheet。
- 原生输入同步原有搜索建议及表单提交。布局锚点保留在HTML中但在原生控件连接后隐藏；原生视图跟随 WKScrollView 的位置变化，不在滚动的每一帧运行JS。降低透明度与减少动态效果由系统组件适配，网页返回动画另尊重 reduced-motion。
- 页面返回由 App 的每栏目独立栈管理。关闭 WK 的文档返回手势，避免它与 hash SPA 导航冲突。左边缘拖动时当前页跟手移动，上一页预览显露，松手完成或回弹取消；首页根页不能退到 App 外。
- 根据用户收尾要求，返回距离从屏宽32%减至屏宽16%，并限制在48–72 CSS像素；很小的拖动仍取消。卡片文字恢复13px/14px/16px内边距。
- 最近6个页面保留真实DOM（包括图片、输入和内部选项状态），每栏目最多8个历史条目、最多24个返回预览，避免无界增长。首页各查询的已加载数量独立保留；收藏/对比页重进时重新读取同一原生存储。
- 对比悬浮栏放在底部导航上方，支持收起；对比页自身不重复显示悬浮栏。原生搜索键盘弹出时系统导航隐藏。图片查看器左右滑动切换图片，打开时不接管页面返回。

## 文件入口

- `app.js`：共享筛选选项、App专用统一首页、分批浏览、页面缓存和旧链接映射；通过 RANative 开关隔离网页布局。
- `mobile/main.js`：启动原生模式。
- `mobile/navigation.mjs`：三个栏目及独立历史、短距离返回阈值。
- `mobile/shell.js`：原生导航/表单桥接、滚动恢复、返回预览和完成/取消动画。
- `mobile/native.css`：App布局、卡片内边距、安全区域、底部层级；CSS导航仅为非原生环境后备，不冒称系统玻璃。
- `ios/App/App/RailAtlasViewController.swift`：系统Tab控制器、同一WebView复用、原生玻璃输入与菜单。
- `ios/App/App/SceneDelegate.swift`：实际创建 RailAtlasTabController。仅修改 Main.storyboard 不会改变这个项目的 Scene 启动入口，必须同时核对运行中的控制器。
- `capacitor.config.json`、`mobile/update-policy.mjs`：native-4 隔离旧在线 native-2 更新，避免其覆盖新UI。此次没有发布OTA或网站。
- `tests/native-home.mjs`、`tests/native-navigation.mjs`：组合查询、原选项保留、分页、旧链接、独立导航和返回阈值回归。

## 核验与范围

本轮开发中，第一版自画玻璃导航与CSS输入框被用户否定，已替换为上述系统组件。不能用“链接了UIGlassEffect代码”代替“实际加载系统导航”的运行验证。

- 车型资料：144条，705张照片，源文件未改；数据验证通过，原有书刊无URL/缺图等警告仍保留。
- 24项App自动检查，22项原逻辑检查、17项扩展UI检查及144个详情渲染检查通过；10项数据管线测试通过。
- Xcode模拟器与真机构建通过记录在本轮工作日志。
- 模拟器实操已检查系统Tab Bar、原生搜索输入/建议/首页结果、原生国家菜单/结果数量、旧收藏、对比及只看差异、分批滚动、详情返回完成/取消。
- 真机通过devicectl覆盖安装并核对1.3/build4；用户解锁后启动成功，日志确认系统UITabBarController已加载、RailAtlasShell的setState/setForms已调用、native-4的notifyAppReady成功。旧线上native-2包被兼容性检查拒绝，继续运行新版。此Mac的Device Hub要求iOS27才支持真机屏幕共享，而连接的手机为iOS26.6.2，因此不能将模拟器实操当成全部真机专项验收。
- 未做长时间内存压测或逐帧性能测量，不宣称120FPS。清晰玻璃的折射和高光随系统版本、背景内容与按压状态变化，不贴固定彩虹纹理。
