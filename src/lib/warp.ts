/** Straightens a four-cornered area of a picture (a photographed page) into a rectangle. */
export type Point = { x: number; y: number };

/** Solves for the projective map that sends each `from` point to the matching `to` point. */
export function homography(from: Point[], to: Point[]) {
  const m: number[][] = [];
  from.forEach(({ x, y }, i) => {
    const { x: u, y: v } = to[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    let pivot = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    [m[c], m[pivot]] = [m[pivot], m[c]];
    if (Math.abs(m[c][c]) < 1e-9) throw new Error("Those corners do not form a usable shape.");
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
    }
  }
  const h = m.map((row, i) => row[8] / row[i]);
  return (x: number, y: number): Point => {
    const w = h[6] * x + h[7] * y + 1;
    return { x: (h[0] * x + h[1] * y + h[2]) / w, y: (h[3] * x + h[4] * y + h[5]) / w };
  };
}

/** Corners are in source pixels, ordered top left, top right, bottom right, bottom left. */
export function straighten(source: ImageData, corners: Point[]) {
  const [a, b, c, d] = corners;
  const length = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  let width = Math.round(Math.max(length(a, b), length(d, c)));
  let height = Math.round(Math.max(length(a, d), length(b, c)));
  const shrink = Math.min(1, 2200 / Math.max(width, height));
  width = Math.max(1, Math.round(width * shrink));
  height = Math.max(1, Math.round(height * shrink));
  const map = homography([{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }], corners);
  const out = new ImageData(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = map(x + 0.5, y + 0.5);
      const sx = Math.min(source.width - 1.001, Math.max(0, p.x - 0.5));
      const sy = Math.min(source.height - 1.001, Math.max(0, p.y - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;
      const i = (y0 * source.width + x0) * 4;
      const o = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = source.data[i + k] * (1 - fx) + source.data[i + 4 + k] * fx;
        const bottom = source.data[i + source.width * 4 + k] * (1 - fx) + source.data[i + source.width * 4 + 4 + k] * fx;
        out.data[o + k] = top * (1 - fy) + bottom * fy;
      }
      out.data[o + 3] = 255;
    }
  return out;
}
