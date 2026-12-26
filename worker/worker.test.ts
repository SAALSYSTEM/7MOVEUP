import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DAILY_LIMIT, readCodes } from "./access";
import worker, { type Env } from "./index";

const CODE = "k7Qm-92xT-pL4v";
const PHOTO = `/9j/${"A".repeat(200)}`;
const URL_ = "https://app.test/api/estimate";

/** Google-Antwort mit einer Zutat */
const answer = (body: unknown = { name: "Braten", ingredients: [{ name: "Rinderbraten", grams: 200, kcal_per_100g: 190, protein_per_100g: 29, carbs_per_100g: 0, fat_per_100g: 8 }] }) => ({
  candidates: [{ content: { parts: [{ text: "…", thought: true }, { text: typeof body === "string" ? body : JSON.stringify(body) }] }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 2100, candidatesTokenCount: 300, thoughtsTokenCount: 450 },
});

let google: ReturnType<typeof vi.fn>;
let stored: Map<string, unknown>;
let waiting: Promise<unknown>[];
const respond = (body: unknown, status = 200) => google.mockImplementation(async () => new Response(JSON.stringify(body), { status }));

const env = (patch: Partial<Env> = {}): Env => ({
  ASSETS: { fetch: async () => new Response("<html>App</html>") },
  USAGE: {
    list: async ({ prefix, limit }) => ({ keys: [...stored.keys()].filter((key) => key.startsWith(prefix)).slice(0, limit) }),
    put: async (key, value, options) => void stored.set(key, { value, ...options }),
  },
  GEMINI_API_KEY: "google-geheim",
  KI_CODES: `anna:${CODE}, ben:zweiter-code-123`,
  ...patch,
});
const call = async (body: unknown, { code = CODE, settings = env(), method = "POST" } = {}) => {
  const request = new Request(URL_, { method, headers: { authorization: `Bearer ${encodeURIComponent(code)}` }, body: method === "POST" ? JSON.stringify(body) : undefined });
  const response = await worker.fetch(request, settings, { waitUntil: (promise) => void waiting.push(promise) });
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  google = vi.fn();
  stored = new Map();
  waiting = [];
  respond(answer());
  vi.stubGlobal("fetch", google);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("Zugang", () => {
  it("liefert alles außer /api/ wie bisher als Datei aus", async () => {
    const response = await worker.fetch(new Request("https://app.test/training"), env({ GEMINI_API_KEY: undefined, KI_CODES: undefined }), { waitUntil: () => undefined });
    expect(await response.text()).toBe("<html>App</html>");
  });

  it("ist aus, solange Schlüssel, Codes oder Zähler fehlen", async () => {
    for (const patch of [{ GEMINI_API_KEY: undefined }, { KI_CODES: undefined }, { KI_CODES: "anna:kurz" }, { USAGE: undefined }]) {
      expect(await call({ text: "Skyr" }, { settings: env(patch) })).toEqual({ status: 503, body: { error: "off" } });
    }
    expect(google).not.toHaveBeenCalled();
  });

  it("kommt mit einem Leerzeichen oder Zeilenumbruch am Schlüssel zurecht", async () => {
    expect((await call({ text: "Skyr" }, { settings: env({ GEMINI_API_KEY: " google-geheim\n" }) })).status).toBe(200);
    expect(google.mock.calls[0][1].headers["x-goog-api-key"]).toBe("google-geheim");
    expect((await call({ text: "Skyr" }, { settings: env({ GEMINI_API_KEY: " \n" }) })).body).toEqual({ error: "off" });
  });

  it("lehnt falsche, leere und halbe Codes ab, ohne Google zu fragen", async () => {
    for (const code of ["falsch-falsch-falsch", "", CODE.slice(0, -1), `${CODE}x`]) expect((await call({ text: "Skyr" }, { code })).body).toEqual({ error: "code" });
    expect(google).not.toHaveBeenCalled();
  });

  it("kommt mit Umlauten und Sonderzeichen im Code zurecht", async () => {
    const settings = env({ KI_CODES: "anna:Käsebrötchen%+/=99" });
    expect((await call(undefined, { method: "GET", code: "Käsebrötchen%+/=99", settings })).status).toBe(200);
    const broken = new Request(URL_, { headers: { authorization: "Bearer %E0%A4%A" } });
    expect((await worker.fetch(broken, settings, { waitUntil: () => undefined })).status).toBe(401);
  });

  it("nennt mit gültigem Code, was heute noch frei ist", async () => {
    expect((await call(undefined, { method: "GET" })).body).toEqual({ left: DAILY_LIMIT, limit: DAILY_LIMIT });
  });

  it("liest Codes auch mit Zeilenumbrüchen und Leerzeichen, zu kurze zählen nicht", () => {
    expect(readCodes(" anna : abcdefghijkl \nben:123456789012;zu:kurz,ohne")).toEqual([
      { name: "anna", code: "abcdefghijkl" },
      { name: "ben", code: "123456789012" },
    ]);
    expect(readCodes(undefined)).toEqual([]);
  });
});

describe("Schätzen", () => {
  it("fragt Google einmal, mit Text und Foto, und gibt nur geprüfte Zutaten zurück", async () => {
    const { status, body } = await call({ text: "200 g Rinderbraten", photo: PHOTO, language: "de" });
    expect(status).toBe(200);
    expect(body).toEqual({ estimate: { name: "Braten", ingredients: [{ name: "Rinderbraten", grams: 200, per100: { kcal: 190, protein: 29, carbs: 0, fat: 8 } }] }, left: DAILY_LIMIT - 1 });
    expect(google).toHaveBeenCalledTimes(1);
    const [url, init] = google.mock.calls[0];
    expect(url).not.toContain("geheim");
    expect(init.headers["x-goog-api-key"]).toBe("google-geheim");
    const sent = JSON.parse(init.body);
    expect(sent.contents[0].parts).toEqual([{ inlineData: { mimeType: "image/jpeg", data: PHOTO } }, { text: "Beschreibung:\n200 g Rinderbraten" }]);
    expect(sent.generationConfig.thinkingConfig.thinkingLevel).toBe("LOW");
  });

  it("schickt ein Schema ohne Grenzen, sonst lehnt Google jede Anfrage ab, und alle Felder als Pflicht", async () => {
    await call({ text: "Skyr" });
    const { responseJsonSchema: schema } = JSON.parse(google.mock.calls[0][1].body).generationConfig;
    expect(JSON.stringify(schema)).not.toMatch(/"(min|max|exclusive|multipleOf|pattern|format|enum)\w*":/);
    const { properties, required } = schema.properties.ingredients.items;
    expect(required).toEqual(Object.keys(properties));
    expect(properties.salt_per_100g.type).toEqual(["number", "null"]);
  });

  it("lässt Unbekanntes (null) leer", async () => {
    respond(answer({ name: "Suppe", ingredients: [{ name: "Suppe", grams: 300, kcal_per_100g: 40, protein_per_100g: 2, carbs_per_100g: 5, fat_per_100g: 1.3, sugar_per_100g: null, saturated_per_100g: null, fiber_per_100g: null, salt_per_100g: null, alcohol_per_100g: null }] }));
    expect((await call({ text: "Suppe" })).body.estimate.ingredients).toEqual([{ name: "Suppe", grams: 300, per100: { kcal: 40, protein: 2, carbs: 5, fat: 1.3 } }]);
  });

  it("speichert nur den Verbrauch, nie Text, Foto oder Ergebnis", async () => {
    await call({ text: "geheimes Essen", photo: PHOTO });
    const [[key, value]] = [...stored];
    expect(key).toMatch(/^\d{4}-\d{2}-\d{2}\/anna\//);
    expect(value).toMatchObject({ value: "", metadata: { model: "gemini-3.8-flash", in: 2100, out: 750, ok: true } });
    expect(JSON.stringify([...stored])).not.toMatch(/geheimes|9j|Rinderbraten/);
  });

  it("zählt je Code getrennt und stoppt an der Tagesgrenze, ohne Google zu fragen", async () => {
    for (let i = 0; i < DAILY_LIMIT; i += 1) await call({ text: "Skyr" });
    google.mockClear();
    expect(await call({ text: "Skyr" })).toEqual({ status: 429, body: { error: "limit" } });
    expect(google).not.toHaveBeenCalled();
    expect((await call({ text: "Skyr" }, { code: "zweiter-code-123" })).status).toBe(200);
  });

  it("läuft zu Ende und zählt, auch wenn die App inzwischen weg ist", async () => {
    await call({ text: "Skyr" });
    expect(waiting).toHaveLength(1);
  });

  it("schätzt nicht, wenn der Zähler nicht erreichbar ist", async () => {
    const list = async () => Promise.reject(new Error("KV weg"));
    expect((await call({ text: "Skyr" }, { settings: env({ USAGE: { list, put: async () => undefined } }) })).body).toEqual({ error: "busy", detail: "Zähler bei Cloudflare nicht erreichbar" });
    expect(google).not.toHaveBeenCalled();
  });

  it("lehnt leere, zu lange und fremde Eingaben ab", async () => {
    for (const body of [{}, null, { text: "   " }, { text: "a".repeat(1001) }, { photo: "data:image/png;base64,AAAA" }, { photo: `/9j/${"A".repeat(1_500_001)}` }, { text: "x", photo: 5 }]) {
      expect((await call(body)).body).toEqual({ error: "invalid" });
    }
    expect(google).not.toHaveBeenCalled();
  });
});

describe("Fehler von Google", () => {
  it.each([
    ["Guthaben leer", 402, { error: { status: "PAYMENT_REQUIRED", message: "Prepayment credits depleted" } }, "credit"],
    ["Guthaben leer (429)", 429, { error: { status: "RESOURCE_EXHAUSTED", message: "Your prepayment credits are depleted" } }, "credit"],
    ["Bezahlung nicht eingerichtet", 403, { error: { status: "PERMISSION_DENIED", message: "The Gemini API free tier is not available for this project. Please set up billing." } }, "credit"],
    ["zu viele Anfragen", 429, { error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded" } }, "busy"],
    ["Schlüssel falsch", 400, { error: { status: "INVALID_ARGUMENT", message: "API key not valid" } }, "key"],
    ["Schlüssel gesperrt", 403, { error: { status: "PERMISSION_DENIED", message: "…" } }, "key"],
    ["überlastet", 503, { error: { status: "UNAVAILABLE", message: "overloaded" } }, "busy"],
    ["Schema abgelehnt", 400, { error: { status: "INVALID_ARGUMENT", message: "The specified schema produces a constraint that has too many states for serving." } }, "rejected"],
    ["Standort abgelehnt", 400, { error: { status: "FAILED_PRECONDITION", message: "User location is not supported for the API use." } }, "rejected"],
  ])("%s", async (_, status, body, error) => {
    respond(body, status);
    const { message, status: name } = body.error;
    expect((await call({ text: "Skyr" })).body).toEqual({ error, detail: `${status} ${name}: ${message}` });
    // nichts berechnet, also auch nichts gezählt
    expect(stored.size).toBe(0);
  });

  it("nennt den Schlüssel weder im Protokoll noch in der Meldung, auch wenn Google es tut", async () => {
    respond({ error: { status: "PERMISSION_DENIED", message: "Consumer 'api_key:google-geheim' has been suspended." } }, 403);
    const detail = "403 PERMISSION_DENIED: Consumer 'api_key:***' has been suspended.";
    expect((await call({ text: "Skyr" })).body).toEqual({ error: "key", detail });
    expect(console.error).toHaveBeenCalledWith(`Google ${detail}`);
  });

  it("kein Internet oder Zeitüberschreitung", async () => {
    google.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect((await call({ text: "Skyr" })).body).toEqual({ error: "busy", detail: "Keine Antwort von Google (TimeoutError)" });
  });

  it("unbrauchbare Antworten zählen mit, denn sie haben etwas gekostet", async () => {
    for (const body of ["kein JSON", '{"name":"x"', { name: "x", ingredients: [{ name: "y" }] }]) {
      respond(answer(body));
      expect((await call({ text: "Skyr" })).body).toMatchObject({ error: "unclear", detail: expect.stringMatching(/^STOP, \d+ Zeichen$/) });
    }
    expect(stored.size).toBe(3);
  });

  it("kein Essen erkannt oder Foto abgelehnt", async () => {
    respond(answer({ name: "", ingredients: [] }));
    expect(await call({ photo: PHOTO })).toEqual({ status: 422, body: { error: "no_food" } });
    respond({ promptFeedback: { blockReason: "SAFETY" }, usageMetadata: { promptTokenCount: 900 } });
    expect((await call({ photo: PHOTO })).body).toEqual({ error: "no_food" });
  });
});

describe("Vorschau-Version", () => {
  const preview = (patch: Partial<Env> = {}) => env({ GEMINI_API_KEY: undefined, KI_CODES: undefined, USAGE: undefined, KI_TEST: "vorschau", ...patch });

  it("gibt mit dem Testcode Beispielantworten, ohne Google", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
    expect((await call(undefined, { method: "GET", code: "vorschau", settings: preview() })).status).toBe(200);
    expect((await call({ text: "egal" }, { code: "vorschau", settings: preview() })).body).toMatchObject({ estimate: { ingredients: { length: 5 } } });
    expect((await call({ text: "egal" }, { code: "anders", settings: preview() })).body).toEqual({ error: "code" });
    expect(google).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("der Testcode gilt nicht, sobald ein echter Schlüssel da ist", async () => {
    expect((await call({ text: "x" }, { code: "vorschau", settings: env({ KI_TEST: "vorschau" }) })).body).toEqual({ error: "code" });
  });
});
