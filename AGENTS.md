# RailAtlas 项目规则

## 目标与结构
RailAtlas 是全球铁路车辆数据库。保持现有搜索、分类探索、详情、收藏、对比与旧链接兼容；未来可扩展至 iOS/API。当前架构只使用本地 JSON、Python 3.11+ 标准库和 Node.js 22+，不引入服务器或第三方数据库。

- `data/vehicles/<stable-id>.json`：每款车型一个文件，唯一权威车型源。
- `data/catalog.json`：公共国家、分类、制造商、运营商、参数定义、历史系列与网站元数据。
- `config/identity-lock.json`：迁移前 ID 和两套显示顺序；只由负责人审查维护，不能删 ID 绕过验证。
- `config/agents.json`：Agent 角色、分支、已有车型的分配范围。
- `app.js`、`styles.css`、`template.html`：网页源文件；当前数据 Agent 无编辑权。
- `scripts/database.py`：验证和自动汇总；`scripts/workflow.py`：隔离集成。
- `data.json`、`dist/`、`reports/`、`releases/`：自动生成，不直接编辑，不提交。
- `tests/fixtures/baseline-data.json`：只读迁移证据，不作为构建数据源；禁止用旧数据覆盖车型源。

## 数据结构与 ID
文件结构为 `{ "schemaVersion": 1, "model": {...}, "series": {...}, "entities": {...} }`。`entities` 可省略。完整字段和元组见 `docs/DATA.md` 与 `data/vehicle.schema.json`。

`model.s` 为稳定身份 ID；`model.sr`、`series.s`、`series.ms[0]` 和文件名必须等于该 ID；`series.ms` 只能含这一项。旧 ID（例如 `25g`、`ice-4`）永久保留，不因更名、翻译、排序、路径调整改变。新增使用小写 ASCII 数字和连字符，推荐 `<country>-<model>`（如 `it-etr-xxx`，仅示意，不代表已录入）；不要使用可变序号、数组下标、当前总数或随机临时 ID。先搜索全库 ID、编号、中英文名与别名，再创建文件。

`model` 保存原参数、介绍、图片、来源及关系；`series` 保存该车型的页面摘要、封面及旧页面元数据。它们在同一权威文件中，不从汇总文件反向编辑。封面 `ct/cu` 必须对应首张 `model.md` 图片。旧数组结构保持兼容，不重命名旧字段。未知参数不填或用 null，不编造，不以设计速度替代运营速度。

## 信息、来源与图片
技术参数优先查制造商、运营商、监管机构、正式技术手册。分清子型号、编组、年代、功率口径和运营条件。每条 `sc` 为 `[标题, 发布者, URL]`；已有无网址书刊原样保留，新增引用必须提供可核对网址。

新增车型的所有非空参数，以及修改过的既有参数，必须提供 `model.specSources`，格式 `{"speed_operating":["https://..."]}`；每个 URL 必须同时在 `sc` 中。验证器核对引用结构，事实仍须人工/Agent 阅读来源核实。不可查证时留空，并在提交说明中交代；不要为了检查通过补造数字或来源。

`md` 图片必须保留原图/缩略图 URL、说明、作者、许可名称、许可链接、原文件页、日期和类型。新增车型至少一张有可核实许可的照片；未知拍摄日期可留空。不可把搜索缩略图视为可自由使用，不伪造署名或把版权不明图片重新上传。既有 C80 缺图只作为质量提示，严禁为通过校验伪造照片。

## 三 Agent 编辑权限
先运行 `git status --short --branch` 与 `git worktree list`，确认当前目录及分支；读 `config/agents.json`。

