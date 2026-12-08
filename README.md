# RailAtlas

项目共享知识与会话记忆入口：[KNOWLEDGE.md](KNOWLEDGE.md)。所有在此项目工作的会话从这里接续约定、历史决定和已知问题。

长期开发路线：[Web → iOS 计划](docs/WEB-IOS-ROADMAP.md)。当前 Web 与原生 iOS App 共用一套权威车型数据，各自维护界面和发布流程。

iOS 已采用 UIKit + SwiftUI：[开发与真机安装说明](docs/IOS.md)、[原生架构审查](docs/IOS-NATIVE-ARCHITECTURE.md)。双击 `Open-iOS.command` 会直接验证/准备原生 JSON 资料并打开原 Xcode 工程，无需网站构建或 Capacitor。原生测试：`python3 scripts/test-native-ios.py`。

所有 Agent 使用同一正式项目目录直接编辑数据和网站源码。规则见 [AGENTS.md](AGENTS.md)，数据字段见 [docs/DATA.md](docs/DATA.md)，数据任务见 [docs/DATABASE-PROGRESS.md](docs/DATABASE-PROGRESS.md)。

- data/vehicles/：每车型独立 JSON，唯一权威数据源。
- data/catalog.json、config/：公共元数据、稳定 ID 和别名校验配置。
- app.js、styles.css、template.html：网站源码。
- scripts/database.py：验证与自动汇总。
- build.py / Build.command：验证后构建网站。
- scripts/release.py：本地发布包。
- tests/：数据与网站回归检查。
- data.json、dist/：自动生成文件。

```sh
python3 scripts/database.py validate
python3 tests/test_pipeline.py
python3 build.py
```

直接编辑正式项目，不需要专用合并或同步命令。多人共享文件时先检查当前修改，避免相互覆盖。发布为单独授权步骤。
