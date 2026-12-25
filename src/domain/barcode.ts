import type { Food, FoodBarcode } from "./types";

/** Barcodes auf Lebensmitteln: eine einheitliche Schreibweise und die Zuordnung zur eigenen Liste. */

/** Jede zweite Ziffer zählt dreifach, die Summe muss durch 10 teilbar sein – so fallen Lese- und Tippfehler auf. */
function checksumFits(code: string): boolean {
  const sum = [...code].reverse().reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

/**
 * Gescannte oder eingetippte Nummer als 8 oder 13 Ziffern (amerikanische UPC mit 12 Ziffern bekommt vorn eine 0).
 * `undefined` = kein gültiger Barcode.
 */
export function normalizeBarcode(text: string): string | undefined {
  const digits = text.replace(/\D/g, "");
  if (![8, 12, 13].includes(digits.length)) return undefined;
  const code = digits.length === 12 ? `0${digits}` : digits;
  return checksumFits(code) ? code : undefined;
}

export function findByBarcode(foods: Food[], code: string): Food | undefined {
  return foods.find((food) => food.barcodes?.some((barcode) => barcode.code === code));
}

/** Um welche Packung geht es beim Eintragen? Die gescannte, sonst die erste mit bekannter Größe. */
export function packOf(food: Pick<Food, "barcodes">, code?: string): FoodBarcode | undefined {
  const list = food.barcodes ?? [];
  return list.find((barcode) => barcode.code === code) ?? list.find((barcode) => barcode.packWeight) ?? list[0];
}

/** Hängt einen Barcode an oder ändert seine Packungsgröße – die übrigen bleiben, wie sie sind. */
export function withBarcode(food: Food, barcode: FoodBarcode): Food {
  const list = food.barcodes ?? [];
  const known = list.some((b) => b.code === barcode.code);
  return { ...food, barcodes: known ? list.map((b) => (b.code === barcode.code ? barcode : b)) : [...list, barcode] };
}
