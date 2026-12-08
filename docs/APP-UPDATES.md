# 当前更新机制（2026-11-15）

2.x 原生 App 已停止使用下文的 Capacitor/HTML OTA。当前仅由原生 URLSession 在前台激活时限频检查资料清单，并提供手动更新；校验HTTPS来源、SHA-256、资料引用与已有车型ID后原子替换JSON。失败继续使用当前资料，收藏键与车型身份保持不变。原生程序更新通过 Xcode/安装包交付，网站构建不再捆绑 App UI。详情见 [原生架构](IOS-NATIVE-ARCHITECTURE.md)。

以下保留为1.x混合实现的历史记录，不是当前操作步骤。

> 2026-11-01：当前原生包为1.3/build4/native-4，加入系统Tab Bar和原生玻璃控件。旧native-2在线包不兼容，继续保留本地包；本轮没有发布网站/OTA。下次发布前须用native-4生成兼容清单。

# 网页与 App 统一更新

2026-10-31 后续 App 专用布局：用户明确本轮不发网站，故以1.2 / build 3覆盖安装交付，并隔离为native-3，线上第17版native-2资源不会覆盖此布局。更新机制继续保留；下次获准发布App更新资源时需生成native-3对应包。详情见 APP-MOBILE-UI.md。下文native-2为首次自动更新验收记录。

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
- Sites 第17版已成功发布，源提交 59a2037ec655a37541c8c8c15a366ad0013b0389，回滚目标为第16版。
- 模拟器用独立临时旧版测试包，从线上下载446968字节 ZIP；原生校验通过，进入后台后激活版本 1fc4616ef1589e25512a671aeb8f36c5cd61b07a276029cb1ef0401b61588122，notifyAppReady 确认成功。页面正常，原 CR400AF 收藏和对比保留。
- iPhone 已覆盖安装1.1 / build 2。首次 GUI 构建使用旧 SPM 依赖缓存，出现 UNIMPLEMENTED；关闭重开工程并按新依赖图完整构建后，签名包包含更新插件。真机日志确认 notifyAppReady 成功，读取线上清单并输出 RailAtlas update: current。
- 本轮未向线上投放故障包做回退演练；原生超时回退由插件提供，策略拒绝和下载失败不激活已通过单元测试。模拟器已关闭。

官方参考：[插件](https://github.com/Cap-go/capacitor-updater)、[API](https://capgo.app/docs/plugins/updater/api/)、[Apple 审核规则](https://developer.apple.com/app-store/review/guidelines/)。


2026-11-01：当前安装壳为1.4/build5/native-5。页面过渡新增原生beginTransition/endTransition桥接方法，因此提高兼容代号；旧native-2线上包不能覆盖此壳。此次只覆盖安装App，没有发布网站或更新ZIP，后续OTA必须匹配native-5。
