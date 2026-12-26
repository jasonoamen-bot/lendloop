/**
 * HMAC-SHA256 request signing, used in both directions between Convex and n8n.
 *
 * The signed text is `${timestamp}.${purpose}.${body}`. The timestamp limits
 * how long a captured request stays useful, and the purpose (the path) stops a
 * request signed for one endpoint from being accepted by another.
 */
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const SIGNATURE_HEADER = "x-lendloop-signature";
export const MAX_SKEW_SECONDS = 300;

const encoder = new TextEncoder();

async function hmacKey(secret: string, usage: "sign" | "verify") {
  // An unset secret must never turn into "signed with the empty string".
  if (secret.length < 32) throw new Error("Signing secret is missing or short");
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

export async function signedHeaders(
  secret: string,
  purpose: string,
  body: string,
  now = Date.now(),
): Promise<Record<string, string>> {
  const timestamp = String(Math.floor(now / 1000));
  const mac = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret, "sign"),
    encoder.encode(`${timestamp}.${purpose}.${body}`),
  );
  const hex = Array.from(new Uint8Array(mac), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return {
    "content-type": "application/json",
    [TIMESTAMP_HEADER]: timestamp,
    [SIGNATURE_HEADER]: hex,
  };
}

export async function verifySignature(
  secret: string,
  purpose: string,
  body: string,
  headers: Headers,
  now = Date.now(),
): Promise<boolean> {
  const timestamp = headers.get(TIMESTAMP_HEADER) ?? "";
  const signature = headers.get(SIGNATURE_HEADER) ?? "";
  if (!/^\d{10}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) {
    return false;
  }
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_SKEW_SECONDS) return false;

  const bytes = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16));
  // subtle.verify compares in constant time.
  return await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret, "verify"),
    bytes,
    encoder.encode(`${timestamp}.${purpose}.${body}`),
  );
}
