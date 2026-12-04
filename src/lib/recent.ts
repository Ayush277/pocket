import { clear, createStore, del, entries, get, set } from "idb-keyval";
import { kindOf } from "./files";
import { getState } from "./store";
import { loadSecret, seal, sealJson, secrets, unseal, unsealJson, type Sealed } from "./vault";

export const copyLimit = 25 * 1024 * 1024;
const maxEntries = 24;
export const recentEvent = "pocket:recent";

type Info = { name: string; size: number; type: string; at: number; tool: string; thumb?: string };
export type Recent = Info & { id: string; hasCopy: boolean };

/** What is written to disk: a random id and ciphertext. Names, thumbnails and contents are unreadable there. */
type Stored = { info: Sealed; copy?: Sealed };
/** The plain records written by earlier versions. */
type Plain = Info & { id: string; copy?: Blob };

let db: ReturnType<typeof createStore> | undefined;
const store = () => (db ??= createStore("pocket", "recent"));
const changed = () => dispatchEvent(new Event(recentEvent));

/** One job at a time, across tabs too, so an old record is never converted twice. */
const alone = <T>(job: () => Promise<T>): Promise<T> => (navigator.locks ? (navigator.locks.request("pocket:recent", job) as Promise<T>) : job());

async function thumbnail(file: File) {
  if (kindOf(file) !== "image") return undefined;
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 96 });
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    return c.toDataURL("image/webp", 0.7);
  } catch {
    return undefined;
  }
}

async function write(id: string, info: Info, copy?: Blob) {
  const record: Stored = { info: await sealJson(info), copy: copy ? await seal(await copy.arrayBuffer()) : undefined };
  await set(id, record, store());
}

async function read(id: string, record: Stored | Plain): Promise<Recent | undefined> {
  try {
    if (!("info" in record)) {
      const { id: _, copy, ...info } = record;
      const next = crypto.randomUUID();
      await write(next, info, copy);
      await del(id, store());
      return { ...info, id: next, hasCopy: Boolean(copy) };
    }
    return { ...(await unsealJson<Info>(record.info)), id, hasCopy: Boolean(record.copy) };
  } catch {
    return undefined;
  }
}

async function all() {
  try {
    const list: Recent[] = [];
    for (const [id, record] of await entries<string, Stored | Plain>(store())) {
      const item = await read(id, record);
      if (item) list.push(item);
    }
    return list.sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export const listRecent = () => alone(all);

/** Decrypts a kept copy, only when it is asked for. */
export async function openCopy(item: Recent) {
  try {
    const record = await get<Stored>(item.id, store());
    return record?.copy ? new File([await unseal(record.copy)], item.name, { type: item.type }) : undefined;
  } catch {
    return undefined;
  }
}

export async function remember(files: File[], tool: string) {
  const { rememberFiles, keepCopies } = getState();
  if (!rememberFiles) return;
  try {
    await alone(async () => {
      const known = await all();
      for (const f of files.slice(0, maxEntries)) {
        const id = known.find((r) => r.name === f.name && r.size === f.size)?.id ?? crypto.randomUUID();
        const info: Info = { name: f.name, size: f.size, type: f.type, at: Date.now(), tool, thumb: await thumbnail(f) };
        await write(id, info, keepCopies && f.size <= copyLimit ? f : undefined);
      }
      for (const old of (await all()).slice(maxEntries)) await del(old.id, store());
    });
    changed();
  } catch {
    // Recent files are a convenience; a full or blocked database must not stop a tool.
  }
}

export async function dropCopies() {
  await alone(async () => {
    await all();
    for (const [id, record] of await entries<string, Stored>(store())) if (record.copy) await set(id, { info: record.info }, store());
  });
  changed();
}

export async function clearRecent() {
  await alone(() => clear(store()));
  changed();
}

/** Encrypts anything an earlier version left behind in plain form. */
export async function sealOldData() {
  await Promise.all([listRecent(), ...Object.values(secrets).map((name) => loadSecret(name))]);
}
