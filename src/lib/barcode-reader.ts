import { prepareZXingModule, purgeZXingModule, readBarcodes, type ReaderOptions } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";

import { normalizeBarcode } from "@/domain/barcode";

import { prepareImage, type Pixels } from "./barcode-image";

/**
 * Barcodes in einem Kamerabild erkennen, komplett auf dem Handy. Safari kann das nicht selbst, deshalb liegt ZXing
 * (MIT-Lizenz) als WebAssembly bei – knapp 1 MB, geladen erst beim ersten Scan.
 */
const OPTIONS: ReaderOptions = { formats: ["EAN13", "EAN8", "UPCA"], maxNumberOfSymbols: 1, tryInvert: false, tryRotate: false, tryDownscale: false };
// eigene Datei; voreingestellt wäre ein fremder Server
const overrides = { locateFile: () => wasmUrl };

export type BarcodeReader = (image: Pixels) => Promise<string | undefined>;

/** Sucht einen Barcode mit ungefähr senkrechten Strichen (auch kopfüber). */
export async function readBarcode(image: Pixels): Promise<string | undefined> {
  // zuletzt das Bild, wie es ist: das ist bei sehr kleinen Barcodes am besten
  for (const pixels of [...prepareImage(image), image]) {
    const [found] = await readBarcodes(pixels as ImageData, OPTIONS);
    const code = found && normalizeBarcode(found.text);
    if (code) return code;
  }
  return undefined;
}

export async function loadBarcodeReader(): Promise<BarcodeReader> {
  try {
    await prepareZXingModule({ overrides, fireImmediately: true });
  } catch (error) {
    // sonst bliebe der Fehlschlag gemerkt und ein neuer Versuch wäre zwecklos
    purgeZXingModule();
    throw error;
  }
  return readBarcode;
}
