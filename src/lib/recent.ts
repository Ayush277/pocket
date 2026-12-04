import { clear, createStore, del, entries, set } from "idb-keyval";
import { kindOf } from "./files";
import { getState } from "./store";

export const copyLimit = 25 * 1024 * 1024;
const maxEntries = 24;
export const recentEvent = "pocket:recent";

export type Recent = { id: string; name: string; size: number; type: string; at: number; tool: string; thumb?: string; copy?: Blob };

let db: ReturnType<typeof createStore> | undefined;
const store = () => (db ??= createStore("pocket", "recent"));
const changed = () => dispatchEvent(new Event(recentEvent));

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

export async function listRecent() {
  try {
    const all = await entries<string, Recent>(store());
    return all.map(([, v]) => v).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

export async function remember(files: File[], tool: string) {
  const { rememberFiles, keepCopies } = getState();
  if (!rememberFiles) return;
  try {
    for (const f of files.slice(0, maxEntries)) {
      const id = `${f.name}:${f.size}`;
      await set(
        id,
        {
          id,
          name: f.name,
          size: f.size,
          type: f.type,
          at: Date.now(),
          tool,
          thumb: await thumbnail(f),
          copy: keepCopies && f.size <= copyLimit ? f : undefined,
        } satisfies Recent,
        store(),
      );
    }
    for (const old of (await listRecent()).slice(maxEntries)) await del(old.id, store());
    changed();
  } catch {
    // Recent files are a convenience; a full or blocked database must not stop a tool.
  }
}

export async function dropCopies() {
  for (const r of await listRecent()) if (r.copy) await set(r.id, { ...r, copy: undefined }, store());
  changed();
}

export async function clearRecent() {
  await clear(store());
  changed();
}
