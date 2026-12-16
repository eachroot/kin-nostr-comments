# KinTalk-kit · 网页评论组件

KinTalk-kit adds [KinTalk](https://github.com/eachroot/kintalk) comments to static websites with one script. Both projects are part of [EachRoot](https://github.com/eachroot). [Live demo](https://kintalk.eachroot.org/#demo) · [Setup guide](https://kintalk.eachroot.org/#guide) · [Single-file build](https://cdn.eachroot.com/kintalk/v1/comments.js)

KinTalk-kit 是 EachRoot（森邻）为 KinTalk（邻语）提供的开源网页评论组件。它可以独立嵌入静态网站，默认连接 [KinTalk](https://github.com/eachroot/kintalk)，也支持自建中继。

## 一行接入

把这行放在 HTTPS 文章模板正文之后，每页一次。可在 [示例文章](example/index.html) 查看完整结构。

```html
<script src="https://cdn.eachroot.com/kintalk/v1/comments.js" defer></script>
```

组件包含界面、样式和签名验证。阅读公开讨论无需账户，也不会创建访客身份。自 1.1.0 起，留言和回复默认使用访客身份，无需安装扩展。已有 Nostr 身份的读者可以在发送前选择 [NIP-07 签名器](https://github.com/nostr-protocol/nips/blob/master/07.md)。无需在网页输入私钥。

## 访客身份和隐私

- 首次发送时，组件为当前浏览器和站点生成签名密钥。刷新页面或打开同源文章可以继续使用。不同来源各自独立，路径网关上的 `/ipns/<name>` 和 `/ipfs/<cid>` 还按首段名称隔离。更换浏览器、访问域名或清除站点数据后，原身份无法自动找回。
- 浏览器使用不可导出的 AES-GCM 密钥封装访客私钥，在 IndexedDB 保存密文、随机向量和封装密钥。同源脚本仍可能调用这些能力。访客身份只适合在受信任的站点留言。要跨站使用已有身份，请选择自己的 Nostr 签名器。
- 沙箱或存储异常时，未发送的文字会保留。读者可明确选择“仅本页使用临时访客身份”，再点击发送。重新加载页面会失去临时身份。选择 Nostr 时，即使签名器不可用或用户拒绝授权，组件也不会改用访客发送。
- 评论、回复、文章标识和签名公钥公开可见。中继和读者可能保留副本，删除本机身份不会删除公开消息。站主应说明本站存储行为、所用中继和管理方式。

## 接入地址

[KinTalk 官网](https://kintalk.eachroot.org/zh/) 提供中英文接入指南和在线演示。

| 用途 | 地址 | 说明 |
| --- | --- | --- |
| KinTalk 接入指南 | [kintalk.eachroot.org](https://kintalk.eachroot.org/zh/#guide) | 演示保留原讨论标识 |
| 托管脚本 | `https://cdn.eachroot.com/kintalk/v1/comments.js` | 第三方网页可直接引用 |
| NIP-11 查询 | `https://kintalk.eachroot.com/` | 请求头使用 `Accept: application/nostr+json` |
| Nostr 评论读写 | `wss://kintalk.eachroot.com/` | 可选择自建中继 |

只更换脚本来源时，保留文章的[讨论标识](#文章标识)和中继地址。使用 CSP 的站点在切换时更新 `script-src`，`connect-src` 继续允许所选中继。

## 可选配置

```html
<div id="nostr-comments"></div>
<script src="/assets/comments.js" defer
        data-relay="wss://kintalk.eachroot.com/"
        data-theme="auto" data-lang="zh-CN"></script>
```

- 下载单文件脚本放到网站的 `/assets/` 目录即可自托管。需要联网获取实时评论。若配置 CSP，在 `script-src` 中允许脚本来源，在 `connect-src` 中允许中继地址。若样式要求 nonce，组件会沿用脚本元素的 nonce。
- 未指定容器时，组件出现在脚本所在位置。在 head 中加载时，依次查找 article、main 或 body 并附加到末尾。
- 默认使用 `wss://kintalk.eachroot.com/`。自定义中继需接受 NIP-22 网页留言和回复，支持 `kind:1111` 和大写 `#I` 订阅。不同中继不会自动复制历史。
- `data-theme` 可选 `auto`、`dark`、`light`。默认跟随系统。语言默认跟随页面或浏览器，可用 `data-lang="en"` 或 `data-lang="zh-CN"` 固定。
- 选填 `data-topic` 可沿用已有的 HTTPS 讨论标识。例如 `https://example.org/posts/6b1a80a5-298e-4d4e-9588-016afb98fe3c/`。每篇文章使用不同标识。迁移时可从旧页面的 `document.querySelector('[data-kintalk-comments]').dataset.topic` 取得原值。

## 文章标识

优先级从高到低为发布器的文章配置、显式 `data-topic`、页面 canonical 地址、当前页面地址。显式标识以小写 UUID 和斜杠结尾，最长 255 字节。

v1 对普通 URL 使用浏览器 URL 序列化，协议统一为 HTTPS，移除查询参数和片段。已有小写 UUID 目录直接沿用。其余路径根据规范 URL 的 SHA-256 前 16 字节设置 UUIDv8 版本与变体位，拼接为 `https://原主机/.well-known/nostr-comments/<uuid>/`。它仅作为 Nostr 讨论标识，站点不需要发布这个文件。路径大小写和结尾斜杠有意义。如果使用查询参数或片段区分文章，请提供逐篇独立的 canonical 或显式标识。切换域名时保留原 canonical 或旧讨论标识。

## KinPage

KinPage 发布时将 KinTalk-kit 脚本放在站点的 `kinpage-plugins/kintalk/comments.js`，并预渲染已批准的评论。文章页从本站加载脚本，无需访问公共 CDN。组件读取 `data-comment-config`，沿用原主题、已选中继、归档和隐藏列表。已使用发布器的站点无需额外添加脚本。原有静态页面需用内置新版组件的 KinPage 重新发布，才会出现访客选项。

## 构建与验证

使用 Bun 1.3.5、Node.js 22.4+ 和本机 Chrome。浏览器测试可用环境变量 `CHROME_PATH` 指定浏览器可执行文件。测试使用临时密钥和本地模拟的中继。

```powershell
bun install --frozen-lockfile
bun test
bun run test:browser
bun audit
```

`bun run build` 生成 `dist/comments.js` 并打印 SHA-256。脚本内附 MIT 许可证及依赖声明。更新时将同一文件分别复制到两个项目，比较校验值，然后各自执行打包和集成测试。普通用户只需选择一种接入方式。

| 项目 | 文件路径 |
| --- | --- |
| KinTalk（`kintalk`） | `deploy/v1/comments.js` |
| KinPage | `windows/internal/nostrcomments/web/comments.js` |

独立组件源自 [KinPage 评论客户端](https://github.com/eachroot/kinpage/tree/002285f4dbc727c185791b2ebd7886179032a663/windows/internal/nostrcomments)。代码遵循 [MIT 许可](LICENSE)。
