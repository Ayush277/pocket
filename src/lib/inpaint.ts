/**
 * Fills a masked area from its surroundings: it is peeled inwards from the edge, each pixel
 * becoming a weighted mix of known neighbours, then smoothed. This is not generative AI, so it
 * suits small marks on fairly even backgrounds.
 */
export function inpaint(image: ImageData, mask: Uint8Array) {
  const { width: w, height: h, data } = image;
  const unknown = Uint8Array.from(mask);
  const hole: number[] = [];
  mask.forEach((m, i) => m && hole.push(i));
  let remaining = hole;
  const radius = 4;
  while (remaining.length) {
    const edge: [number, number, number, number][] = [];
    const next: number[] = [];
    for (const i of remaining) {
      const x = i % w;
      const y = (i / w) | 0;
      const touches = (x > 0 && !unknown[i - 1]) || (x < w - 1 && !unknown[i + 1]) || (y > 0 && !unknown[i - w]) || (y < h - 1 && !unknown[i + w]);
      if (!touches) {
        next.push(i);
        continue;
      }
      let r = 0, g = 0, b = 0, total = 0;
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          const px = x + dx;
          const py = y + dy;
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const j = py * w + px;
          if (unknown[j]) continue;
          const weight = 1 / (dx * dx + dy * dy) ** 1.5;
          r += data[j * 4] * weight;
          g += data[j * 4 + 1] * weight;
          b += data[j * 4 + 2] * weight;
          total += weight;
        }
      edge.push([i, r / total, g / total, b / total]);
    }
    if (!edge.length) break;
    for (const [i, r, g, b] of edge) {
      data.set([r, g, b, 255], i * 4);
      unknown[i] = 0;
    }
    remaining = next;
  }
  for (let pass = 0; pass < 12; pass++)
    for (const i of hole) {
      const x = i % w;
      const y = (i / w) | 0;
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      for (let k = 0; k < 3; k++) data[i * 4 + k] = (data[(i - 1) * 4 + k] + data[(i + 1) * 4 + k] + data[(i - w) * 4 + k] + data[(i + w) * 4 + k]) / 4;
    }
  return image;
}
