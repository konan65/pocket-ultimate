import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIZE, parseModel, runModel } from './segment';

describe('the model that finds people', () => {
  it('runs, and sees nobody in an empty picture', () => {
    const file = readFileSync('src/mycard/selfie.bin');
    const model = parseModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const found = runModel(model, new Float32Array(SIZE * SIZE * 3).fill(0.6));
    expect(found).toHaveLength(SIZE * SIZE);
    expect(found.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(found.filter((v) => v > 0.5).length).toBeLessThan(SIZE * SIZE * 0.02);
  });
});
