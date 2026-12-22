import { ask } from "./Feedback";

export function needsGuard() {
  return !!document.querySelector("[data-settings-dirty=true],[data-settings-busy=true]");
}

export async function canLeave() {
  if (document.querySelector("[data-settings-busy=true]")) return false;
  return !document.querySelector("[data-settings-dirty=true]") ||
    ask("Buang perubahan?", "Pengaturan yang belum disimpan akan hilang jika Anda melanjutkan.", "Buang perubahan", true);
}
