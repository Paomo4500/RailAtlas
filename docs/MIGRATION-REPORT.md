# RailAtlas 架构升级验收报告

日期：2026-10-30。新主项目：`/Users/ziminggong/Documents/Codex/2026-10-30/RailAtlas`。

## 原项目与安全措施

选用当前 Codex 项目最新静态网站源码 `railatlas-html-chatgpt-conversation-6ae4931a-576c/work/railatlas-site`，版本 0.5.9、Git main 提交 `03b14feaae23e5ddfff04eb267ae9463907e88fb`，原工作区干净，只有一个 worktree。其源码与 outputs 导出的当前源码一致。另发现 WorkBuddy 下独立数据库项目，本次没有修改它。

先完整备份旧会话目录（含 Git 历史、源码、历史 HTML、压缩包及研究资料），同时备份旁边的意大利车型清单和 `/Users/ziminggong/Documents/Codex/RailAtlas.html`。归档为 `../RailAtlas-backups/pre-modular-20261030-1945.tar.gz`，附 `.manifest.json`。195 个文件逐项解压读取校验 SHA256，结束前再次检查原文件哈希，全部未变。

从原 Git 仓库独立 clone（无硬链接），保留完整原历史，再迁移到新主目录。没有覆盖旧会话、没有丢弃未提交内容。新仓库移除旧托管绑定及本地 origin，未修改正式网站或部署。

## 数据保留结果

| 项目 | 迁移前 | 迁移后 |
|---|---:|---:|
| 车型 | 59 | 59 |
| 独立页面记录 | 59 | 59 |
| 图片记录 | 590 | 590 |
| 来源记录 | 279 | 279 |
| 已填写参数 | 1210 | 1210 |

59 个 `data/vehicles/<原ID>.json` 已建立，分别保存完整 model 与 series。全部字段、字段类型、数组顺序、稳定 ID、编号、图片 URL、作者、许可和来源均以递归内容摘要校验一致；新旧整库规范化 SHA256 均为 `2f78bb9bf0fb041807711f7ff5c077fc26a4ea00ff35ff184343594f6e0592ba`。

公共 catalog 保留原站点、国家、类型、制造商、运营商、参数定义、families 和 legacySeries。models 与 series 各自的不同原排序分别保留。没有研究/新增/删除真实车型，模拟新增仅存在于临时测试仓库和内存。

现有 34 条无网址书刊来源和 C80 缺图原样保留，作为质量提示；8 类既有共享品牌/家族别名允许共享并提示，不把品牌词当成车型重复。正式 ID、编号、中英文名称严格查重，其他新增别名碰撞停合并复核。未知图片日期不伪造。

## 新结构与工作区

结构及字段见根 README、AGENTS.md 和 DATA.md。生成数据 `data.json`、HTML `dist/index.html`、API 起点 `dist/data.json` 与 manifest 均自动生成，不直接编辑或提交。旧生成文件仍存在于 Git 历史和备份中。

实际工作目录：

- 主目录 `RailAtlas/`，分支 `main`。
- `../RailAtlas-agents/agent-a/`，分支 `agents/existing`。
- `../RailAtlas-agents/agent-b/`，分支 `agents/new`。

A 当前可被分配全部原 59 个已有车型，每次任务应进一步指定具体 ID。B 只能新增文件，不能改已有车型。新国家/厂家/参数定义随新文件 entities 增加，避免共享文件争写。两边有独立文件和 index；不是两个窗口共写同一目录。没有启动未经指定范围的真实资料补充或录入任务。

## 自动合并和构建

一键 `Merge.command` 检查主目录与参与 Agent 工作区干净，按 Git 提交检查文件权限和稳定身份；用共同祖先判断新增/修改范围。任意两个候选分支、或候选与 main 触碰同车型时停止，哪怕逐行 Git 合并可能成功。其余改动先在临时 worktree 合并、验证全库、运行功能检查，全部通过后 main 才 fast-forward。失败会清理临时 worktree，保留所有原分支和用户文件。

