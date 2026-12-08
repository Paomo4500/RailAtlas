# RailAtlas 项目规则

每次开始或接续任务时，先读取 [KNOWLEDGE.md](KNOWLEDGE.md) 获取项目共享知识，再核对当前文件与 Git 状态。完成相关工作后维护其中受影响的已确认约定和知识；数据批次明细继续记录在 docs/DATABASE-PROGRESS.md。共享知识不替代当前用户要求、事实验证或发布授权。

所有功能开发须读取并遵循 [Web → iOS 长期计划](docs/WEB-IOS-ROADMAP.md)。2026-11-15 用户明确要求 App 完全脱离网页式开发，现有 Xcode 工程已迁为 UIKit + SwiftUI；Web 与 iOS 只共享权威车型数据，不共享 HTML/CSS/JS 界面。iOS 入口为 `ios/App/App/Native*.swift`，导航交给系统 UINavigationController；不重新接回 WebView、DOM 路由或手工网页快照。旧实现位于 `legacy/hybrid/`，仅供历史查阅。保持单一数据库，不另建 App 工程或第二套车型源。

所有 Agent 直接在 /Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas 的 main 工作，可按用户任务修改车型数据、网站源码和公共配置。没有角色文件白名单、专用分支、Worktree 或专用合并流程。

开始工作先检查 git status 和当前 diff，保留其他会话未提交内容；多人编辑同一个文件时先协调，不能覆盖、reset 或清理他人的工作。共享目录不提供自动冲突隔离。提交只暂存自己负责的文件；同一文件混有他人修改时先协调后提交。

每款车型唯一权威源为 data/vehicles/<稳定ID>.json，字段见 docs/DATA.md。已有 ID 不变，不删除已有车型。新增先查 ID、编号、名称与别名，避免重复。参数须可靠来源并提供 sc/specSources；未知留空。图片保留原文件页、作者、许可和日期，不编造来源或授权。

app.js、styles.css、template.html 是网站源码。保持纯黑、炭黑、灰、白，不引入深蓝色；保留旧链接及收藏/对比兼容。data.json 与 dist/ 是自动生成文件，通过程序更新，不手工编辑。

数据修改后运行 python3 scripts/database.py validate；网站修改后运行 python3 build.py；验证逻辑或构建变更运行 python3 tests/test_pipeline.py。iOS 变更运行 `python3 scripts/test-native-ios.py` 和对应 Xcode 构建/实际 UI 检查；资源由 `scripts/prepare-native-ios.py` 直接生成。导航、标题、搜索或布局变更须按 [iOS 界面回归检查](docs/IOS-UI-REGRESSION.md) 核对实际画面，尤其检查详情返回和标签切换后的首页标题；不能用无障碍节点存在代替视觉验收。提交前 git diff --check。数据库进度维护于 docs/DATABASE-PROGRESS.md。

网站本地构建使用 Build.command 或 python3 build.py；本地发布包使用 scripts/release.py。正式部署需用户明确授权并核对目标及回滚版本。项目外备份保留历史，不能把旧备份的操作规则当成现行流程。
