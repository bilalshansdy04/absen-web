export function canLeave() {
  if (document.querySelector("[data-settings-busy=true]")) return false;
  return !document.querySelector("[data-settings-dirty=true]") ||
    window.confirm("Perubahan belum disimpan. Buang perubahan dan lanjutkan?");
}