合并前自动创建 rollback 标签，合并后自动汇总车型数和数据库；不生成或发布 HTML。`Build.command` 是单独构建入口，校验与功能检查通过后才写新 HTML。数据 Agent 分支执行 build.py 会被拒绝。`Sync-Agents.command` 只向前同步已集成且干净的工作区。

`release.py` 只在干净 main 构建本地 zip 与 SHA256，不发布。未来正式站发布需单独指定目标和版本。恢复命令在新目录检出旧提交，不 reset 当前项目。

## 实测结果

- 迁移摘要与全部字段类型/内容/顺序相等：通过。
- 21 个临时 Git 仓库集成场景：全部通过。包括 A 修改 + B 新增合并、重复执行、同步、重复 ID/编号/未知别名、已知共享品牌、JSON 错误/重复 key/非有限数字、缺必填字段、失效车型引用/运营商、参数来源缺失、删除/改 ID、越权 UI/生成文件修改、双 Agent 同车型冲突、main 同车型冲突、未提交工作保护、新国家/参数、公共定义冲突、无效构建保留旧 HTML、Agent 禁止生成 HTML、非破坏恢复等。
- 原 22 项功能检查：通过。
- 新增 12 组逻辑检查：通过。覆盖全部 59 详情/来源/缩略图、无图及无效详情、384 组国家×类型×速度组合、运营速度边界、旧链接、收藏迁移、对比、损坏/禁用存储及内存第 60 车型动态展示。
- 真实浏览器 HTTP 预览：搜索 CR400AF-A 排名、详情、收藏列表、加入 CR400AF-A/CR400BF 对比、参数表、德国+动车组+300 km/h 以上筛选（2 个 ICE 型号）、刷新保持筛选与对比：通过。
- `app.js` 和 `styles.css` 与原文件逐字节相等；视觉仍为黑/炭黑/灰/白。仅 template 的车型数 metadata 改为自动占位符，测试总数改为动态读取。

证据：`docs/evidence/migration.json`、`pipeline-test.log`、`build-test.log`、`browser-smoke.png`。所有测试车型均留在可清理临时仓库/内存，不在主数据库或 A/B 工作区中。

## 使用与恢复

在 Codex App 分别把 A、B 目录添加/打开为项目，各开一个本地聊天，核对路径与分支，然后使用 WORKFLOW.md 的可复制提示词分派具体车型。不要继续从旧集中数据目录发起新任务。

日常：Agent 各自验证并提交 → 主目录双击 Merge.command → Build.command → Sync-Agents.command。正式发布是独立流程。完整启动提示、命令、冲突处理和恢复见 `docs/WORKFLOW.md`。

迁移前标签 `railatlas/pre-modular-20261030`；架构完成标签 `railatlas/modular-v1`；后续每次合并自动生成 `railatlas/rollback-*`。运行 `python3 scripts/workflow.py recover <标签>` 会在 `../RailAtlas-recovery/` 新建历史目录。完整备份同样应解压到新空目录后审查，不能覆盖正在工作的目录。

## 边界与后续

结构、引用、重复和许可字段可自动校验；事实核实、图片是否确为该车型及远程网址长期可达，仍需资料 Agent 阅读原始来源。新增/修改参数强制记录字段级 specSources。本次没有重新研究全部 1210 项旧参数，没有逐张测试 590 张远程图片，也未进行正式域名/file:// 的新回归或数万条浏览器压力测试。

本地新预览 origin 的浏览器数据与正式域名分离；旧 ID、hash 路由和 storage key 均不变，保留同一正式域名后仍兼容。AGENTS.md 是会话规则，集成入口负责检查权限，不是操作系统级沙箱。

JSON 目录、i18n、关系和静态导出为后续 API/iOS 留出路径。数万车型时全量 HTML 与客户端模糊搜索应另做性能评估和分页/索引，本次不为尚未需要的规模引入复杂服务器。
