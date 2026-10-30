# RailAtlas · 模块化本地数据工程

从 0.5.9 静态网站完整迁移；59 个车型文件为唯一权威车型源，保留原稳定 ID、字段、页面、590 条图片及来源。无需安装第三方包，使用 Python 3.11+ 和 Node.js 22+。

- **工作规则**：[AGENTS.md](AGENTS.md)
- **三工作区、启动提示词、合并、发布与恢复**：[docs/WORKFLOW.md](docs/WORKFLOW.md)
- **字段、来源、图片与扩展格式**：[docs/DATA.md](docs/DATA.md)
- **实施结果和验收**：[docs/MIGRATION-REPORT.md](docs/MIGRATION-REPORT.md)

```text
RailAtlas/
├── data/
│   ├── vehicles/<stable-id>.json   # 唯一权威车型源
│   ├── catalog.json               # 公共元数据
│   └── vehicle.schema.json        # 编辑器结构参考
├── config/                        # 稳定 ID/原顺序、角色分配
├── scripts/                       # 验证、集成、恢复、本地打包
├── tests/                         # 原数据证据和集成测试
├── docs/
├── app.js / styles.css / template.html
├── data.json                      # 自动生成，不直接修改/提交
├── dist/                          # 自动生成的网站、JSON、manifest
├── Build.command
├── Merge.command
└── Sync-Agents.command
```

快速使用：双击 **Merge.command → Build.command → Sync-Agents.command**。正式发布是单独流程；这些命令不会部署。

```sh
python3 scripts/database.py validate      # 只读校验
python3 scripts/database.py aggregate     # 负责人自动汇总
python3 build.py                          # 验证与功能测试后生成 HTML
python3 tests/test_pipeline.py            # 一次性临时仓库完整集成测试
```

`migration-check` 只用于初始迁移全量深比较，后续资料正常更新后不再预期与旧快照相同。

已配置 Agent C：`../RailAtlas-agents/agent-c` / `agents/frontend`，负责网站架构与前端；一键 Merge 自动包含 A、B、C。C 的源码白名单和任务提示词见 AGENTS.md 与 WORKFLOW.md。
