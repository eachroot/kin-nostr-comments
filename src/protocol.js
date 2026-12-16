import { schnorr } from "@noble/curves/secp256k1.js";

export const DEFAULT_RELAY = "wss://kintalk.eachroot.com/";
const uuidEnd = /\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/$/;
const hexID = /^[a-f0-9]{64}$/;
const utf8 = new TextEncoder();
const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const fromHex = s => Uint8Array.from(s.match(/../g), part => parseInt(part, 16));
const digest = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", utf8.encode(s)));

export function parseRelay(value = DEFAULT_RELAY) {
  const u = new URL(value);
  if (u.protocol !== "wss:" || u.username || u.password || u.href.includes("#")) throw Error("relay");
  return u.href;
}

export function checkTopic(value) {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || /[?#\\]/.test(value) ||
      !uuidEnd.test(u.pathname) || utf8.encode(value).length > 255) throw Error("topic");
  return value;
}

// v1 identity contract. Never recompute an explicit identifier supplied by a publisher.
export async function articleTopic(address, explicit) {
  if (explicit !== undefined) return checkTopic(explicit);
  const u = new URL(address);
  if (u.username || u.password || !["https:", "http:"].includes(u.protocol)) throw Error("topic");
  u.protocol = "https:";
  u.search = u.hash = "";
  if (uuidEnd.test(u.pathname)) return checkTopic(u.href);
  // UUIDv8: first 128 bits of SHA-256 with the version and variant bits set.
  const bytes = (await digest(u.href)).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = toHex(bytes).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
  return checkTopic(u.origin + "/.well-known/nostr-comments/" + id + "/");
}

export function commentTags(topic, relay, parent) {
  const root = [["I", topic], ["K", "web"]];
  return parent
    ? [...root, ["e", parent.id, relay, parent.pubkey], ["k", "1111"], ["p", parent.pubkey]]
    : [...root, ["i", topic], ["k", "web"]];
}

export const tag = (event, name) => event.tags.find(t => t[0] === name)?.[1];

function eventHash({ pubkey, created_at, tags, content }) {
  return digest(JSON.stringify([0, pubkey, created_at, 1111, tags, content]));
}

export async function signGuest({ created_at, tags, content }, secret) {
  const event = { kind: 1111, pubkey: toHex(schnorr.getPublicKey(secret)), created_at, tags, content };
  const message = await eventHash(event);
  return { ...event, id: toHex(message), sig: toHex(schnorr.sign(message, secret)) };
}

export async function validEvent(event, topic) {
  if (!event || event.kind !== 1111 || typeof event.id !== "string" || typeof event.pubkey !== "string" ||
      typeof event.sig !== "string" || !hexID.test(event.id) || !hexID.test(event.pubkey) ||
      !/^[0-9a-f]{128}$/.test(event.sig) || !Number.isSafeInteger(event.created_at) || event.created_at <= 0 ||
      typeof event.content !== "string" || !event.content.trim() || utf8.encode(event.content).length > 8000 ||
      !Array.isArray(event.tags) || ![4, 5].includes(event.tags.length)) return false;
  const tags = new Map();
  for (const t of event.tags) {
    if (!Array.isArray(t) || t.length < 2 || t.length > 6 || !t[1] || tags.has(t[0]) ||
        !t.every(v => typeof v === "string" && utf8.encode(v).length <= 1024)) return false;
    tags.set(t[0], t);
  }
  if (tag(event, "I") !== topic || tag(event, "K") !== "web") return false;
  if (tag(event, "k") === "1111") {
    if (tags.size !== 5 || !hexID.test(tag(event, "e")) || !hexID.test(tag(event, "p")) ||
        (tags.get("e")[3] && tags.get("e")[3] !== tag(event, "p"))) return false;
  } else if (tags.size !== 4 || tag(event, "k") !== "web" || tag(event, "i") !== topic) return false;
  const message = await eventHash(event);
  return toHex(message) === event.id && schnorr.verify(fromHex(event.sig), message, fromHex(event.pubkey));
}