- Agent A：只在 `agents/existing` 的独立 worktree 工作；只能修改 `assignedIds` 范围内已有 `data/vehicles/*.json`。不能新增、删除、更名车型，不能更改稳定身份。
- Agent B：开始或继续任务前必须读取 `docs/AGENT-B-TASK.md`，以其中的统一主库、持续录入和集成验收要求为准。只在 `agents/new` 的独立 worktree 工作；原则上只新增车型文件，不能改/删已有文件。可在新文件的 `entities` 中声明新国家、制造商、分类、运营商或参数定义；不要修改公共 catalog。
- A、B 均不得编辑 UI、公共配置、生成文件、测试、脚本、规则；不得运行正式网站生成/发布流程，不得 push、部署或覆盖旧 HTML。允许运行只读验证。汇总/本地预览由集成负责人完成。
- Agent C：在 `agents/frontend` 的独立 worktree 负责网站架构、前端交互、性能、响应式和可访问性。允许修改 app.js、styles.css、template.html、build.py，以及 src/、assets/、scripts/frontend/、tests/frontend/、docs/architecture/；精确白名单以 main 的 config/agents.json 为准。
- C 可以验证数据、生成自己目录中的本地预览和运行测试；不得修改车型数据、公共 catalog、身份锁、角色配置、数据库验证/集成/发布脚本、既有回归测试、AGENTS.md 或迁移证据，不得提交生成文件或部署。数据结构/规则变更须先提出方案，由集成负责人处理。
- C 的改动必须保持稳定 ID、旧 URL 和浏览器收藏/对比存储兼容，维持纯黑、炭黑、灰、白，不引入深蓝色 UI。没有具体任务时不主动大规模重构。
- 需要越权修改、共享定义冲突或同车型重复分配时，报告负责人，不扩大权限、不绕过验证。
- 未来 Agent 由负责人在主分支增加角色/专用分支与独立目录，明确分配 ID；同一车型不得同时分配给多名资料 Agent。

## 提交、合并与测试
开始新一轮前，负责人从主目录运行 `Sync-Agents.command`（仅在所有工作区干净且提交已集成时向前同步，不重置未合并工作）。资料 Agent A/B 完成后运行：

```sh
python3 scripts/database.py validate
git diff --check
git add data/vehicles/<本次允许的文件>.json
git commit -m "data: 说明车型和核实来源"
```

C 应运行 `python3 build.py`、`python3 tests/test_pipeline.py`、`git diff --check`，仅逐项暂存白名单内的改动；新增前端测试放在 tests/frontend/*.test.mjs。合并 C 时还会在临时目录执行构建和这些测试。不得通过削弱现有测试解决失败。

不要 `git add .` 混入其他工作，不改其他会话目录，不 stash/reset/force push 用户修改。未提交更改会阻止集成，避免漏合并。

负责人在主目录运行 `Merge.command`。它逐分支检查权限，在临时 worktree 合并已提交内容，阻断同车型并行修改、重复 ID/编号/名字/新增碰撞别名、缺字段、错误引用和无效来源。任何不安全冲突都停止，保留原分支与主目录。不得用覆盖整个 `data.json` 合并。

验证及 22+12 组功能检查通过后，主分支只做 fast-forward，自动汇总 `data.json`；合并前创建 `railatlas/rollback-*` 标签。C 的临时验证可构建预览，main 的正式本地 HTML 仍由单独 Build 生成；不发布。并行 Agent 不应直接合并主分支。

代码/流程变更须跑 `python3 tests/test_pipeline.py`；数据修改须跑验证及合并流程。严格检查在集成入口执行，AGENTS.md 本身不是文件系统权限沙箱。禁止以跳过检查或修改 identity-lock 的方式解决失败。

## 构建、版本与发布
`Build.command` / `python3 build.py` 先验证并汇总，再执行功能检查，全部通过才写入 `dist/index.html`、`dist/data.json` 与 manifest。架构初始化时 app.js/styles.css 保持字节不变；后续由 C 按具体任务审慎修改。UI 永久遵守纯黑、炭黑、灰、白的中性色；不得引入深蓝色 UI，也不进行无关改版。

网站版本由负责人按发布内容维护 `data/catalog.json` 中 `site.version`；车型数量从文件自动统计。`python3 scripts/release.py` 单独生成本地 release zip 与 SHA256，不联网发布；正式发布需单独获得用户指令并核对目标、内容与回滚版本。本仓库已移除旧托管绑定和 Git remote，不能从旧会话直接发布新架构。

恢复优先使用 `python3 scripts/workflow.py recover <标签或commit>`，在新目录只读检出历史版，再审查恢复方案；不要直接 reset 当前目录。完整原项目备份位于主目录同级 `RailAtlas-backups/`。详细操作见 `docs/WORKFLOW.md`。
