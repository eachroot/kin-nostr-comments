import { schnorr } from "@noble/curves/secp256k1.js";
import { signGuest } from "./protocol.js";

// IndexedDB is scoped to the embedding origin, never the script CDN. Like any
// same-origin storage, it cannot protect a guest from a malicious host page.
const storeName = "identities";
const timeout = 6500;

function openDatabase() {
  return new Promise((resolve, reject) => {
    let settled = false;
    const request = indexedDB.open("kintalk-guest", 1);
    const fail = () => {
      clearTimeout(timer);
      settled = true;
      reject(Error("storage"));
    };
    const timer = setTimeout(fail, timeout);
    request.onblocked = request.onerror = fail;
    request.onupgradeneeded = () => {
      if (settled) request.transaction.abort();
      else request.result.createObjectStore(storeName);
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      if (settled) return request.result.close();
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// Generate outside the transaction. A competing tab may have created the
// identity in the meantime, so read again inside the serialized write.
function load(db, slot, candidate) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, candidate ? "readwrite" : "readonly");
    const store = tx.objectStore(storeName);
    const request = store.get(slot);
    let record;
    const timer = setTimeout(() => {
      try { tx.abort(); } catch {}
      reject(Error("storage"));
    }, timeout);
    request.onsuccess = () => {
      record = request.result;
      if (record === undefined && candidate) {
        store.add(candidate, slot);
        record = candidate;
      }
    };
    tx.oncomplete = () => {
      clearTimeout(timer);
      resolve(record);
    };
    tx.onabort = () => {
      clearTimeout(timer);
      reject(Error("storage"));
    };
  });
}

async function seal(scope) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = schnorr.utils.randomSecretKey();
  try {
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: scope }, key, secret);
    return { key, iv, ciphertext };
  } finally {
    secret.fill(0);
  }
}

function siteSlot() {
  if (!isSecureContext || self.origin === "null") throw Error("storage");
  // Different publishers can share a path gateway.
  const path = location.pathname.match(/^\/(ipns|ipfs)\/[^/]+/)?.[0] || "";
  return location.origin + path;
}

export function guestSigner() {
  let temporary;
  let seen;
  return async (draft, useTemporary) => {
    if (useTemporary) {
      temporary ??= schnorr.utils.randomSecretKey();
      return signGuest(draft, temporary);
    }
    const slot = siteSlot();
    const scope = new TextEncoder().encode(slot);
    const db = await openDatabase();
    let saved;
    try {
      saved = await load(db, slot);
      if (saved === undefined && !seen) saved = await load(db, slot, await seal(scope));
    } finally {
      db.close();
    }
    if (!saved || saved.key?.extractable !== false || saved.iv?.byteLength !== 12 ||
        saved.ciphertext?.byteLength !== 48) throw Error("storage");
    const algorithm = { name: "AES-GCM", iv: saved.iv, additionalData: scope };
    const secret = new Uint8Array(await crypto.subtle.decrypt(algorithm, saved.key, saved.ciphertext));
    try {
      const event = await signGuest(draft, secret);
      if (seen && event.pubkey !== seen) throw Error("identity changed");
      seen = event.pubkey;
      return event;
    } finally {
      secret.fill(0);
    }
  };
}
