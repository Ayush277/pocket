/** Unbiased random integer from 0 to n - 1. */
export function randomIndex(n: number) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a);
  while (a[0] >= limit);
  return a[0] % n;
}
