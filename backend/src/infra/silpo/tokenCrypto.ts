// AES-256-GCM encryption of Silpo OAuth tokens at rest (ADR-0009). Format: "v1:<iv>:<tag>:<ciphertext>"
// (base64url parts); the version prefix allows key rotation later. Tokens are never logged.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";

export class TokenKeyError extends Error {
  constructor() {
    super("SILPO_TOKEN_ENC_KEY must be 32 bytes as 64 hex characters or base64");
    this.name = "TokenKeyError";
  }
}

export class TokenDecryptError extends Error {
  constructor() {
    super("Stored Silpo token cannot be decrypted");
    this.name = "TokenDecryptError";
  }
}

/** Accepts 64 hex characters or base64/base64url of exactly 32 bytes. */
export function parseTokenKey(value: string): Buffer {
  const text = value.trim();
  const key = /^[0-9a-fA-F]{64}$/.test(text) ? Buffer.from(text, "hex") : Buffer.from(text, "base64");
  if (key.length !== 32) throw new TokenKeyError();
  return key;
}

export function encryptToken(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(":");
}

export function decryptToken(sealed: string, key: Buffer): string {
  const [version, iv, tag, ciphertext, ...rest] = sealed.split(":");
  if (version !== VERSION || !iv || !tag || !ciphertext || rest.length > 0) throw new TokenDecryptError();
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    throw new TokenDecryptError();
  }
}
