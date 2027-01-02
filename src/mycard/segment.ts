/**
 * Finds the people in a photo, on the phone: the picture is never sent anywhere.
 * Runs the small MediaPipe model (see selfie-NOTICE.txt) in plain JavaScript, so that it works
 * the same on every browser, without downloading a machine learning library.
 */
export const SIZE = 256;

type Shape = [height: number, width: number, channels: number];
type Op = [kind: string, out: number, ...rest: (number | Shape)[]];
interface Model { input: number; output: number; ops: Op[]; consts: Map<number, { data: Float32Array; shape: number[] }> }

function halfToFloat(h: number): number {
  const sign = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 31;
  const f = h & 1023;
  if (e === 0) return sign * f * 2 ** -24;
  return sign * 2 ** (e - 15) * (1 + f / 1024);
}

export function parseModel(buffer: ArrayBuffer): Model {
  const length = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as { in: number; out: number; const: Record<string, number[]>; ops: Op[] };
  const half = new Uint16Array(buffer, 4 + length);
  const consts: Model['consts'] = new Map();
  for (const [id, [offset, count, ...shape]] of Object.entries(head.const)) {
    consts.set(Number(id), { data: Float32Array.from(half.subarray(offset, offset + count), halfToFloat), shape });
  }
  return { input: head.in, output: head.out, ops: head.ops, consts };
}

const clampAct = (data: Float32Array, act: number) => {
  if (!act) return;
  const max = act === 6 ? 6 : Infinity;
  for (let i = 0; i < data.length; i += 1) data[i] = data[i] < 0 ? 0 : data[i] > max ? max : data[i];
};

/** `rgb`: 256x256x3, from 0 to 1. Returns how sure it is that each pixel belongs to a person. */
export function runModel(model: Model, rgb: Float32Array): Float32Array {
  const values = new Map<number, { data: Float32Array; shape: Shape }>([[model.input, { data: rgb, shape: [SIZE, SIZE, 3] }]]);
  for (const op of model.ops) {
    const [kind, outId, inId] = op as [string, number, number];
    const shape = op[op.length - 1] as Shape;
    const [H, W, C] = shape;
    const out = new Float32Array(H * W * C);
    const source = values.get(inId)!;
    const a = source?.data;
    if (kind === 'c' || kind === 'd') {
      const [, , , filterId, biasId, stride, valid, act] = op as [string, number, number, number, number, number, number, number];
      const filter = model.consts.get(filterId)!;
      const bias = model.consts.get(biasId)!.data;
      const [h, w, c] = source.shape;
      const [, kh, kw] = filter.shape;
      const k = filter.data;
      const padY = valid ? 0 : Math.max((H - 1) * stride + kh - h, 0) >> 1;
      const padX = valid ? 0 : Math.max((W - 1) * stride + kw - w, 0) >> 1;
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const o = (y * W + x) * C;
          for (let i = 0; i < C; i += 1) out[o + i] = bias[i];
          for (let ky = 0; ky < kh; ky += 1) {
            const sy = y * stride + ky - padY;
            if (sy < 0 || sy >= h) continue;
            for (let kx = 0; kx < kw; kx += 1) {
              const sx = x * stride + kx - padX;
              if (sx < 0 || sx >= w) continue;
              const s = (sy * w + sx) * c;
              const at = (ky * kw + kx) * c;
              if (kind === 'd') {
                for (let i = 0; i < C; i += 1) out[o + i] += a[s + i] * k[at + i];
              } else {
                const step = kh * kw * c;
                for (let i = 0; i < C; i += 1) {
                  let sum = 0;
                  const f = i * step + at;
                  for (let j = 0; j < c; j += 1) sum += a[s + j] * k[f + j];
                  out[o + i] += sum;
                }
              }
            }
          }
        }
      }
      clampAct(out, act);
    } else if (kind === 'a' || kind === 'm') {
      const [, , , otherId, act] = op as [string, number, number, number, number];
      const get = (id: number) => values.get(id)?.data ?? model.consts.get(id)!.data;
      const p = get(inId);
      const q = get(otherId);
      // One of the two may be a single number, or one number for each channel
      for (let i = 0; i < out.length; i += 1) {
        const u = p[p.length === out.length ? i : p.length === 1 ? 0 : i % C];
        const v = q[q.length === out.length ? i : q.length === 1 ? 0 : i % C];
        out[i] = kind === 'a' ? u + v : u * v;
      }
      clampAct(out, act);
    } else if (kind === 'r') {
      for (let i = 0; i < out.length; i += 1) out[i] = a[i] > 0 ? a[i] : 0;
    } else if (kind === 'h') {
      for (let i = 0; i < out.length; i += 1) out[i] = (a[i] * Math.min(6, Math.max(0, a[i] + 3))) / 6;
    } else if (kind === 's') {
      for (let i = 0; i < out.length; i += 1) out[i] = 1 / (1 + Math.exp(-a[i]));
    } else if (kind === 'p') {
      // Always the average of the whole picture
      for (let i = 0; i < a.length; i += 1) out[i % C] += a[i];
      for (let i = 0; i < C; i += 1) out[i] /= a.length / C;
    } else if (kind === 'z') {
      const [h, w] = source.shape;
      for (let y = 0; y < H; y += 1) {
        const fy = Math.max(0, ((y + 0.5) * h) / H - 0.5);
        const y0 = Math.floor(fy);
        const y1 = Math.min(h - 1, y0 + 1);
        for (let x = 0; x < W; x += 1) {
          const fx = Math.max(0, ((x + 0.5) * w) / W - 0.5);
          const x0 = Math.floor(fx);
          const x1 = Math.min(w - 1, x0 + 1);
          const u = fx - x0;
          const v = fy - y0;
          for (let i = 0; i < C; i += 1) {
            const top = a[(y0 * w + x0) * C + i] * (1 - u) + a[(y0 * w + x1) * C + i] * u;
            const bottom = a[(y1 * w + x0) * C + i] * (1 - u) + a[(y1 * w + x1) * C + i] * u;
            out[(y * W + x) * C + i] = top * (1 - v) + bottom * v;
          }
        }
      }
    } else {
      // The last step doubles the size: each point becomes a 2x2 square
      const [, , , filterId, biasId] = op as [string, number, number, number, number];
      const k = model.consts.get(filterId)!.data;
      const bias = model.consts.get(biasId)!.data[0];
      const [, w, c] = source.shape;
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const s = ((y >> 1) * w + (x >> 1)) * c;
          const f = ((y & 1) * 2 + (x & 1)) * c;
          let sum = bias;
          for (let j = 0; j < c; j += 1) sum += a[s + j] * k[f + j];
          out[y * W + x] = sum;
        }
      }
    }
    values.set(outId, { data: out, shape });
  }
  return values.get(model.output)!.data;
}
