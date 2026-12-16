import css from "./style.css" with { type: "text" };

export function panel(script) {
  let region = document.querySelector("[data-kintalk-comments]");
  if (region) return region;

  region = document.createElement("section");
  region.className = "kintalk-comments";
  region.setAttribute("data-kintalk-comments", "");
  region.setAttribute("aria-labelledby", "nostr-comments-title");
  // Only this constant skeleton is HTML. All site, relay and reader text uses textContent.
  region.innerHTML = `
    <h2 id="nostr-comments-title"></h2>
    <ol data-comments></ol>
    <p data-no-comments hidden></p>
    <p data-relay-status aria-live="polite"></p>
    <form hidden>
      <p data-reply-label></p>
      <button type="button" data-clear-reply hidden></button>
      <label><textarea name="comment" rows="3" maxlength="4000" required></textarea></label>
      <button type="submit"></button>
      <button type="button" data-discard hidden></button>
    </form>
    <p data-comment-status role="status"></p>`;
  const target = document.getElementById("nostr-comments");
  if (target) target.append(region);
  else {
    region.id = "nostr-comments";
    if (document.body.contains(script)) script.before(region);
    else (document.querySelector("article") || document.querySelector("main") || document.body).append(region);
  }
  return region;
}

export function applyStyle(script, region) {
  const style = document.createElement("style");
  if (script.nonce) style.nonce = script.nonce;
  style.textContent = css;
  document.head.append(style);
  const theme = script.dataset.theme;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    region.dataset.theme = theme === "dark" || (theme !== "light" && media.matches) ? "dark" : "light";
  };
  apply();
  if (!theme || theme === "auto") media.addEventListener("change", apply);
}

const labels = {
  heading: ["Comments", "评论"],
  empty: ["No comments yet.", "还没有留言。"],
  comment: ["Leave a comment", "写下你的评论"],
  cancel: ["Cancel reply", "取消回复"],
  edit: ["Edit comment", "编辑评论"],
  reply: ["Reply", "回复"],
  replying: ["Replying to ", "回复 "],
  submit: ["Sign and send", "签名并发送"],
  retry: ["Retry sending", "重试发送"],
  alternate: ["Open the HTTPS article to comment", "在 HTTPS 文章页留言"],
  notice: ["Comments are public. To post, use a Nostr browser signer (NIP-07).", "评论公开可见。发送时需使用支持 NIP-07 的 Nostr 浏览器签名器。"],
  connecting: ["Connecting to the relay…", "正在连接中继…"],
  online: ["Relay connected", "已连接中继"],
  denied: ["The relay declined this subscription.", "中继拒绝了这次订阅。"],
  offline: ["Relay offline. Reconnecting…", "中继已断开，正在重连…"],
  signer: ["Enable a NIP-07 browser signer to post.", "请先启用 NIP-07 浏览器签名器。"],
  length: ["Enter a comment of up to 8,000 bytes.", "请填写评论，内容最多 8000 字节。"],
  invalid: ["The signature or signed text is invalid.", "签名或签名内容无效。"],
  disconnected: ["Reconnect before retrying the signed comment.", "请在重新连接后重试发送已签名的评论。"],
  pending: ["Waiting for relay acknowledgement…", "正在等待中继确认…"],
  timeout: ["No acknowledgement. Retry the same signed comment.", "尚未收到确认，可以重试发送同一条评论。"],
  failed: ["Could not send. Retry when connected.", "发送失败，请在连接后重试。"],
  cancelled: ["Signing was cancelled or failed.", "签名已取消或失败。"],
  delivered: ["Comment delivered to the relay.", "中继已收到评论。"],
  rejected: ["The relay declined this comment.", "中继拒绝了这条评论。"],
  context: ["Open the article over HTTPS to use comments.", "请使用 HTTPS 打开文章以启用评论。"],
  config: ["Check the article identifier and WSS relay address.", "请检查文章标识和 WSS 中继地址。"],
};

export function translator(script) {
  return key => {
    if (!key) return "";
    const lang = script.dataset.lang || document.documentElement.lang || navigator.language;
    return labels[key][/^zh/i.test(lang) ? 1 : 0];
  };
}

export function localize(region, script, t, update) {
  const find = selector => region.querySelector(selector);
  const label = find("label");
  const caption = document.createTextNode("");
  for (const node of [...label.childNodes]) if (node.nodeType === Node.TEXT_NODE) node.remove();
  label.prepend(caption);
  const notice = document.createElement("small");
  label.after(notice);
  function apply() {
    find("h2").textContent = t("heading");
    find("[data-no-comments]").textContent = t("empty");
    find("[data-clear-reply]").textContent = t("cancel");
    find("[data-discard]").textContent = t("edit");
    const link = find("[data-comment-alternate] a");
    if (link) link.textContent = t("alternate");
    caption.data = t("comment");
    notice.textContent = t("notice");
    for (const button of region.querySelectorAll("[data-reply]")) button.textContent = t("reply");
    update();
  }
  apply();
  if (!script.dataset.lang) new MutationObserver(apply).observe(document.documentElement, {
    attributes: true, attributeFilter: ["lang"],
  });
}
