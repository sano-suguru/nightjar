import { itemAt } from "../core/collections";
import { clamp, ease, mix } from "../core/geometry";

const size = 256;
function layer(acc: Float32Array, cells: number, amplitude: number) {
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random();
  const width = size / cells;
  const weights = Array.from({ length: width }, (_, i) => ease(i / width));
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / width) * cells;
    const next = (row + cells) % grid.length;
    const ty = itemAt(weights, y % width);
    let offset = y * size;
    for (let x = 0; x < cells; x++) {
      const right = (x + 1) % cells;
      const a = itemAt(grid, row + x),
        b = itemAt(grid, row + right);
      const c = itemAt(grid, next + x),
        d = itemAt(grid, next + right);
      for (const tx of weights) {
        const value = mix(a, b, tx) * (1 - ty) + mix(c, d, tx) * ty;
        acc[offset] = itemAt(acc, offset) + amplitude * value;
        offset++;
      }
    }
  }
}

function noisePixels() {
  const pixels = new Uint8Array(size * size * 2);
  const acc = new Float32Array(size * size);
  for (let channel = 0; channel < 2; channel++) {
    acc.fill(0);
    let amp = 1,
      total = 0;
    for (let cells = channel ? 4 : 8; cells <= 128; cells *= 2) {
      layer(acc, cells, amp);
      total += amp;
      amp *= 0.6;
    }
    for (let i = 0; i < acc.length; i++)
      pixels[i * 2 + channel] = clamp((itemAt(acc, i) / total - 0.5) * 1.9 + 0.5) * 255;
  }
  return pixels;
}

export function noiseTexture(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, size, size, 0, gl.RG, gl.UNSIGNED_BYTE, noisePixels());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
