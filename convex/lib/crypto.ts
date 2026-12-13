import { ConvexError } from "convex/values";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function readEnv(key: string): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  return (proc?.env?.[key] || "").trim();
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : Number.NaN;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : Number.NaN;
    const e1 = b1 >> 2;
    const e2 = ((b1 & 3) << 4) | (Number.isNaN(b2) ? 0 : b2 >> 4);
    const e3 = Number.isNaN(b2)
      ? 64
      : ((b2 & 15) << 2) | (Number.isNaN(b3) ? 0 : b3 >> 6);
    const e4 = Number.isNaN(b3) ? 64 : b3 & 63;
    out +=
      chars.charAt(e1) +
      chars.charAt(e2) +
      (e3 === 64 ? "=" : chars.charAt(e3)) +
      (e4 === 64 ? "=" : chars.charAt(e4));
  }
  return out;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const output: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const e1 = chars.indexOf(clean.charAt(i));
    const e2 = chars.indexOf(clean.charAt(i + 1));
    const e3 = clean.charAt(i + 2) === "=" ? 64 : chars.indexOf(clean.charAt(i + 2));
    const e4 = clean.charAt(i + 3) === "=" ? 64 : chars.indexOf(clean.charAt(i + 3));
    if (e1 < 0 || e2 < 0) break;
    output.push((e1 << 2) | (e2 >> 4));
    if (e3 !== 64 && e3 >= 0) output.push(((e2 & 15) << 4) | (e3 >> 2));
    if (e4 !== 64 && e4 >= 0) output.push(((e3 & 3) << 6) | e4);
  }
  return new Uint8Array(output);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode(input)
  );
  return bytesToHex(new Uint8Array(digest));
}

export async function sha256Bytes(input: Uint8Array): Promise<Uint8Array> {
  const buf = new Uint8Array(input).buffer;
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return new Uint8Array(digest);
}

export async function hmacBytes(
  algo: "SHA-256" | "SHA-512",
  keyBytes: Uint8Array,
  message: Uint8Array
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(keyBytes).buffer,
    { name: "HMAC", hash: algo },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new Uint8Array(message).buffer
  );
  return new Uint8Array(sig);
}

export async function hmacHex(
  algo: "SHA-256" | "SHA-512",
  secret: string,
  message: string
): Promise<string> {
  const sig = await hmacBytes(
    algo,
    textEncoder.encode(secret),
    textEncoder.encode(message)
  );
  return bytesToHex(sig);
}

export async function hmacBase64(
  algo: "SHA-256" | "SHA-512",
  keyBytes: Uint8Array,
  message: Uint8Array
): Promise<string> {
  const sig = await hmacBytes(algo, keyBytes, message);
  return bytesToBase64(sig);
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isBrokerEncryptionConfigured(): boolean {
  return readEnv("BROKER_ENCRYPTION_KEY").length >= 32;
}

async function getAesKey(): Promise<CryptoKey> {
  const raw = readEnv("BROKER_ENCRYPTION_KEY");
  if (raw.length < 32) {
    throw new ConvexError({
      code: "ENCRYPTION_NOT_CONFIGURED",
      message:
        "BROKER_ENCRYPTION_KEY (min. 32 karakter) belum dipasang di Environment Variables Convex.",
    });
  }
  const keyMaterial = await crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode(raw)
  );
  return await crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptSecret(plaintext: string): Promise<string> {
  const key = await getAesKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    textEncoder.encode(plaintext)
  );
  return `v1:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(encrypted))}`;
}

export async function decryptSecret(ciphertext: string): Promise<string> {
  const parts = ciphertext.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new ConvexError({
      code: "INVALID_CIPHERTEXT",
      message: "Format kredensial terenkripsi tidak valid.",
    });
  }
  const key = await getAesKey();
  const iv = base64ToBytes(parts[1]);
  const data = base64ToBytes(parts[2]);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(iv).buffer },
    key,
    new Uint8Array(data).buffer
  );
  return textDecoder.decode(decrypted);
}

export function generateSecureToken(prefix = "rtj_sync_"): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `${prefix}${bytesToHex(bytes)}`;
}

export function generateOtp6Digits(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const num =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  return String(num % 1_000_000).padStart(6, "0");
}

export function maskSecretValue(val: string): string {
  const clean = val.trim();
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}
