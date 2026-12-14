import { articleTopic, parseRelay } from "./protocol.js";
import { panel, applyStyle, translator } from "./panel.js";
import { discussion } from "./discussion.js";

const script = document.currentScript;
async function mount() {
  const region = panel(script);
  if (region.dataset.mounted) return;
  region.dataset.mounted = "true";
  const t = translator(script);
  const status = region.querySelector("[data-comment-status]");
  applyStyle(script, region);
  if (!globalThis.crypto?.subtle) {
    status.textContent = t("context");
    return;
  }
  try {
    const embedded = region.querySelector("[data-comment-config]");
    const config = embedded ? JSON.parse(embedded.textContent) : script.dataset;
    const canonical = document.querySelector('link[rel~="canonical" i]')?.href || location.href;
    const topic = await articleTopic(canonical, config.topic);
    const relay = parseRelay(config.relay);
    region.dataset.topic = topic;
    discussion(region, script, t, {
      topic, relay,
      archive: embedded ? config.archive : [],
      hidden: embedded ? config.hidden : [],
    });
  } catch {
    status.textContent = t("config");
  }
}

if (script) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
}
