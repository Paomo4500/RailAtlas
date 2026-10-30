# 三 Agent 日常工作

主项目：`/Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas`，分支 `main`。

| 工作区 | 分支 | 路径 |
|---|---|---|
| 集成负责人 | main | `/Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas` |
| Agent A | agents/existing | `/Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas-agents/agent-a` |
| Agent B | agents/new | `/Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas-agents/agent-b` |
| Agent C | agents/frontend | `/Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas-agents/agent-c` |

目录由 Git worktree 管理：文件、HEAD、index 分离，Git 对象历史共享。旧会话目录仍是独立旧项目，今后请只给这两个新工作区分配数据任务，避免旧集中式编辑覆盖新架构。

## 在 Codex Mac App 中开始

在 Codex 中用“打开/添加文件夹（项目）”分别选择上述 A、B、C 目录，每个目录开一个新聊天。三者都已是隔离 worktree，按本地目录打开即可，不必再从旧目录创建嵌套 worktree。确认每个聊天的工作目录与分支符合表格。不同版本 App 的按钮名称可能略有不同；核心是聊天绑定各自不同目录，而不是仅开两个共用目录的窗口。官方说明：[Git worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees)。

本次只配置工作区及启动提示词，未擅自开启车型资料研究或录入真实新车型的长期任务。可将以下提示词分别发到对应的新聊天。

Agent A：

> 你在 RailAtlas Agent A 工作区，先读取 AGENTS.md 和 config/agents.json，确认分支 agents/existing。只完善我本次指定的已有车型（在 a.assignedIds 范围内）：【填车型 ID】。只修改对应 data/vehicles/<id>.json，阅读可靠原始来源，无法核实则保留为空。保留稳定 ID 与图片署名；技术参数变更填写 specSources。运行只读验证，检查 diff，仅提交允许的车型文件。不要改共享配置、UI、生成文件，不要合并、生成正式 HTML 或发布。最后报告修改内容、来源与 commit。

Agent B：

> 你是 RailAtlas Agent B，开始前读取 AGENTS.md、config/agents.json 和 docs/AGENT-B-TASK.md。你的长期职责是在唯一 RailAtlas 主项目的原有车型基础上持续新增可靠核实的新车型。worktree 只用于隔离，与主项目共享最终数据库。先检查 main 和 B 的实际车型数、既有提交与未合并成果，不丢弃有效记录；按用户授权范围分批录入、验证、提交并继续下一批。提交后向集成负责人交接；仅分支已提交不能算已进入网站。由负责人使用主项目流程合并、构建并验收首页/数据库/搜索/分类/详情及旧收藏对比，报告 main 中实际总数和未合并项。不得重建主库、创建独立网站、覆盖 A/C 或自行发布。如果本轮用户只要求修改任务配置，不得自行执行车型录入。

Agent C：

> 你在 RailAtlas Agent C 工作区。先读取 AGENTS.md 与 config/agents.json，确认分支 agents/frontend。负责我本次指定的网站架构和前端任务：【填写任务】。只修改 C 白名单中的源码，保持纯黑/炭黑/灰/白中性色、现有数据契约、稳定 ID、旧链接和收藏/对比兼容。不得修改车型、共享数据和治理/合并/验证规则，不得提交生成文件或部署。允许本地构建预览；完成后跑 build.py、tests/test_pipeline.py 和针对性前端测试，逐项提交允许的源码，报告实现、验证结果和 commit。

三边都可以同时工作。AGENTS.md 是工作规则，真正的集成权限检查在 Merge 脚本；它不是操作系统级文件沙箱。

## 合并与更新本地网站

