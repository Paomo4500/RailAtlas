# 数据格式与扩展

车型权威源为 `data/vehicles/*.json`；一个文件保存一辆车型记录及其唯一页面记录。保留全部旧字段，而不是从车型重新推测页面介绍。

| 位置 | 字段 | 含义 |
|---|---|---|
| 顶层 | schemaVersion | 文件结构版本，当前为 1 |
| 顶层 | model / series | 完整旧车型 / 完整独立页面对象 |
| 顶层 | entities | 可选，随本车型新增的公共定义，见下文 |
| model | s / sr | 稳定 ID / 对应页面 ID，二者相同 |
| model | c / n / e / al | 车型编号、中文名、英文名、别名列表 |
| model | cat / pw / st | 分类 ID、动力、服役状态 |
| model | fm / iy / pf / up | 编组说明、投入年份、旧保留字段、资料更新时间；原 null 保留 |
| model | sm / ov / dv / ft / rl / fam | 摘要、介绍、发展史、技术特点、关系说明、自由文本系列名 |
| model | ct | `[[国家代码,原有标记],...]` |
| model | mf | `[[制造商ID,全名,短名,角色],...]` |
| model | op | `[[运营商名称或ID,投入年份,...],...]`，保留名称表示；名称或 ID 必须匹配注册表，新运营商用 entities.operators 定义 |
| model | sp | 参数 key -> `[值,...原保留内容]`；数字或范围/分型文本都合法 |
| model | sc | `[[标题,发布者,URL],...]` |
| model | md | `[[原图URL,缩略图URL,说明,作者,许可名,许可URL,原文件页URL,日期,类型],...]` |
| model | rel | 其他车型稳定 ID 数组，必须存在 |
| model | specSources | 新增可选映射；新参数、变更参数强制填写，key -> sc 中有效 URL 数组 |
| model | i18n | 可选，BCP-47 语言代码 -> 翻译对象，如 `{ "en": { "ov": "..." } }`；当前网页继续读取旧 n/e/ov |
| series | s / ms | 相同稳定 ID；ms 仅含该 ID |
| series | n / e / cn / cat / sm / hi | 页面名称、国家/分类显示名、摘要、历史正文 |
| series | ct / cu | 首张图片的缩略图 / 原图，无图均为 null |
| series | ft | 原首页精选布尔标记，不是车型总数 |
| series | family / familyNames | 可空系列关系 / 搜索用系列名称 |

图片类型：`exterior`、`interior`、`cab`、`detail`、`livery`、`history`、`drawing`。来源的 URL 做语法与引用存在性检查；校验不宣称已验证网络可达、图片内容真实或技术事实正确。现有书刊空 URL、未知图片日期、缺图被保留并显示质量提示。

新参数或公共实体不需要开发者 编辑共享配置。例如在新增车型文件顶层添加：

```json
{
  "entities": {
    "countries": [{"c":"IT","n":"意大利","o":100}],
    "manufacturers": [{"s":"example-maker","n":"已核实的全名","a":"短名","c":null}],
    "specDefs": [{"k":"new_parameter","n":"参数名称","u":"mm","g":"basic","a":"all","o":100,"t":"number"}]
  }
}
```

以上仅演示结构，不是可提交的事实记录。完整文件仍需 model、series。相同公共 ID 的定义必须逐字段一致，冲突会停止集成。`specDefs` 的 g 使用 basic/dimension/performance/electrical/passenger/freight；新大组需要负责人安排前端支持。保留未知扩展字段，当前网页不会自动展示任意新字段。

文件名用稳定 ID，不把国家/分类放到可变身份中。国家可以增加，车型可以跨国，不因运营国家改变而改 ID。1 万车型仍可使用本目录，构建线性读取并用哈希表校验大部分引用；别名归一化后碰撞检查不依赖人工总数。config/shared-aliases.json 中既有品牌/家族别名允许共享并报告提示；与正式 ID/编号/名称碰撞仍阻断，其余新碰撞停止供负责人审查，不能静默生成重复记录。

`config/identity-lock.json` 中仅记录原顺序和必须保留的旧 ID；新 ID 自动加入汇总，不必追加手工总数或原顺序。新条目按稳定 ID 排在旧顺序之后。`tests/fixtures/baseline-data.json` 只作原始快照和旧例外的证据，修改车型只读 data/vehicles。

扩展路径：i18n 和 specSources 提供语言与来源追踪；rel 保持车型关系；`dist/data.json` + manifest 是未来 iOS/API 的静态消费起点。数万车型时单 HTML 全量加载、客户端模糊搜索和图片列表会成为性能瓶颈，届时应添加分页/搜索索引或 API；本次没有声称做过数万条浏览器压力测试。

新增可选显示关系字段：`model.browseFamily`（稳定系列关系键）、`browseFamilyName`（显示名）、`browseFamilyDefault`（默认代表型号）。它们仅用于浏览投影，不改变独立车型ID或单车型收藏/对比。

未知信息的明确表达：货车可在制造厂尚未查明时使用 `mf: []` 与 `manufacturerStatus: "unidentified"`；前端隐藏制造商空卡。未投入运营的车型可在 `st: "under_development"` 时使用空 `md`，但必须附 `mediaStatus: {"state":"not_available","reason":"具体缺图原因"}`，并保留可追溯来源；其他新增车型仍要求有授权照片。缺图不允许用其他型号冒充，投运后须补充真实照片。
