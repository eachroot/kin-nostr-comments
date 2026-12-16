# KinTalk-kit

The standalone web component for [KinTalk](https://github.com/eachroot/kintalk). Add signed Nostr comments and replies to a static article with one script.

[Live demo](https://kintalk.eachroot.org/#demo) · [Setup guide](https://kintalk.eachroot.org/#guide) · [Single-file build](https://cdn.eachroot.com/kintalk/v1/comments.js)

[KinTalk](https://kintalk.eachroot.org/zh/) 与网页组件 KinTalk-kit 共用产品入口。组件从 `cdn.eachroot.com` 加载，Nostr 中继使用 `wss://kintalk.eachroot.com/`，读者无需登录管理服务。

## 一行接入

把这行放在 HTTPS 文章模板正文之后，每页一次。可在 [示例文章](example/index.html) 查看完整结构。

```html
<script src="https://cdn.eachroot.com/kintalk/v1/comments.js" defer></script>
```

组件包含界面、样式和签名验证。读者直接从中继读取公开讨论。留言与回复需在支持 [NIP-07](https://github.com/nostr-protocol/nips/blob/master/07.md) 的浏览器签名器中确认。不要把私钥写入网页。网页无需托管 API 或保存读者凭据。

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
- 选填 `data-topic` 可沿用已有的 HTTPS 讨论标识。例如 `https://example.org/posts/6b1a80a5-298e-4d4e-9588-016afb98fe3c/`。每篇文章使用不同标识。迁移时可从旧页面的 `document.querySelector('[data-kinpage-comments]').dataset.topic` 取得原值。

## 文章标识

优先级从高到低为发布器的文章配置、显式 `data-topic`、页面 canonical 地址、当前页面地址。显式标识以小写 UUID 和斜杠结尾，最长 255 字节。

v1 对普通 URL 使用浏览器 URL 序列化，协议统一为 HTTPS，移除查询参数和片段。已有小写 UUID 目录直接沿用。其余路径根据规范 URL 的 SHA-256 前 16 字节设置 UUIDv8 版本与变体位，拼接为 `https://原主机/.well-known/nostr-comments/<uuid>/`。它仅作为 Nostr 讨论标识，站点不需要发布这个文件。路径大小写和结尾斜杠有意义。如果使用查询参数或片段区分文章，请提供逐篇独立的 canonical 或显式标识。切换域名时保留原 canonical 或旧讨论标识。

## KinPage

KinPage 的发布器使用相同的本地 JS，并预渲染已批准的评论。组件读取 `data-comment-config`，沿用原主题、已选中继、归档和隐藏列表。已使用发布器的站点无需额外添加脚本。KinPin 的旧版评论属于另一套数据，组件不导入旧留言。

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
| [KinTalk](https://github.com/eachroot/kintalk) | `deploy/v1/comments.js` |
| [KinPage](https://github.com/eachroot/kinpage) | `windows/internal/nostrcomments/web/comments.js` |

独立组件源自 [KinPage 评论客户端](https://github.com/eachroot/kinpage/tree/002285f4dbc727c185791b2ebd7886179032a663/windows/internal/nostrcomments)。代码遵循 [MIT 许可](LICENSE)。
