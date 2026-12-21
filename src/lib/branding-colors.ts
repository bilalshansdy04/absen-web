export const DEFAULT_PRIMARY_COLOR = "#047857";

export function relativeLuminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = rgb.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function whiteTextContrast(hex: string): number {
  return 1.05 / (relativeLuminance(hex) + 0.05);
}

export function brandErrors(name: string, primary: string, background: string) {
  const hex = /^#[0-9a-fA-F]{6}$/;
  const format = "Gunakan enam digit warna, misalnya #04087C.";
  return {
    name: name.trim().length < 2 || name.trim().length > 40 ? "Nama harus 2–40 karakter." : "",
    primary: !hex.test(primary) ? format : whiteTextContrast(primary) < 4.5
      ? "Pilih warna lebih gelap agar teks putih terbaca. Coba #04087C." : "",
    background: !hex.test(background) ? format : relativeLuminance(background) < 0.75
      ? "Gunakan latar lebih terang, misalnya #F8FAFC." : "",
  };
}
