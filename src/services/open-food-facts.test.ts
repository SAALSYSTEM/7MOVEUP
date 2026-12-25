import { afterEach, describe, expect, it, vi } from "vitest";

import { lookUpProduct, readProduct } from "./open-food-facts";

const CODE = "4388860260373";
/** Skyr Natur von ja! – Aufbau wie in einer echten Antwort (v2) */
const skyr = {
  product_name: "Skyr Natur",
  product_name_de: "Skyr Natur",
  brands: "ja!, REWE, Huber",
  quantity: "500 g",
  product_quantity: 500,
  product_quantity_unit: "g",
  serving_quantity: 150,
  nutrition_data_per: "100g",
  nutriments: {
    "energy-kcal_100g": 64,
    "energy-kj_100g": 270,
    energy_100g: 270,
    fat_100g: 0.2,
    "saturated-fat_100g": 0.1,
    carbohydrates_100g: 4,
    sugars_100g: 4,
    proteins_100g: 11,
    salt_100g: 0.08,
    sodium_100g: 0.032,
  },
};

describe("Produkt lesen", () => {
  it("übernimmt alles, was da ist – Unbekanntes bleibt unbekannt", () => {
    expect(readProduct(skyr, CODE, "de")).toEqual({
      status: "found",
      doubtful: false,
      product: {
        origin: "openfoodfacts",
        name: "Skyr Natur",
        brand: "ja!",
        barcodes: [{ code: CODE, packWeight: 500 }],
        base: "g",
        // Ballaststoffe stehen nicht auf der Packung
        per100: { kcal: 64, protein: 11, carbs: 4, fat: 0.2, sugar: 4, saturated: 0.1, salt: 0.08 },
        piece: { kind: "portion", weight: 150 },
      },
    });
  });

  it("nimmt den Namen in der Sprache der App, sonst den Hauptnamen", () => {
    const nutella = { ...skyr, product_name: "Pâte à tartiner", product_name_de: "Nuss-Nougat-Creme", product_name_en: "" };
    expect(readProduct(nutella, CODE, "de")).toMatchObject({ product: { name: "Nuss-Nougat-Creme" } });
    expect(readProduct(nutella, CODE, "en")).toMatchObject({ product: { name: "Pâte à tartiner" } });
  });

  it("verträgt Zahlen als Text, Sonderzeichen und lange Kommastellen", () => {
    const odd = { ...skyr, product_name_de: "  Joghurt &quot;Natur&quot;\n 3,5 % ", product_quantity: "450", serving_quantity: "", nutriments: { ...skyr.nutriments, proteins_100g: "3.3333333", "energy-kcal_100g": "33.4", "energy-kj_100g": "140", energy_100g: "140" } };
    expect(readProduct(odd, CODE, "de")).toMatchObject({ product: { name: 'Joghurt "Natur" 3,5 %', per100: { kcal: 33, protein: 3.33 }, piece: undefined, barcodes: [{ packWeight: 450 }] } });
  });

  it("rechnet Kalorien aus kJ, wenn nur diese da sind", () => {
    const { "energy-kcal_100g": _, ...nutriments } = skyr.nutriments;
    expect(readProduct({ ...skyr, nutriments }, CODE, "de")).toMatchObject({ status: "found", product: { per100: { kcal: 65 } } });
  });

  it("Getränke zählen je 100 ml", () => {
    expect(readProduct({ ...skyr, product_quantity: 1000, product_quantity_unit: "ml" }, CODE, "de")).toMatchObject({ product: { base: "ml", barcodes: [{ packWeight: 1000 }] } });
    expect(readProduct({ ...skyr, quantity: "1 l", product_quantity_unit: undefined }, CODE, "de")).toMatchObject({ product: { base: "ml" } });
    expect(readProduct({ ...skyr, quantity: "4 Leckerbissen", product_quantity_unit: undefined }, CODE, "de")).toMatchObject({ product: { base: "g" } });
  });

  it("Portion nur, wenn sie etwas bringt", () => {
    const piece = (change: object) => {
      const result = readProduct({ ...skyr, ...change }, CODE, "de");
      return "product" in result ? result.product.piece : undefined;
    };
    expect(piece({ serving_quantity: 30 })).toEqual({ kind: "portion", weight: 30 }); // Eiweißpulver
    expect(piece({ serving_quantity: 100 })).toBeUndefined();
    expect(piece({ serving_quantity: 500 })).toBeUndefined(); // = ganze Packung
    expect(piece({ serving_quantity: 0 })).toBeUndefined();
    expect(piece({ serving_quantity: undefined })).toBeUndefined();
  });

  it("warnt bei Kalorien, die nicht zu kJ oder Nährwerten passen", () => {
    const change = (nutriments: object) => readProduct({ ...skyr, nutriments: { ...skyr.nutriments, ...nutriments } }, CODE, "de");
    // echter Fall: Whey mit 1620,6 kJ, aber 350 statt 377 kcal
    const whey = { "energy-kj_100g": 1620.6, energy_100g: 1620.6, proteins_100g: 78, carbohydrates_100g: 7.1, fat_100g: 4.7, "saturated-fat_100g": 1, sugars_100g: 5 };
    expect(change({ ...whey, "energy-kcal_100g": 377 })).toMatchObject({ status: "found", doubtful: false });
    expect(change({ ...whey, "energy-kcal_100g": 350 })).toMatchObject({ status: "found", doubtful: true });
    // kJ als kcal eingetippt
    expect(change({ "energy-kcal_100g": 270 })).toMatchObject({ doubtful: true });
    expect(change({ sugars_100g: 12 })).toMatchObject({ doubtful: true });
  });

  it("fehlt ein Pflichtwert oder der Name, ist es unvollständig – nie eine 0", () => {
    const { proteins_100g: _, ...nutriments } = skyr.nutriments;
    const partial = readProduct({ ...skyr, nutriments }, CODE, "de");
    expect(partial).toMatchObject({ status: "incomplete", product: { name: "Skyr Natur", brand: "ja!", per100: { kcal: 64 } } });
    expect("product" in partial && partial.product.per100).not.toHaveProperty("protein");
    expect(readProduct({ ...skyr, product_name: "", product_name_de: "" }, CODE, "de")).toMatchObject({ status: "incomplete", product: { name: "" } });
    // Werte nur für das zubereitete Produkt (z. B. Puddingpulver) gelten nicht für die Packung
    expect(readProduct({ ...skyr, nutriments: { proteins_prepared_100g: 3, "energy-kcal_prepared_100g": 90 } }, CODE, "de")).toMatchObject({ status: "incomplete", product: { per100: {} } });
    expect(readProduct({ product_name: "" }, CODE, "de")).toEqual({ status: "unknown" });
  });
});

