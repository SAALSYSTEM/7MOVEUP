import { prepareZXingModule } from "zxing-wasm/reader";
import wasm from "zxing-wasm/reader/zxing_reader.wasm?url&inline";
import { beforeAll, describe, expect, it } from "vitest";

import type { Pixels } from "./barcode-image";
import { readBarcode } from "./barcode-reader";

/** Zeichnet einen EAN-13 so, wie ihn eine Handykamera sieht: gedreht, unscharf, blass, verrauscht. */
const LEFT = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const invert = (bits: string) => [...bits].map((bit) => (bit === "0" ? "1" : "0")).join("");
const mirror = (bits: string) => [...bits].reverse().join("");
function barsOf(code: string) {
  const digits = [...code].map(Number);
  const left = digits.slice(1, 7).map((d, i) => (PARITY[digits[0]][i] === "L" ? LEFT[d] : mirror(invert(LEFT[d]))));
  return `101${left.join("")}01010${digits.slice(7).map((d) => invert(LEFT[d])).join("")}101`;
}

/** Balkenbreite und Unschärfe (Gauß) in Kamerapunkten */
type Look = { module?: number; angle?: number; blur?: number; contrast?: number; noise?: number };

function photo(code: string, { module = 2.8, angle = 0, blur = 0, contrast = 1, noise = 6 }: Look, seed = 7): Pixels {
  const [width, height] = [430, 270];
  const bars = barsOf(code);
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  let random = seed;
  const next = () => (random = (random * 16807) % 2147483647) / 2147483647;
  const sigma = Math.hypot(blur, 0.35); // ein Kamerapunkt ist selbst nicht beliebig fein
  const kernel = Array.from({ length: 25 }, (_, i) => ((i - 12) / 4) * sigma).map((offset) => [offset, Math.exp(-((offset / sigma) ** 2) / 2)]);
  const total = kernel.reduce((sum, [, weight]) => sum + weight, 0);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const across = (x + 0.5 - width / 2) * cos + (y + 0.5 - height / 2) * sin + (bars.length * module) / 2;
      const along = (y + 0.5 - height / 2) * cos - (x + 0.5 - width / 2) * sin;
      const ink = Math.abs(along) < 25 * module ? kernel.reduce((sum, [offset, weight]) => sum + (bars[Math.floor((across + offset) / module)] === "1" ? weight : 0), 0) / total : 0;
      const value = 128 + (87 - ink * 185) * contrast + (next() + next() + next() - 1.5) * noise * 2;
      data.set([value, value, value, 255], (y * width + x) * 4);
    }
  return { width, height, data };
}

describe("Barcode im Kamerabild", () => {
  beforeAll(async () => {
    await prepareZXingModule({ overrides: { locateFile: () => wasm }, fireImmediately: true });
  });

  const CODES = ["4388860260373", "4337256571074", "0036000291452"];
  const LOOKS: Record<string, Look> = {
    "gut zu sehen": {},
    "weit weg": { module: 1.7 },
    schräg: { angle: 15 },
    "quer im Rahmen": { angle: 90, module: 2.2 },
    "auf dem Kopf": { angle: 180 },
    "zu nah und unscharf": { module: 3.5, blur: 2 },
    "etwas unscharf": { blur: 1.6 },
    "blasser Druck": { contrast: 0.15 },
    "wenig Licht": { noise: 35 },
  };
  for (const [name, look] of Object.entries(LOOKS))
    it(`liest: ${name}`, async () => {
      for (const code of CODES) expect(await readBarcode(photo(code, look)), code).toBe(code);
    });

  it("erkennt in reinem Rauschen nichts", async () => {
    for (let seed = 1; seed <= 20; seed++) expect(await readBarcode(photo(CODES[0], { contrast: 0, noise: 20 + seed * 3 }, seed))).toBeUndefined();
  });
});
