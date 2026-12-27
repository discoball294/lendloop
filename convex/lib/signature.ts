export const MAX_AGE_SECONDS = 5 * 60;

const encoder = new TextEncoder();

async function hmac(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function sign(secret: string, timestamp: string, body: string): Promise<string> {
  return toHex(await hmac(secret, `${timestamp}.${body}`));
}

export async function verify(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  body: string,
  now = Date.now(),
): Promise<boolean> {
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) return false;
  const expected = await sign(secret, timestamp, body);
  if (expected.length !== signature.length) return false;
  // Compare every character so timing does not reveal where a guess went wrong.
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return difference === 0;
}
