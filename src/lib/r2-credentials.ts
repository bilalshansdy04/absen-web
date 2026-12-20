import crypto from "node:crypto";

export interface R2Credentials {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function validateR2Credentials(value: R2Credentials): R2Credentials {
  const endpoint = value.endpoint.trim();
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || !/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/i.test(url.hostname) || url.port || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Endpoint R2 harus berupa URL akun Cloudflare R2 yang valid.");
  }
  const bucket = value.bucket.trim();
  const region = value.region.trim() || "auto";
  const accessKeyId = value.accessKeyId.trim();
  const secretAccessKey = value.secretAccessKey.trim();
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error("Nama bucket R2 tidak valid.");
  if (region !== "auto") throw new Error("Region R2 harus auto.");
  if (!accessKeyId || !secretAccessKey || accessKeyId.length > 256 || secretAccessKey.length > 256) throw new Error("Access Key ID dan Secret Access Key R2 wajib diisi.");
  return { endpoint: url.origin, bucket, region, accessKeyId, secretAccessKey };
}

function key(): Buffer {
  const encoded = process.env.STORAGE_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(encoded)) throw new Error("STORAGE_ENCRYPTION_KEY harus berupa 64 karakter hex di server.");
  return Buffer.from(encoded, "hex");
}

export function encryptR2Credentials(value: R2Credentials): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptR2Credentials(value: string): R2Credentials {
  const [version, iv, tag, body] = value.split(":");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Konfigurasi R2 tidak valid.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return validateR2Credentials(JSON.parse(Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8")) as R2Credentials);
}
