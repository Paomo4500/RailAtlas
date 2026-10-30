# RailAtlas V0.5.4 本地源码

无需 npm 或框架安装。界面、数据和交互拆分维护，再导出为一个 HTML。

- `app.js`：路由、搜索、筛选、收藏、对比与图片交互。
- `styles.css`：主题和全部页面布局，末尾为原型共同样式。
- `data.json`：原有 59 个独立车型与 590 条照片记录。
- `template.html`：HTML 外壳。
- `build.py`：生成 `dist/index.html`。
- `check.mjs`：22 项核心逻辑校验，需要 Node.js。

在本目录运行：

```sh
python3 build.py
node --check app.js
node check.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory dist
```

浏览器访问 http://127.0.0.1:8765/。也可手动双击导出的 HTML。
本次自动浏览器检查仅覆盖 HTTP 预览；内置浏览器禁止 file:// 导航，未验证直接双击的运行结果。

照片仍从 Wikimedia 联网加载，收藏和对比保存在当前浏览器，域名、端口或文件位置变化可能对应另一份本地存储。

首页临时顺序在 `DISCOVER_POLICY` / `buildDiscoverOrder` 中独立维护，保留四款精选、四款每日推荐及无重复后续内容。RA-052 正式顺序尚未确认。

已按 V0.4 确认的纯黑与页面结构调整，并参照聊天附带截图还原共同样式。引用没有提供最终原型源码，未完成与最终 V0.4 所有页面的逐像素比对。

V0.5.2：车型数据库页已删除专业筛选，直接展示全部型号；保留搜索、排序和卡片/列表切换。探索页继续提供分类浏览。

V0.5.3：探索页增加最高运营速度分类，可与国家、车辆类型组合；系列内同一个型号必须满足全部条件。速度缺失时归入未知，不使用设计速度替代。

V0.5.4：59 个已有具体型号分别作为独立条目展示。ICE 各代、25G/K/T、TRAXX BR185/187、LINT81/54、CR400AF/A/B 均独立。原系列资料保存在 families，旧链接通过 legacySeries 兼容；旧系列收藏首次迁移到对应车型，新收藏使用 railatlas-favorites-v2，具体型号的对比 ID 保持不变。

V0.5.4 资料补充：使用中车、DB、S-Bahn Berlin、vlexx、Alpha Trains、Akiem 与 mobil.nrw 的产品和运营资料更新参数；移除参数备注和核实状态文字。照片总数 590，保留作者、许可和原始文件链接。
