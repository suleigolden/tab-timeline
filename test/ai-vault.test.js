import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createVault,
  fromBase64,
  loadKeys,
  providersWithKeys,
  saveKeys,
  toBase64,
} from "../lib/ai-vault.js";

// In-memory stand-ins for IndexedDB (the device key) and chrome.storage.local (the encrypted blob).
const memoryKeyStore = () => {
  const map = new Map();
  return {
    map,
    puts: 0,
    async get(k) {
      return map.get(k);
    },
    async put(k, v) {
      this.puts++;
      map.set(k, v);
    },
  };
};
const memoryStorage = () => {
  const data = {};
  return {
    data,
    async get(k) {
      return k in data ? { [k]: data[k] } : {};
    },
    async set(obj) {
      Object.assign(data, obj);
    },
  };
};

test("base64 helpers round-trip bytes", () => {
  const bytes = Uint8Array.from([0, 1, 2, 250, 255]);
  assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
});

test("seal then open returns the original value, and the blob hides the plaintext", async () => {
  const vault = createVault(memoryKeyStore());
  const secret = { anthropic: "sk-ant-SUPERSECRET", openai: "sk-proj-OTHER" };
  const blob = await vault.seal(secret);
  assert.equal(blob.v, 1);
  assert.ok(!JSON.stringify(blob).includes("SUPERSECRET"));
  assert.deepEqual(await vault.open(blob), secret);
});

test("every seal uses a fresh random IV", async () => {
  const vault = createVault(memoryKeyStore());
  const a = await vault.seal({ k: 1 });
  const b = await vault.seal({ k: 1 });
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.data, b.data);
});

test("the device key is created once and reused, even with parallel calls", async () => {
  const store = memoryKeyStore();
  const vault = createVault(store);
  const blobs = await Promise.all([vault.seal("a"), vault.seal("b"), vault.seal("c")]);
  assert.equal(store.puts, 1);
  assert.deepEqual(await Promise.all(blobs.map((b) => vault.open(b))), ["a", "b", "c"]);
  // a new vault object on the same store (like reopening the extension) can still read it
  assert.equal(await createVault(store).open(blobs[0]), "a");
});

test("the device key is not extractable", async () => {
  const store = memoryKeyStore();
  await createVault(store).seal("x");
  const key = store.map.get("device");
  assert.equal(key.extractable, false);
  await assert.rejects(() => crypto.subtle.exportKey("raw", key));
});

test("tampered data, a wrong device and malformed blobs are all refused", async () => {
  const vault = createVault(memoryKeyStore());
  const blob = await vault.seal({ k: "v" });

  const bytes = fromBase64(blob.data);
  bytes[0] ^= 1;
  await assert.rejects(() => vault.open({ ...blob, data: toBase64(bytes) }), /decrypt/i);

  const otherDevice = createVault(memoryKeyStore());
  await assert.rejects(() => otherDevice.open(blob), /decrypt/i);

  for (const bad of [
    null,
    undefined,
    {},
    { v: 2, iv: "a", data: "b" },
    { v: 1, iv: 5, data: "b" },
  ]) {
    await assert.rejects(() => vault.open(bad), /known format/);
  }
});

test("saveKeys and loadKeys keep keys encrypted in storage", async () => {
  const vault = createVault(memoryKeyStore());
  const storage = memoryStorage();
  await saveKeys(vault, storage, {
    anthropic: "  sk-ant-ONE  ",
    openai: "",
    gemini: undefined,
    bogus: 5,
  });
  assert.ok(!JSON.stringify(storage.data).includes("sk-ant-ONE"));
  const keys = await loadKeys(vault, storage);
  assert.deepEqual(keys, { anthropic: "sk-ant-ONE" });
  assert.deepEqual(providersWithKeys(keys), ["anthropic"]);
});

test("loadKeys gives an empty result when nothing is saved or it can't be decrypted", async () => {
  assert.deepEqual(await loadKeys(createVault(memoryKeyStore()), memoryStorage()), {});
  const storage = memoryStorage();
  await saveKeys(createVault(memoryKeyStore()), storage, { openai: "sk-x" });
  assert.deepEqual(
    await loadKeys(createVault(memoryKeyStore()), storage),
    {},
    "different device key"
  );
  storage.data.aiKeys = { v: 1, iv: "!!", data: "!!" };
  assert.deepEqual(await loadKeys(createVault(memoryKeyStore()), storage), {});
});
