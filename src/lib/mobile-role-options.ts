export const permissionLabels = {
  checkIn: "Presensi masuk",
  checkOut: "Presensi pulang",
  recap: "Lihat rekap pribadi",
  requests: "Lihat dan buat pengajuan izin, cuti, atau koreksi",
  nameRequests: "Ajukan perubahan nama",
  notifications: "Baca pemberitahuan",
  offline: "Kirim presensi offline",
  shifts: "Lihat jadwal pribadi",
  teamView: "Pantau kehadiran anggota di HP",
  webView: "Masuk web dan pantau kehadiran hari ini",
  webHistory: "Telusuri log tanggal sebelumnya di web",
  webShifts: "Lihat jadwal dan jam shift anggota di web",
  webAbsences: "Lihat status izin dan cuti anggota di web",
} as const;

export type MobilePermission = keyof typeof permissionLabels;
export const mobilePermissions = Object.keys(permissionLabels) as MobilePermission[];
export const personalPermissions = mobilePermissions.filter(key => key !== "teamView" && !key.startsWith("web"));
export const teamScopeLabels = {team:"Tim",division:"Divisi",branch:"Cabang",company:"Perusahaan"} as const;
export type TeamScope = keyof typeof teamScopeLabels;
export const teamScopes = Object.keys(teamScopeLabels) as TeamScope[];
