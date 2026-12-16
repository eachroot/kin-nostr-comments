import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { schnorr } from "@noble/curves/secp256k1.js";
import { articleTopic, checkTopic, parseRelay, commentTags, validEvent } from "../src/protocol.js";

const canonical = "https://example.org/posts/hello/";
const topic = "https://example.org/.well-known/nostr-comments/ed724bcb-1fb0-84e6-bde5-b6eaa8eada50/";
const relay = "wss://kintalk.eachroot.com/";
function sign(tags, content = "Test comment") {
  const { secretKey, publicKey } = schnorr.keygen();
  const pubkey = Buffer.from(publicKey).toString("hex");
  const created_at = Math.floor(Date.now() / 1000);
  const hash = createHash("sha256").update(JSON.stringify([0, pubkey, created_at, 1111, tags, content])).digest();
  return { kind: 1111, pubkey, created_at, content, tags,
    id: hash.toString("hex"), sig: Buffer.from(schnorr.sign(hash, secretKey)).toString("hex") };
}

test("v1 article identifiers are deterministic across tracking parameters and fragments", async () => {
  expect(await articleTopic(canonical)).toBe(topic);
  expect(await articleTopic(canonical + "?ref=demo#one")).toBe(topic);
  expect(await articleTopic("https://EXAMPLE.org/posts/hello/")).toBe(topic);
  expect(await articleTopic(canonical + "more")).not.toBe(topic);
  expect(await articleTopic("https://other.example/posts/hello/")).not.toBe(topic);
});

test("keep existing article roots and explicit topics across domains", async () => {
  const old = "https://example.org/ipns/key/6b1a80a5-298e-4d4e-9588-016afb98fe3c/";
  expect(await articleTopic(old + "?utm=x")).toBe(old);
  expect(await articleTopic(canonical, old)).toBe(old);
  for (const bad of ["", "http://example.org/", canonical, topic + "#fragment", topic + "?x=1",
    topic.replace("example", "x".repeat(210)), topic.replace("example", "user@example")]) {
    expect(() => checkTopic(bad)).toThrow();
  }
});

test("custom relays are explicit and WSS only", () => {
  expect(parseRelay()).toBe(relay);
  expect(parseRelay("wss://chat.example/path")).toBe("wss://chat.example/path");
  for (const value of ["ws://chat.example/", "https://example.org/", "wss://user@chat.example/", "wss://chat.example/#x"])
    expect(() => parseRelay(value)).toThrow();
});

test("verify two real signatures and the connection between reply, author and article", async () => {
  const root = sign(commentTags(topic, relay));
  const reply = sign(commentTags(topic, relay, root), "Reply");
  expect(await validEvent(root, topic)).toBe(true);
  expect(await validEvent(reply, topic)).toBe(true);
  expect(reply.tags[2]).toEqual(["e", root.id, relay, root.pubkey]);
  expect(await validEvent(root, canonical)).toBe(false);
  for (const altered of [{ content: "Altered" }, { kind: 1 }, { id: [root.id] }, { sig: "0".repeat(128) }])
    expect(await validEvent({ ...root, ...altered }, topic)).toBe(false);
});

test("reject ambiguous tags, cross-thread replies and oversized text even if signed", async () => {
  const tags = commentTags(topic, relay);
  const replyTags = commentTags(topic, relay, sign(tags));
  replyTags[4][1] = "0".repeat(64);
  for (const bad of [sign([...tags, tags[0]]), sign(tags.slice(0, 3)), sign(tags, "中".repeat(2667)),
    sign(tags, " "), sign(replyTags), sign([...tags.slice(0, 3), ["k", "1111"]])])
    expect(await validEvent(bad, topic)).toBe(false);
});
