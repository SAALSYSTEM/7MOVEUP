import { ESTIMATE_LIMITS, ESTIMATE_PATH, type EstimateAnswer, type EstimateFailure, type EstimateStatus } from "@/domain/estimate";

import { DAILY_LIMIT, nameOf, readCodes } from "./access";
import { askGoogle, MODEL, type EstimateInput, type Tokens } from "./google";
import { SAMPLE } from "./sample";

/**
 * Kleiner Serverteil für „Mit KI schätzen“. Er hält den Google-Schlüssel, prüft den Freischaltcode und zählt mit.
 * Gespeichert wird nur der Verbrauch (Tag, Name des Codes, Modell, Token), nie Text, Foto oder Ergebnis.
 *
 * Eingerichtet wird er mit zwei Secrets bei Cloudflare. Fehlt eines, ist die KI aus:
 * - GEMINI_API_KEY
 * - KI_CODES im Format „name:code, name:code“, jeder Code mindestens 12 Zeichen
 */
export type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  USAGE?: {
    list(options: { prefix: string; limit: number }): Promise<{ keys: unknown[] }>;
    put(key: string, value: string, options: { metadata: Usage; expirationTtl: number }): Promise<void>;
  };
  GEMINI_API_KEY?: string;
  KI_CODES?: string;
  /** nur in Vorschau-Versionen: Mit diesem Code gibt es Beispielantworten, ohne Google */
  KI_TEST?: string;
};
type Context = { waitUntil(promise: Promise<unknown>): void };
type Usage = { model: string; in: number; out: number; ok: boolean };

const KEEP_USAGE_SEC = 400 * 24 * 60 * 60;
const HTTP_STATUS: Record<EstimateFailure, number> = { invalid: 400, code: 401, credit: 402, no_food: 422, limit: 429, key: 502, busy: 502, rejected: 502, unclear: 502, off: 503 };

function json(body: EstimateAnswer | EstimateStatus, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}
const failure = (error: EstimateFailure, detail?: string) => json({ error, ...(detail ? { detail } : {}) }, HTTP_STATUS[error]);

/** Tag in Deutschland – um Mitternacht beginnt die Tagesgrenze neu */
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());

async function readInput(request: Request): Promise<EstimateInput | undefined> {
  const max = ESTIMATE_LIMITS.photo + ESTIMATE_LIMITS.text * 4 + 1000;
  if (Number(request.headers.get("content-length") ?? 0) > max) return undefined;
  const body = await request.text();
  if (body.length > max) return undefined;
  let raw: { text?: unknown; photo?: unknown; language?: unknown } | null;
  try {
    raw = JSON.parse(body);
  } catch {
    return undefined;
  }
  const text = typeof raw?.text === "string" ? raw.text.trim() : "";
  const photo = raw?.photo || undefined;
  // „/9j/“ ist der Anfang jeder JPEG-Datei in Base64
  if (photo !== undefined && (typeof photo !== "string" || photo.length > ESTIMATE_LIMITS.photo || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(photo))) return undefined;
  if (text.length > ESTIMATE_LIMITS.text || (!text && !photo)) return undefined;
  return { text, photo, language: raw?.language === "en" ? "en" : "de" };
}

/** Vorschau-Version: gleiche Wege, feste Antwort */
async function answerSample(request: Request, code: string): Promise<Response> {
  if (!(await nameOf(request, [{ name: "test", code }]))) return failure("code");
  if (request.method === "GET") return json({ left: DAILY_LIMIT, limit: DAILY_LIMIT });
  if (!(await readInput(request))) return failure("invalid");
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return json({ estimate: SAMPLE, left: DAILY_LIMIT - 1 });
}

async function estimate(request: Request, env: Env, ctx: Context): Promise<Response> {
  const codes = readCodes(env.KI_CODES);
  // beim Einfügen am Handy rutscht leicht ein Leerzeichen oder Zeilenumbruch mit
  const key = env.GEMINI_API_KEY?.trim();
  const usage = env.USAGE;
  if (!key && env.KI_TEST) return answerSample(request, env.KI_TEST);
  if (!key || codes.length === 0 || !usage) return failure("off");
  const name = await nameOf(request, codes);
  if (!name) return failure("code");

  const prefix = `${today()}/${name}/`;
  const { keys } = await usage.list({ prefix, limit: DAILY_LIMIT });
  const left = DAILY_LIMIT - keys.length;
  if (request.method === "GET") return json({ left, limit: DAILY_LIMIT });
  if (left <= 0) return failure("limit");
  const input = await readInput(request);
  if (!input) return failure("invalid");

  const save = (tokens: Tokens, ok: boolean) =>
    usage.put(`${prefix}${new Date().toISOString()}-${crypto.randomUUID().slice(0, 8)}`, "", { metadata: { model: MODEL, ...tokens, ok }, expirationTtl: KEEP_USAGE_SEC });
  const work = (async () => {
    const { result, tokens, detail } = await askGoogle(input, key);
    const ok = typeof result === "object";
    // zählt nur, was Google auch berechnet
    if (tokens) await save(tokens, ok);
    return ok ? json({ estimate: result, left: left - 1 }) : failure(result, detail);
  })();
  // läuft auch dann zu Ende, wenn die App inzwischen geschlossen wurde – sonst fehlte der Verbrauch
  ctx.waitUntil(work.catch(() => undefined));
  return work;
}

// Nur der Standard-Export: Cloudflare hält jeden weiteren für einen eigenen Dienst und startet sonst nicht.
export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const { pathname } = new URL(request.url);
    // alles außer /api/ liefert Cloudflare wie bisher als Datei aus
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (pathname !== ESTIMATE_PATH) return new Response(null, { status: 404 });
    if (request.method !== "GET" && request.method !== "POST") return new Response(null, { status: 405 });
    try {
      return await estimate(request, env, ctx);
    } catch (error) {
      // z. B. Zähler nicht erreichbar: lieber keine Schätzung als eine ungezählte
      console.error(error instanceof Error ? error.message : "Unbekannter Fehler");
      return failure("busy", "Zähler bei Cloudflare nicht erreichbar");
    }
  },
};
