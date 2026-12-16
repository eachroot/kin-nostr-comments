// Adapted from KinPage's article comments client (MIT).
import { tag, commentTags, validEvent } from "./protocol.js";
import { addIdentity, localize } from "./panel.js";
import { guestSigner } from "./guest.js";

export function discussion(region, script, t, config) {
  const list = region.querySelector("[data-comments]");
  const form = region.querySelector("form");
  const content = form.querySelector("textarea");
  const submit = form.querySelector("[type=submit]");
  const { mode, info, temporary } = addIdentity(form);
  const signGuest = guestSigner();
  const replyLabel = form.querySelector("[data-reply-label]");
  const clearReply = form.querySelector("[data-clear-reply]");
  const status = region.querySelector("[data-comment-status]");
  const connection = region.querySelector("[data-relay-status]");
  const alternate = region.querySelector("[data-comment-alternate]");
  if (alternate?.querySelector("a").href.split("#")[0] === location.origin + location.pathname) alternate.hidden = true;
  const events = new Map();
  const hidden = new Set(config.hidden || []);
  const encoder = new TextEncoder();
  let socket;
  let reconnect;
  let backoff = 2500;
  let stopped = false;
  let parentID = "";
  let pending = null;
  let awaiting = false;
  let acknowledgement;

  const topic = config.topic;
  let connectionKey = "";
  let statusKey = "";
  function showConnection(key) {
    connectionKey = key;
    connection.textContent = t(key);
  }
  function showStatus(key) {
    statusKey = key;
    status.textContent = t(key);
  }

  function render() {
    const children = new Map();
    const ordered = [...events.values()].sort((a, b) => a.created_at - b.created_at || a.id.localeCompare(b.id));
    for (const event of ordered) {
      const parent = tag(event, "e") || "";
      if (parent && events.get(parent)?.pubkey !== tag(event, "p")) continue;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(event);
    }
    function add(target, parent, depth) {
      for (const event of children.get(parent) || []) {
        const row = document.createElement("li");
        row.dataset.eventId = event.id;
        const author = document.createElement("span");
        author.textContent = event.pubkey.slice(0, 12);
        author.title = event.pubkey;
        const date = document.createElement("time");
        const timestamp = new Date(event.created_at * 1000);
        if (Number.isFinite(timestamp.getTime())) {
          date.dateTime = timestamp.toISOString();
          date.textContent = timestamp.toLocaleString();
        }
        const text = document.createElement("p");
        text.textContent = event.content;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = t("reply");
        button.dataset.reply = event.id;
        row.append(author, date, text, button);
        target.append(row);
        if (children.has(event.id)) {
          const replies = depth < 8 ? document.createElement("ol") : target;
          if (replies !== target) row.append(replies);
          add(replies, event.id, depth + 1);
        }
      }
    }
    const fragment = document.createDocumentFragment();
    add(fragment, "", 0);
    list.replaceChildren(fragment);
    region.querySelector("[data-no-comments]").hidden = list.childElementCount !== 0;
  }

  let renderQueued = false;
  async function receive(event) {
    if (hidden.has(event?.id) || events.has(event?.id) || !await validEvent(event, topic)) return;
    if (events.has(event.id) || events.size >= 500) return;
    events.set(event.id, event);
    if (!renderQueued) {
      renderQueued = true;
      requestAnimationFrame(() => {
        renderQueued = false;
        render();
      });
    }
  }

  function resetReply() {
    parentID = "";
    replyLabel.textContent = "";
    clearReply.hidden = true;
    updateForm();
  }

  list.addEventListener("click", (event) => {
    const chosen = event.target.closest("[data-reply]")?.dataset.reply;
    const item = events.get(chosen);
    if (!item || pending || awaiting) return;
    parentID = chosen;
    replyLabel.textContent = t("replying") + item.pubkey.slice(0, 12);
    clearReply.hidden = false;
    updateForm();
    content.focus();
  });
  clearReply.addEventListener("click", () => {
    if (!pending && !awaiting) resetReply();
  });

  function updateForm() {
    submit.disabled = awaiting || socket?.readyState !== WebSocket.OPEN;
    content.readOnly = awaiting || Boolean(pending);
    form.querySelector("[data-discard]").hidden = !pending || awaiting;
    mode.disabled = content.readOnly;
    clearReply.disabled = content.readOnly;
    temporary.hidden = statusKey !== "storage" || mode.value !== "guest" || content.readOnly;
    info.textContent = t(mode.value + "Info");
    const action = mode.value === "nostr" ? "submit" : parentID ? "sendReply" : "send";
    submit.textContent = t(pending && !awaiting ? "retry" : action);
  }

  function switchIdentity() {
    if (pending || awaiting) return;
    showStatus("");
    updateForm();
  }
  mode.addEventListener("change", switchIdentity);
  temporary.addEventListener("click", () => {
    if (pending || awaiting) return;
    mode.querySelector('[value="temporary"]').hidden = false;
    mode.value = "temporary";
    switchIdentity();
    submit.focus();
  });

  function retryable(message) {
    clearTimeout(acknowledgement);
    awaiting = false;
    showStatus(message);
    updateForm();
  }

  form.querySelector("[data-discard]").addEventListener("click", () => {
    pending = null;
    showStatus("");
    updateForm();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (awaiting || socket?.readyState !== WebSocket.OPEN) return;
    awaiting = true;
    updateForm();
    try {
      if (!pending) {
        const text = content.value.trim();
        if (!text || encoder.encode(text).length > 8000) {
          retryable("length");
          return;
        }
        const parent = events.get(parentID);
        const tags = commentTags(topic, config.relay, parent);
        const expectedTags = JSON.stringify(tags);
        const draft = { kind: 1111, created_at: Math.floor(Date.now() / 1000), content: text, tags };
        let signed;
        if (mode.value === "nostr") {
          const signer = window.nostr;
          if (typeof signer?.signEvent !== "function") return retryable("signer");
          signed = await signer.signEvent(draft);
        } else {
          try {
            signed = await signGuest(draft, mode.value === "temporary");
          } catch {
            return retryable(mode.value === "temporary" ? "failed" : "storage");
          }
        }
        if (!await validEvent(signed, topic) || signed.content !== text || JSON.stringify(signed.tags) !== expectedTags) {
          retryable("invalid");
          return;
        }
        const { id, pubkey, sig, created_at, kind, tags: signedTags, content: signedText } = signed;
        pending = { id, pubkey, sig, created_at, kind, tags: signedTags, content: signedText };
      }
      if (socket?.readyState !== WebSocket.OPEN) {
        retryable("disconnected");
        return;
      }
      socket.send(JSON.stringify(["EVENT", pending]));
      showStatus("pending");
      acknowledgement = setTimeout(() => retryable("timeout"), 10000);
    } catch {
      retryable(pending ? "failed" : "cancelled");
    }
  });

  function connect() {
    if (stopped) return;
    showConnection("connecting");
    const current = new WebSocket(config.relay);
    socket = current;
    current.addEventListener("open", () => {
      if (stopped || current !== socket) return;
      backoff = 2500;
      showConnection("online");
      current.send(JSON.stringify(["REQ", "comments", { kinds: [1111], "#I": [topic], limit: 200 }]));
      updateForm();
    });
    current.addEventListener("message", (message) => {
      if (current !== socket || typeof message.data !== "string" || message.data.length > 60000) return;
      let frame;
      try { frame = JSON.parse(message.data); } catch { return; }
      if (!Array.isArray(frame)) return;
      if (frame[0] === "EOSE" && frame[1] === "comments") {
        if (!events.size && !list.childElementCount) region.querySelector("[data-no-comments]").hidden = false;
      } else if (frame[0] === "EVENT" && frame[1] === "comments") {
        receive(frame[2]).catch(() => {});
      } else if (frame[0] === "OK" && pending && frame[1] === pending.id) {
        if (frame[2] === true) {
          receive(pending).catch(() => {});
          pending = null;
          content.value = "";
          resetReply();
          retryable("delivered");
        } else {
          retryable("rejected");
        }
      } else if (frame[0] === "CLOSED" && frame[1] === "comments") {
        showConnection("denied");
      }
    });
    current.addEventListener("close", () => {
      if (stopped || current !== socket) return;
      showConnection("offline");
      if (pending) retryable("disconnected");
      else updateForm();
      reconnect = setTimeout(connect, backoff);
      backoff = Math.min(30000, backoff * 2);
    });
  }

  localize(region, script, t, () => {
    showStatus(statusKey);
    showConnection(connectionKey);
    const parent = events.get(parentID);
    if (parent) replyLabel.textContent = t("replying") + parent.pubkey.slice(0, 12);
    updateForm();
  });
  form.hidden = false;
  Promise.all((config.archive || []).map((event) => receive(event).catch(() => {}))).catch(() => {});
  connect();
  window.addEventListener("pagehide", () => {
    stopped = true;
    clearTimeout(reconnect);
    clearTimeout(acknowledgement);
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(["CLOSE", "comments"]));
    socket?.close();
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    stopped = false;
    if (pending) retryable("disconnected");
    connect();
  });
}