1. 各 Agent 在自己的目录完成并提交。未提交的工作不自动 stash 或丢弃；Merge 会停止并指出目录。
2. 在主目录双击 `Merge.command`。它验证每个分支的累计改动范围，在临时 worktree 合并，校验数据与引用，跑 22 原功能 +12 扩展检查；涉及 C 时还执行候选构建和 tests/frontend/*.test.mjs。遇到两个分支触碰同车型、主分支同车型变更、重复编号/名字/新增别名碰撞、格式错误等情况立即停止；不会覆盖主项目。
3. 成功后自动更新主分支和汇总 `data.json`。双击 `Build.command` 生成已验证的 `dist/index.html`、`dist/data.json`、`dist/manifest.json`。
4. 双击 `Sync-Agents.command` 为下一轮同步。它要求所有已提交成果都已集成、工作区干净；只 fast-forward，不 reset、不覆盖未提交修改。

命令行等价操作：

```sh
cd /Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas
python3 scripts/workflow.py merge
python3 build.py
python3 scripts/workflow.py sync
```

也可只合并一个 Agent：`python3 scripts/workflow.py merge a` 或 `merge b` 或 `merge c`。重复运行无新提交时会安全提示无待合并内容。

本地预览：

```sh
python3 -m http.server 8876 --bind 127.0.0.1 --directory dist
```

打开 `http://127.0.0.1:8876/`。保持相同正式域名和 hash 路由，浏览器收藏/对比键无需迁移；但 localhost 新端口、浏览器或文件路径会有独立本地存储，不能在新预览地址直接读取正式域名的收藏。本地 `file://` 由浏览器策略决定，本轮主要验证 HTTP 预览。

## 单独的发布流程

`python3 scripts/release.py` 再次执行完整构建并生成 `releases/railatlas-<commit>.zip` 和 SHA256。它只打包本地内容，无上传或部署行为。同一 commit 已有包时拒绝覆盖；可保留旧包，审查版本后再生成新 commit。

未来正式发布时，负责人应单独确认网站目标与版本，将本地包交给现有托管流程。新目录未配置 Git remote 和 Sites 托管绑定，防止沿旧发布脚本覆盖正式站。不要从旧项目继续编辑汇总 JSON 后发布。

## 错误与冲突

失败消息标明路径或重复项，所有原提交保留。不要复制整个 data.json，也不要使用 ours/theirs 静默丢弃车型修改。先由负责人查看两个单车型文件的 diff，与来源核对，再在专门协调分支做经审查的解决方案；若主分支已改同车型，保守策略也会要求显式协调，哪怕 Git 能逐行自动合并。

config/shared-aliases.json 已登记的品牌/家族别名（如复兴号、和谐号、Fuxing）可以跨车型共享并产生提示；它们不能用来绕过正式名称或编号重复检查。其他新别名碰撞需要负责人确认其是否同型号、家族名或跨代品牌；扩大白名单由负责人在 main 审查、补充测试，不能改基线快照伪造历史。

## 恢复

- 原完整备份：`../RailAtlas-backups/pre-modular-20261030-1945.tar.gz`，附 SHA256 和逐文件 manifest。
- 原 Git 提交：`03b14feaae23e5ddfff04eb267ae9463907e88fb`；原历史完整继承到新仓库。
- 迁移前标签：`railatlas/pre-modular-20261030`。
- 迁移完成标签：`railatlas/modular-v1`。
- 每次成功集成前自动创建 `railatlas/rollback-<UTC时间>`。

安全检出旧版本：

```sh
python3 scripts/workflow.py recover railatlas/pre-modular-20261030
# 或用 Merge 成功消息给出的 railatlas/rollback-* 标签
```

恢复在 `../RailAtlas-recovery/<commit>-<时间>/` 新建独立目录，不修改主目录和任何 Agent 文件。旧版本可使用自己的 build.py 构建。恢复正式发布也属于独立发布任务，需要核对正式环境目标。

如需还原完整原始目录，先将 tar 解压到新空目录并用 manifest 核对，再选择使用；不要覆盖当前工作目录。

## 维护与更多 Agent

负责人在 main 审查更新 `config/agents.json`，新角色配置独立分支、mode=existing/new 及 assignedIds，然后提交、运行 `python3 scripts/workflow.py setup`。目前一键 Merge 默认包含所有已配置 Agent；也可显式传 key，如 `python3 scripts/workflow.py merge a b c`。避免分配重叠；工作区同步需所有受管角色无未合并提交。脚本运行前应先确保项目文件已提交，初始化不会自动提交用户修改。
