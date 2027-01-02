// Keeps the user's AI API keys encrypted on their device (AES-GCM through the browser's WebCrypto).
// The encryption key is created here and stored as a non-extractable key, so the page (and anything that
// reads the saved data) never sees it as bytes. Ported from Wingman's vault. `keyStore` and `storage` are
// passed in, so tests use in-memory fakes and the extension uses IndexedDB and chrome.storage.local.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function toBase64(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** @param keyStore { get(name), put(name, value) } where the device key is kept */
export function createVault(keyStore, cryptoImpl = globalThis.crypto) {
  let pending; // one device key, even if several calls start at once
  const deviceKey = () =>
    (pending ??= (async () => {
      let key = await keyStore.get("device");
      if (!key) {
        key = await cryptoImpl.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
          "encrypt",
          "decrypt",
        ]);
        await keyStore.put("device", key);
      }
      return key;
    })());

  return {
    /** Encrypts any JSON-serialisable value into a small object that is safe to store. */
    async seal(value) {
      const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
      const data = new Uint8Array(
        await cryptoImpl.subtle.encrypt(
          { name: "AES-GCM", iv },
          await deviceKey(),
          encoder.encode(JSON.stringify(value))
        )
      );
      return { v: 1, iv: toBase64(iv), data: toBase64(data) };
    },
    /** Decrypts what `seal` produced. Throws if it was changed or came from another device. */
    async open(blob) {
      if (!blob || blob.v !== 1 || typeof blob.iv !== "string" || typeof blob.data !== "string") {
        throw new Error("The saved key data isn't in a known format.");
      }
      try {
        const plain = await cryptoImpl.subtle.decrypt(
          { name: "AES-GCM", iv: fromBase64(blob.iv) },
          await deviceKey(),
          fromBase64(blob.data)
        );
        return JSON.parse(decoder.decode(plain));
      } catch {
        throw new Error("Could not decrypt the saved key. Enter it again in Settings.");
      }
    },
  };
}

/** A keyStore backed by IndexedDB (used in the extension; not available in Node tests). */
export function idbKeyStore(dbName = "tab-timeline-vault") {
  const open = () =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("keys");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  return {
    async get(name) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const req = db.transaction("keys").objectStore("keys").get(name);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    async put(name, value) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction("keys", "readwrite");
        tx.objectStore("keys").put(value, name);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
  };
}

const STORAGE_KEY = "aiKeys";

/** Saves { anthropic: "...", openai: "..." } encrypted. Empty values are left out. */
export async function saveKeys(vault, storage, keys) {
  const clean = Object.fromEntries(
    Object.entries(keys)
      .filter(([, v]) => typeof v === "string" && v.trim())
      .map(([k, v]) => [k, v.trim()])
  );
  await storage.set({ [STORAGE_KEY]: await vault.seal(clean) });
}

/** The saved keys, or {} if there are none or they can't be decrypted. */
export async function loadKeys(vault, storage) {
  const saved = (await storage.get(STORAGE_KEY))[STORAGE_KEY];
  if (!saved) return {};
  try {
    return await vault.open(saved);
  } catch {
    return {};
  }
}

/** Only the providers that have a key, never the keys themselves (for showing "Key saved" in the UI). */
export const providersWithKeys = (keys) => Object.keys(keys).filter((p) => keys[p]);
