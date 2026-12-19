export function parseStorageReference(reference: string): { provider: "telegram" | "r2" | "s3"; key: string } {
  if (reference.startsWith("r2:") || reference.startsWith("s3:")) {
    const match = /^(r2|s3):(presensi\/[a-f0-9-]+\.(?:jpg|png))$/.exec(reference);
    if (!match) throw new Error("Referensi foto tidak valid.");
    return { provider: match[1] as "r2" | "s3", key: match[2] };
  }
  if (!reference || reference.length > 512) throw new Error("Referensi foto tidak valid.");
  return { provider: "telegram", key: reference };
}
