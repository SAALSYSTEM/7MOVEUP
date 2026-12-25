/** Punkte eines Bildes, je vier Bytes (rot, grün, blau, Deckkraft) – wie `ImageData` */
export type Pixels = Pick<ImageData, "width" | "height" | "data">;

/** so viele Zeilen werden gemittelt */
const ROWS = 4;
/** Umkreis und Stärke fürs Nachschärfen */
const RADIUS = 6;
const STRENGTH = 2;

/**
 * Bereitet ein Kamerabild für die Suche nach senkrechten Strichen auf. Mitteln über vier Zeilen nimmt Rauschen bei wenig
 * Licht weg, doppelte Breite macht die Kanten genauer. Das zweite Bild ist zusätzlich quer zu den Strichen nachgeschärft
 * und hilft, wenn das Handy zu nah dran ist. Gemessen an künstlich verschlechterten Barcodes, siehe Test.
 *
 * Nur der Rotanteil zählt: Barcodes sind für rotes Scannerlicht gedruckt, auch Schwarz auf Rot hat dort vollen Kontrast.
 */
export function prepareImage({ width, height, data }: Pixels): [plain: Pixels, sharp: Pixels] {
  const columns = width * 2 - 1;
  const rows = Math.floor(height / ROWS);
  const plain = new Uint8ClampedArray(columns * rows * 4).fill(255);
  const sharp = new Uint8ClampedArray(plain.length).fill(255);
  const line = new Float32Array(columns);
  const at = (x: number) => line[Math.min(columns - 1, Math.max(0, x))];

  for (let row = 0; row < rows; row++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = 0; y < ROWS; y++) sum += data[((row * ROWS + y) * width + x) * 4];
      line[x * 2] = sum / ROWS;
    }
    for (let x = 1; x < columns; x += 2) line[x] = (line[x - 1] + line[x + 1]) / 2;

    let around = 0;
    for (let x = -RADIUS; x <= RADIUS; x++) around += at(x);
    for (let x = 0; x < columns; x++) {
      const i = (row * columns + x) * 4;
      plain[i] = plain[i + 1] = plain[i + 2] = line[x];
      sharp[i] = sharp[i + 1] = sharp[i + 2] = line[x] + STRENGTH * (line[x] - around / (2 * RADIUS + 1));
      around += at(x + RADIUS + 1) - at(x - RADIUS);
    }
  }
  return [
    { width: columns, height: rows, data: plain },
    { width: columns, height: rows, data: sharp },
  ];
}
