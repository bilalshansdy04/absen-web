import crypto from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ensureDb } from "./db";
import { fetchTelegramFile, getTelegramConfig, sendTelegramDocument, testTelegramConnection } from "./telegram";
import { parseStorageReference } from "./storage-ref";
import { decryptR2Credentials, type R2Credentials, validateR2Credentials } from "./r2-credentials";

export type StorageProvider = "telegram" | "r2" | "s3";

const providers: StorageProvider[] = ["telegram", "r2", "s3"];

export function isStorageProvider(value: unknown): value is StorageProvider {
  return providers.includes(value as StorageProvider);
}

export async function getActiveStorage(): Promise<StorageProvider> {
  const db = await ensureDb();
  const result = await db.execute("SELECT value FROM app_settings WHERE key = 'storage_provider' LIMIT 1");
  const value = result.rows[0]?.value;
  return isStorageProvider(value) ? value : "telegram";
}

export async function getR2Credentials(): Promise<R2Credentials | null> {
  const db = await ensureDb();
  const result = await db.execute("SELECT value FROM app_settings WHERE key = 'r2_credentials' LIMIT 1");
  if (result.rows[0]?.value) return decryptR2Credentials(String(result.rows[0].value));
  if (!process.env.R2_ENDPOINT || !process.env.R2_BUCKET || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) return null;
  return validateR2Credentials({
    endpoint: process.env.R2_ENDPOINT,
    bucket: process.env.R2_BUCKET,
    region: process.env.R2_REGION || "auto",
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  });
}

async function s3Config(provider: "r2" | "s3", override?: R2Credentials) {
  const prefix = provider === "r2" ? "R2" : "S3";
  const r2 = provider === "r2" ? (override || await getR2Credentials()) : null;
  const endpoint = r2?.endpoint || process.env[`${prefix}_ENDPOINT`]?.trim();
  const bucket = r2?.bucket || process.env[`${prefix}_BUCKET`]?.trim();
  const region = r2?.region || process.env[`${prefix}_REGION`]?.trim() || (provider === "r2" ? "auto" : "");
  const accessKeyId = r2?.accessKeyId || process.env[`${prefix}_ACCESS_KEY_ID`]?.trim();
  const secretAccessKey = r2?.secretAccessKey || process.env[`${prefix}_SECRET_ACCESS_KEY`]?.trim();
  if (!endpoint || !bucket || !region || !accessKeyId || !secretAccessKey) {
    throw new Error(`Konfigurasi ${prefix} belum lengkap.`);
  }
  const url = new URL(endpoint);
  if (url.protocol !== "https:") throw new Error(`Endpoint ${prefix} harus HTTPS.`);
  return {
    bucket,
    client: new S3Client({
      region,
      endpoint: url.origin,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

export async function storageStatus() {
  const telegram = await getTelegramConfig();
  const r2 = await getR2Credentials();
  const savedR2 = await (await ensureDb()).execute("SELECT 1 FROM app_settings WHERE key = 'r2_credentials' LIMIT 1");
  return {
    active: await getActiveStorage(),
    r2: r2 ? { endpoint: r2.endpoint, bucket: r2.bucket, region: r2.region, source: savedR2.rows.length ? "saved" : "env" } : null,
    configured: {
      telegram: Boolean(telegram.botToken && telegram.channelId),
      r2: Boolean(r2),
      s3: Boolean(process.env.S3_ENDPOINT && process.env.S3_BUCKET && process.env.S3_REGION && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY),
    },
  };
}

export async function testStorage(provider: StorageProvider, override?: R2Credentials): Promise<void> {
  if (provider === "telegram") {
    const config = await getTelegramConfig();
    if (!config.botToken || !config.channelId) throw new Error("Konfigurasi Telegram belum lengkap.");
    await testTelegramConnection(config.botToken, config.channelId);
    return;
  }
  const { client, bucket } = await s3Config(provider, override);
  const key = `health-check/${crypto.randomUUID()}.txt`;
  try {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: "ok", ContentType: "text/plain" }));
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if ((await result.Body?.transformToString()) !== "ok") throw new Error("Berkas uji tidak dapat dibaca.");
  } finally {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => {});
    client.destroy();
  }
}

export async function storeFile(buffer: Buffer, filename: string, caption: string, contentType = "image/jpeg"): Promise<string> {
  const provider = await getActiveStorage();
  if (provider === "telegram") {
    return (await sendTelegramDocument(buffer, filename, caption)).fileId;
  }
  const { client, bucket } = await s3Config(provider);
  const key = `presensi/${crypto.randomUUID()}.${contentType === "image/png" ? "png" : "jpg"}`;
  try {
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: buffer, ContentType: contentType }));
    return `${provider}:${key}`;
  } finally {
    client.destroy();
  }
}

export async function readFile(reference: string): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const parsed = parseStorageReference(reference);
  if (parsed.provider === "telegram") return fetchTelegramFile(parsed.key);
  const provider = parsed.provider;
  const { client, bucket } = await s3Config(provider);
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: parsed.key }));
    if (!result.Body) throw new Error("Berkas tidak ditemukan.");
    const bytes = await result.Body.transformToByteArray();
    return { buffer: Uint8Array.from(bytes).buffer, contentType: result.ContentType || "image/jpeg" };
  } finally {
    client.destroy();
  }
}
