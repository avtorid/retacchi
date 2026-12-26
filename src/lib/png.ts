/**
 * A small PNG encoder. The browser's own favors speed over size and can leave a simple logo
 * several times heavier than it needs to be. This one picks the best filter for every row and
 * hands the result to the browser's native compressor.
 */

export const canEncodePng = typeof CompressionStream !== "undefined";

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Bytes stand for values from -128 to 127, so 250 is a small step down, not a big number. */
const cost = (v: number): number => (v < 128 ? v : 256 - v);

export async function encodePng({ width: w, height: h, data }: ImageData, breathe: () => Promise<void>): Promise<Blob> {
  let opaque = true;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 255) {
      opaque = false;
      break;
    }
  }

  const bpp = opaque ? 3 : 4;
  const stride = w * bpp;
  const raw = new Uint8Array((stride + 1) * h);
  const tries = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride));
  const [none, sub, up, avg, paeth] = tries;
  let above = new Uint8Array(stride);
  let row = new Uint8Array(stride);

  for (let y = 0; y < h; y++) {
    if (y % 16 === 0) await breathe();
    for (let x = 0, i = y * w * 4, o = 0; x < w; x++, i += 4) {
      row[o++] = data[i];
      row[o++] = data[i + 1];
      row[o++] = data[i + 2];
      if (!opaque) row[o++] = data[i + 3];
    }

    let cNone = 0;
    let cSub = 0;
    let cUp = 0;
    let cAvg = 0;
    let cPaeth = 0;
    for (let i = 0; i < stride; i++) {
      const v = row[i];
      const left = i >= bpp ? row[i - bpp] : 0;
      const top = above[i];
      const corner = i >= bpp ? above[i - bpp] : 0;
      const guess = left + top - corner;
      const dl = Math.abs(guess - left);
      const dt = Math.abs(guess - top);
      const dc = Math.abs(guess - corner);
      const nearest = dl <= dt && dl <= dc ? left : dt <= dc ? top : corner;
      cNone += cost((none[i] = v));
      cSub += cost((sub[i] = v - left));
      cUp += cost((up[i] = v - top));
      cAvg += cost((avg[i] = v - ((left + top) >> 1)));
      cPaeth += cost((paeth[i] = v - nearest));
    }
    const costs = [cNone, cSub, cUp, cAvg, cPaeth];
    const best = costs.indexOf(Math.min(...costs));
    const at = y * (stride + 1);
    raw[at] = best;
    raw.set(tries[best], at + 1);
    [above, row] = [row, above];
  }

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  header[8] = 8;
  header[9] = opaque ? 2 : 6;

  return new Blob(
    [
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", await deflate(raw)),
      chunk("IEND", new Uint8Array(0)),
    ],
    { type: "image/png" },
  );
}