describe("Nachschlagen", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

  it("fragt nur mit der Nummer und nennt die App", async () => {
    const fetch = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(answer({ status: 1, product: skyr })));
    vi.stubGlobal("fetch", fetch);
    expect(await lookUpProduct(CODE, "de")).toMatchObject({ status: "found", product: { name: "Skyr Natur" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/4388860260373\.json\?fields=[a-z_,]+$/);
    expect(init.method ?? "GET").toBe("GET");
    expect(init.body).toBeUndefined();
    expect(Object.values(init.headers as Record<string, string>)[0]).toMatch(/^7MOVEUP\/\d+\.\d+\.\d+ \(https:\/\/github\.com\//);
  });

  it("unterscheidet „gibt es dort nicht“ von „nicht erreichbar“", async () => {
    const result = async (reply: () => Promise<Response>) => {
      vi.stubGlobal("fetch", vi.fn(reply));
      return (await lookUpProduct(CODE, "de")).status;
    };
    expect(await result(async () => answer({ status: 0, status_verbose: "product not found" }, 404))).toBe("unknown");
    expect(await result(async () => answer({ status: 0, status_verbose: "product not found" }))).toBe("unknown");
    expect(await result(async () => answer("Too many requests", 429))).toBe("unreachable");
    expect(await result(async () => answer("<html>503</html>", 503))).toBe("unreachable");
    expect(await result(async () => answer({ error: "x" }, 500))).toBe("unreachable");
    expect(await result(() => Promise.reject(new TypeError("Load failed")))).toBe("unreachable");
  });

  it("scheitert es an der Kennung, klappt es ohne", async () => {
    const fetch = vi.fn((_url: string, init: RequestInit) => (init.headers ? Promise.reject(new TypeError("CORS")) : Promise.resolve(answer({ status: 1, product: skyr }))));
    vi.stubGlobal("fetch", fetch);
    expect((await lookUpProduct(CODE, "de")).status).toBe("found");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("gibt nach acht Sekunden auf", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_url: string, { signal }: RequestInit) => new Promise((_, reject) => {
      if (signal!.aborted) reject(new DOMException("", "AbortError"));
      signal!.addEventListener("abort", () => reject(new DOMException("", "AbortError")));
    }));
    const pending = lookUpProduct(CODE, "de");
    await vi.advanceTimersByTimeAsync(8000);
    expect(await pending).toEqual({ status: "unreachable" });
    vi.useRealTimers();
  });
});
