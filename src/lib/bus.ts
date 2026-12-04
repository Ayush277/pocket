/** Routes opened or pasted files to whoever can take them, without leaving memory. */
type Taker = (files: File[]) => boolean;

const takers: Taker[] = [];
let pending: File[] = [];

export function onFiles(taker: Taker) {
  takers.unshift(taker);
  if (pending.length && taker(pending)) pending = [];
  return () => {
    const i = takers.indexOf(taker);
    if (i >= 0) takers.splice(i, 1);
  };
}

/** Returns false when nobody accepted; the files are then held for the next page. */
export function deliver(files: File[]) {
  if (takers.some((t) => t(files))) return true;
  pending = files;
  return false;
}

export function hold(files: File[]) {
  pending = files;
}
