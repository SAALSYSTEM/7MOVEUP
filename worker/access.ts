/** So viele Schätzungen hat ein Code pro Tag frei. */
export const DAILY_LIMIT = 20;
const MIN_CODE_LENGTH = 12;

type Code = { name: string; code: string };

/** Vergleich ohne messbaren Zeitunterschied, damit sich ein Code nicht Zeichen für Zeichen erraten lässt */
async function sameText(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map(async (value) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))));
  return x.reduce((diff, byte, index) => diff | (byte ^ y[index]), 0) === 0;
}

/** „anna:code1, ben:code2“ → Paare; auch mit Zeilenumbrüchen. Zu kurze Codes gelten nicht. */
export function readCodes(value: string | undefined): Code[] {
  return (value ?? "").split(/[\n,;]+/).flatMap((entry) => {
    const colon = entry.indexOf(":");
    const name = entry.slice(0, Math.max(colon, 0)).replace(/[^\p{L}\p{N}_-]/gu, "").slice(0, 40);
    const code = entry.slice(colon + 1).trim();
    return name && code.length >= MIN_CODE_LENGTH ? [{ name, code }] : [];
  });
}

/** Name zum Freischaltcode aus der Anfrage; `undefined` = kein gültiger Code */
export async function nameOf(request: Request, codes: Code[]): Promise<string | undefined> {
  let given: string;
  try {
    // kodiert verschickt, denn Kopfzeilen dürfen keine Umlaute enthalten
    given = decodeURIComponent((request.headers.get("authorization") ?? "").replace(/^Bearer /, ""));
  } catch {
    return undefined;
  }
  const matches = await Promise.all(codes.map(async ({ name, code }) => ((await sameText(given, code)) ? name : undefined)));
  return matches.find(Boolean);
}
