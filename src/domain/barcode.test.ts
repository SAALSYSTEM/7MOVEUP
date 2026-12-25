import { describe, expect, it } from "vitest";

import { findByBarcode, normalizeBarcode, packOf, withBarcode } from "./barcode";
import { foodLabel, toPortion } from "./food";
import type { Food } from "./types";

const stamp = "2026-12-25T08:00:00.000Z";
const skyr: Food = {
  id: "s",
  profileId: "p",
  kind: "food",
  source: "own",
  name: "Skyr Natur",
  brand: "ja!",
  barcodes: [{ code: "4388860260373" }, { code: "4337256571074", packWeight: 500 }, { code: "4337256169240", packWeight: 1000 }],
  base: "g",
  per100: { kcal: 64, protein: 11, carbs: 4, fat: 0.2 },
  createdAt: stamp,
  updatedAt: stamp,
};

describe("Barcode-Nummer", () => {
  it("macht aus Scan und Eingabe dieselbe Nummer", () => {
    expect(normalizeBarcode("4388860260373")).toBe("4388860260373");
    expect(normalizeBarcode(" 4 388860 260373 ")).toBe("4388860260373");
    expect(normalizeBarcode("20005825")).toBe("20005825"); // 8 Ziffern, z. B. Eigenmarken vom Discounter
    expect(normalizeBarcode("036000291452")).toBe("0036000291452"); // UPC-A
    expect(normalizeBarcode("0036000291452")).toBe("0036000291452");
  });

  it("erkennt jeden einzelnen Zahlendreher in einer Ziffer", () => {
    const code = "4388860260373";
    for (let i = 0; i < code.length; i++)
      for (let digit = 0; digit <= 9; digit++) {
        const changed = code.slice(0, i) + digit + code.slice(i + 1);
        expect(normalizeBarcode(changed), changed).toBe(changed === code ? code : undefined);
      }
  });

  it("lehnt ab, was kein Produkt-Barcode sein kann", () => {
    for (const text of ["", "abc", "123", "438886026037", "43888602603731", "https://example.com"]) expect(normalizeBarcode(text), text).toBeUndefined();
  });
});

describe("Zuordnung zur eigenen Liste", () => {
  it("findet das Lebensmittel über jeden seiner Barcodes, nie über den Namen", () => {
    const other = { ...skyr, id: "o", barcodes: undefined };
    expect(findByBarcode([other, skyr], "4337256169240")?.id).toBe("s");
    expect(findByBarcode([other, skyr], "96385074")).toBeUndefined();
  });

  it("nimmt die Packungsgröße der gescannten Packung, ohne Scan die erste bekannte", () => {
    expect(packOf(skyr, "4337256169240")?.packWeight).toBe(1000);
    expect(packOf(skyr, "4388860260373")).toEqual({ code: "4388860260373" });
    expect(packOf(skyr)?.packWeight).toBe(500);
    expect(packOf({ barcodes: [{ code: "96385074" }] })).toEqual({ code: "96385074" });
    expect(packOf({})).toBeUndefined();
  });

  it("hängt einen Barcode an oder ergänzt nur dessen Packungsgröße", () => {
    expect(withBarcode(skyr, { code: "96385074", packWeight: 150 }).barcodes).toEqual([...skyr.barcodes!, { code: "96385074", packWeight: 150 }]);
    expect(withBarcode(skyr, { code: "4388860260373", packWeight: 450 }).barcodes).toEqual([{ code: "4388860260373", packWeight: 450 }, ...skyr.barcodes!.slice(1)]);
    expect(withBarcode({ ...skyr, barcodes: undefined }, { code: "96385074" }).barcodes).toEqual([{ code: "96385074" }]);
  });
});

describe("Name mit Marke", () => {
  it("steht so auch im Eintrag", () => {
    expect(foodLabel(skyr)).toBe("Skyr Natur, ja!");
    expect(toPortion(skyr).name).toBe("Skyr Natur, ja!");
    expect(foodLabel({ name: "Banane" })).toBe("Banane");
  });

  it("wiederholt die Marke nicht, wenn sie schon im Namen steckt", () => {
    expect(foodLabel({ name: "JA! Skyr Natur", brand: "ja!" })).toBe("JA! Skyr Natur");
  });
});
