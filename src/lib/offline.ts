import { ensureDb } from "./db";
import { getWibIsoString } from "./time";

// Re-read under a write transaction so a concurrent online submission wins safely.
export async function settle(id: string, decision?: { reviewer: string; accept: boolean }) {
  const tx = await (await ensureDb()).transaction("write");
  try {
    const entry = (await tx.execute({sql:"SELECT * FROM attendance_sync WHERE id=?",args:[id]})).rows[0];
    if (!entry || entry.state !== (decision ? "review" : "ready")) return false;
    const args = [entry.user_id,entry.day];
    const log = (await tx.execute({sql:"SELECT * FROM attendance_logs WHERE user_id=? AND attendance_date=?",args})).rows[0];
    const first = entry.action === "check-in";
    const conflict = first ? (log ? "Sudah ada check-in" : null)
      : !log?.check_in_at ? "Belum ada check-in"
      : log.check_out_at ? "Sudah ada check-out"
      : String(entry.captured) < String(log.check_in_at) ? "Waktu pulang sebelum masuk" : null;
    const reason = conflict || entry.reason;
    const state = decision && !decision.accept ? "rejected" : conflict || (!decision && reason) ? "review" : "synced";
    if (state === "synced") {
      const fields = [entry.captured,entry.lat,entry.lng,entry.address,entry.photo];
      await tx.execute(first ? {
        sql:"INSERT INTO attendance_logs(id,user_id,attendance_date,check_in_at,check_in_lat,check_in_lng,check_in_address,check_in_tg_file_id) VALUES(?,?,?,?,?,?,?,?)",
        args:[crypto.randomUUID(),...args,...fields],
      } : {
        sql:"UPDATE attendance_logs SET check_out_at=?,check_out_lat=?,check_out_lng=?,check_out_address=?,check_out_tg_file_id=? WHERE id=?",
        args:[...fields,log.id],
      });
    }
    await tx.execute({sql:"UPDATE attendance_sync SET state=?,reason=?,reviewer=?,reviewed_at=? WHERE id=?",
      args:[state,reason,decision?.reviewer ?? null,decision ? getWibIsoString(new Date()) : null,id]});
    await tx.commit();
    return state !== "review";
  } finally { tx.close(); }
}
