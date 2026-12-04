import type { Request, Responses } from "./models";

let worker: Worker | undefined;
let next = 0;

export function ask<T extends Request>(request: T, progress: (message: string) => void): Promise<Responses[T["task"]]> {
  if (!worker) worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const id = ++next;
  const current = worker;
  progress("Starting the on-device engine");
  return new Promise((resolve, reject) => {
    const stop = () => {
      current.removeEventListener("message", message);
      current.removeEventListener("error", failed);
    };
    const message = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      if (e.data.progress) return progress(e.data.progress);
      stop();
      if (e.data.error) reject(new Error(/fetch|network/i.test(e.data.error) ? "The model could not be downloaded. The first use needs an internet connection." : `The model could not run: ${e.data.error}`));
      else resolve(e.data.result);
    };
    const failed = () => {
      stop();
      worker = undefined;
      reject(new Error("The on-device engine stopped. The picture or recording may be too large for this device."));
    };
    current.addEventListener("message", message);
    current.addEventListener("error", failed);
    current.postMessage({ id, request });
  });
}
