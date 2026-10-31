# 网页与 App 统一更新

2026-10-31 起接入个人 iPhone 测试版的网页资源自动更新。原生壳版本 1.1 / build 2；首次启用必须覆盖安装一次。旧版 1.0 不包含更新插件，不能自行获取这次原生能力。

## 日常发布

仍然在同一 RailAtlas 主目录修改车型、app.js、styles.css 或 template.html。运行 `npm ci` 安装锁定依赖后，`python3 build.py` / `npm run build` 会同时生成：

- `dist/index.html`：网站。
- `mobile/www/`：含原生存储、外链、更新入口的 App 网页资源。
- `dist/updates/latest.json` 与内容寻址 ZIP：供已安装 App 下载。

按 Sites 流程把整个 dist 发布到原站点；不能只上传 index.html，也不能只发布 data.json。发布前保留回滚版本。App 无需连接电脑即可在联网启动、返回前台或前台每五分钟检查新版本；前台检查至少间隔一分钟。下载在后台完成，下一次切出/重新打开时切换，不强制中断阅读。

## 验证与回退

`@capgo/capacitor-updater` 8.54.0 使用手动自托管模式，不使用 Capgo 云账号。所有更新来自原站 HTTPS 域名；统计、默认更新服务和渠道请求均关闭。SHA-256 校验由原生插件在解压前执行。当前信任边界为现有网站的 HTTPS 发布权限，未额外引入离线签名密钥。

`mobile/update-policy.mjs` 验证元数据结构、原生兼容版本、哈希、同源文件地址与大小；失败继续使用本地版本。原生包标识为 native-2；新增原生插件/权限/API 时必须提升这一标识并重新发原生包，不能只改网页资源。

只有存储读取和主页面渲染成功后才调用 notifyAppReady。新资源未在30秒内确认可用时，原生插件回退。失败版本保留错误标记，防止每次启动重复尝试；新的内容版本仍可更新。收藏仍保存在 UserDefaults，和可替换资源目录分离。新版本激活之前先等待当前保存队列完成。

## 检查

```sh
npm run test:ios
python3 tests/test_pipeline.py
python3 build.py
npx cap sync ios
```

发布网站不用再构建 iPhone 安装包；更新原生功能则需要构建。自动更新不延长 Personal Team 开发签名的有效期；签名过期需要重新安装/签名。将来 App Store 分发仍须遵守 Apple 对功能和可下载代码的规则，不能把该机制当成免审发布任意原生功能。

## 当前验证范围

- 12 项存储及更新策略测试通过；10 项数据流水线测试通过；原有网页逻辑回归通过。
- iOS 模拟器原生编译通过。
- 发布、真实下载与激活结果完成后记录在本节；未完成前不视为自动更新端到端验收通过。

官方参考：[插件](https://github.com/Cap-go/capacitor-updater)、[API](https://capgo.app/docs/plugins/updater/api/)、[Apple 审核规则](https://developer.apple.com/app-store/review/guidelines/)。
