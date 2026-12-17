<a name="kintalk-kit--网页评论组件"></a>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="docs/assets/comments.svg" width="186" alt="">
</p>

<h1 align="center">KinTalk-kit</h1>

<p align="center">
  <strong>Add comments with one line of HTML.</strong><br>
  KinTalk-kit displays comments and replies on your static site.<br>
  The <a href="https://github.com/eachroot/kintalk">KinTalk relay</a> stores them and sends updates to readers.
</p>

<p align="center">
  <a href="https://kintalk.eachroot.org/#demo">Live demo</a> ·
  <a href="https://kintalk.eachroot.org/#guide">Setup guide</a> ·
  <a href="https://cdn.eachroot.com/kintalk/v1/comments.js">Download comments.js</a>
</p>

<a name="一行接入"></a>

## Add comments to an article

**Using KinPage?** [Enable the Nostr Comments plugin and site comments](https://docs.eachroot.org/kintalk/kinpage.html), then republish. KinPage ships the widget with your site. **Skip the script below** so the widget loads only once.

**Editing your own templates?** Place this line once after the article body in your HTTPS template. The script includes the interface, styles and signature verification. [Example article](example/index.html) · [Embed guide](https://docs.eachroot.org/kintalk/embed.html)

```html
<script src="https://cdn.eachroot.com/kintalk/v1/comments.js" defer></script>
```

Open a published article in a new window. You should see **one discussion below the article**. Check a second article to make sure it has its own thread.

**Comments and replies are public.** Reading a thread does not create an identity. In version 1.1.0 and later, readers post as guests by default, with no account or extension required. They can also choose a [NIP-07 signer](https://github.com/nostr-protocol/nips/blob/master/07.md). Never enter a private key on a web page.

<a name="访客身份和隐私"></a>

## Guest identity and privacy

- **First post.** The browser creates a signing key for the current site. Articles on the same origin share the identity. On path gateways, each `/ipns/<name>` or `/ipfs/<cid>` also gets its own identity. Switching browsers or origins, or clearing site data, can mean losing the identity.
- **Local storage.** The widget encrypts the guest key with a non-exportable AES-GCM key and stores the ciphertext, IV and encryption key in IndexedDB. Scripts on the same origin can still use the key. Post as a guest only on sites you trust. Choose your own Nostr signer for an identity that works across sites.
- **If storage fails.** A sandbox or storage error leaves the draft in the form. Choose **Use a temporary guest for this page** and send again. Reloading loses that identity. If you chose Nostr and signing fails or you decline, the widget never switches to a guest automatically.
- **Public records.** Anyone can see the message, article identifier and signing public key. Clearing local data cannot erase copies held by relays or readers. Site owners should explain local storage, the relay they use and how they moderate comments. [Replies and moderation](https://docs.eachroot.org/kintalk/threads.html)

<a name="接入地址"></a>

## Choose a script and a relay

You can host the script on your site and keep using the public relay. To store comments yourself, [run a KinTalk relay](https://github.com/eachroot/kintalk#self-host-the-relay) and point the widget at it. These are independent choices.

| Service | Address |
| --- | --- |
| [EachRoot](https://github.com/eachroot) setup guide and demo | [kintalk.eachroot.org](https://kintalk.eachroot.org/) |
| Hosted script | `https://cdn.eachroot.com/kintalk/v1/comments.js` |
| NIP-11 information | `https://kintalk.eachroot.com/` with `Accept: application/nostr+json` |
| Default relay for reading and writing | `wss://kintalk.eachroot.com/` |

If you only change where the script is hosted, keep the same relay and [article topics](#article-topics) so readers can still find earlier comments.

<a name="可选配置"></a>

### Optional configuration

To serve the script yourself, save [comments.js](https://cdn.eachroot.com/kintalk/v1/comments.js) in `/assets/` and **replace** the first snippet with this one. Live discussions still require a network connection.

```html
<div id="nostr-comments"></div>
<script src="/assets/comments.js" defer
        data-relay="wss://kintalk.eachroot.com/"
        data-theme="auto" data-lang="en"></script>
```

- **Placement.** Without a container, the widget appears at the script location. In the document head, it looks for `article`, then `main`, then `body` and appends to the first match.
- **Relay.** A custom `data-relay` must use WSS and support NIP-22 web comments and replies, including `kind:1111` and uppercase `#I` subscriptions. Relays do not automatically copy history.
- **Appearance.** Set `data-theme` to `auto` (system default), `dark` or `light`. Set `data-lang` to `en` or `zh-CN`, or omit it to follow the page or browser language.
- **Content Security Policy.** Allow the script source in `script-src` and the relay in `connect-src`. The widget reuses the script nonce for its styles when present.

<a name="文章标识"></a>

## Article topics

Before changing domains, open the old article and read the topic from its rendered discussion in the browser console.

```js
document.querySelector('[data-kintalk-comments]').dataset.topic
```

For a manual installation, keep that exact value in `data-topic`. Each article needs its own HTTPS identifier ending in a lowercase UUID and a trailing slash, up to 255 bytes. For example, `https://example.org/posts/6b1a80a5-298e-4d4e-9588-016afb98fe3c/`.

The publisher’s article configuration takes precedence. For a manual installation the widget uses `data-topic`, then the canonical URL, then the current page URL.

- For ordinary URLs, v1 uses browser URL serialization, switches to HTTPS and drops the query and fragment. If those are the only differences between articles, give each a distinct canonical URL or explicit topic.
- A path ending in a lowercase UUID and slash is used directly. Otherwise, the widget sets the version and variant bits on the first 16 bytes of SHA-256 of the normalized URL to make a UUIDv8. It uses `https://<host>/.well-known/nostr-comments/<uuid>/` as an identifier. You do not need to serve a file there.
- Path case and trailing slashes matter. Preserve the old canonical URL or original topic when switching domains. [Migration guide](https://docs.eachroot.org/kintalk/threads.html)

## KinPage

KinPage publishes `kinpage-plugins/kintalk/comments.js` with the site and pre-renders approved comments. The widget reads the topic, relay, archive and hidden list from `data-comment-config`. Updating the public CDN does not change these local files. To enable guest posting on older pages, republish with a KinPage build that includes KinTalk-kit 1.1 or later.

<a name="构建与验证"></a>

## Build and verify

For development, use Bun 1.3.5, Node.js 22.4+ and a local Chrome installation. You can set `CHROME_PATH` to the browser executable. Browser tests use temporary keys and a local mock relay.

```sh
bun install --frozen-lockfile
bun test
bun run test:browser
bun audit
```

`bun run build` writes `dist/comments.js` and prints its SHA-256. The file includes the MIT license and dependency notices. To release an update, copy that same file to both projects, compare checksums, then run each project’s packaging and integration tests.

| Project | Destination |
| --- | --- |
| KinTalk | `deploy/v1/comments.js` |
| KinPage | `windows/internal/nostrcomments/web/comments.js` |

KinTalk-kit grew out of the [KinPage comment client](https://github.com/eachroot/kinpage/tree/002285f4dbc727c185791b2ebd7886179032a663/windows/internal/nostrcomments). It uses the [MIT license](LICENSE).
