import { clear, createStore, get, set, update } from "idb-keyval";

/*
 * Whatever Pocket keeps in the browser that came from you is encrypted with AES-GCM first.
 * The key is made on this device and marked as not exportable, and it never leaves the browser.
 * Without a secure context there is no WebCrypto: sealing throws and nothing gets stored.
 */

export type Sealed = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };

let keyDb: ReturnType<typeof createStore> | undefined;
let itemDb: ReturnType<typeof createStore> | undefined;
const keys = () => (keyDb ??= createStore("pocket-key", "key"));
const items = () => (itemDb ??= createStore("pocket-vault", "items"));

let cached: Promise<CryptoKey> | undefined;

async function makeKey() {
  const saved = await get<CryptoKey>("main", keys());
  if (saved) return saved;
  const fresh = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  // One transaction, so two tabs opening together still agree on a single key.
  await update<CryptoKey>("main", (old) => old ?? fresh, keys());
  return (await get<CryptoKey>("main", keys()))!;
}

const key = () =>
  (cached ??= makeKey().catch((e) => {
    cached = undefined;
    throw e;
  }));

export async function seal(bytes: BufferSource): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), bytes) };
}

export const unseal = async (s: Sealed) => crypto.subtle.decrypt({ name: "AES-GCM", iv: s.iv }, await key(), s.data);
export const sealJson = (value: unknown) => seal(new TextEncoder().encode(JSON.stringify(value)));
export const unsealJson = async <T>(s: Sealed) => JSON.parse(new TextDecoder().decode(await unseal(s))) as T;

/** Saved work that is not a file, such as the whiteboard. */
export const secrets = { whiteboard: "pocket:whiteboard", workflow: "pocket:workflow" };

const queue = new Map<string, Promise<unknown>>();

/** Writes run one after another, so an older version never lands on top of a newer one. */
export function saveSecret(name: string, value: unknown) {
  const next = (queue.get(name) ?? Promise.resolve()).catch(() => {}).then(async () => set(name, await sealJson(value), items()));
  queue.set(name, next);
  return next;
}

export async function loadSecret<T>(name: string): Promise<T | undefined> {
  try {
    // Earlier versions kept these as plain text in localStorage. Move them over on first sight.
    const plain = localStorage.getItem(name);
    if (plain !== null) {
      const value = JSON.parse(plain) as T;
      await saveSecret(name, value);
      localStorage.removeItem(name);
      return value;
    }
    await queue.get(name);
    const saved = await get<Sealed>(name, items());
    return saved ? await unsealJson<T>(saved) : undefined;
  } catch {
    return undefined;
  }
}

export async function eraseVault() {
  await Promise.allSettled([...queue.values()]);
  await clear(items());
  await clear(keys());
  cached = undefined;
}
