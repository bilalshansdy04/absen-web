"use client";
import { Pending, Skeleton, Problem, useRemote } from "./Feedback";

import { useEffect, useState, useCallback, useRef } from "react";
import { Check, X as XIcon, UserCheck, CheckCircle2, AlertCircle } from "lucide-react";

interface NameRequestRow {
  id: string;
  user_id: string;
  employee_code: string;
  role_label: string;
  old_name: string;
  requested_name: string;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export function NameRequestsClient() {
  const [query,setQuery]=useState("");
  const [statusFilter, setStatusFilter] = useState<"PENDING" | "ALL">("PENDING");
  const [requests, setRequests] = useState<NameRequestRow[]>([]);
  const search=query.trim().toLowerCase();
  const visible=requests.filter(r=>[r.employee_code,r.old_name,r.requested_name].some(field=>field.toLowerCase().includes(search)));
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [rejectingReq, setRejectingReq] = useState<NameRequestRow | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [approving, setApproving] = useState<NameRequestRow["id"] | null>(null);
  const [processing, setProcessing] = useState(false);
  const rejectDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const d = rejectDialogRef.current;
    if (!d) return;
    if (rejectingReq) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [rejectingReq]);

  const {loading, error: loadError, reload: fetchRequests} = useRemote(useCallback(async (signal: AbortSignal, read: import("@/lib/view-cache").ReadView) => {
      const res = await read(`/api/v1/admin/name-requests?status=${statusFilter}`, 30000);
      if (!res.ok) throw new Error(String(res.status));
      {
        const data = await res.json();
        signal.throwIfAborted();
        setRequests(data.requests || []);
      }
  }, [statusFilter]), 0, "names");

  async function handleApprove(r: NameRequestRow) {
    setNotice(null);
    setApproving(r.id);
    setProcessing(true);
    try {
      const res = await fetch(`/api/v1/admin/name-requests/${r.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error || "Gagal menyetujui." });
        return;
      }
      setNotice({ type: "success", text: data.message });
      await fetchRequests();
    } catch {
      setNotice({type:"error",text:"Periksa koneksi sebelum mencoba lagi."});
    } finally {
      setApproving(null);
      setProcessing(false);
    }
  }

  async function handleConfirmReject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectingReq) return;
    setNotice(null);
    setProcessing(true);
    try {
      const res = await fetch(
        `/api/v1/admin/name-requests/${rejectingReq.id}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "REJECT",
            admin_note: rejectNote.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error || "Gagal menolak." });
        return;
      }
      setNotice({ type: "success", text: data.message });
      setRejectingReq(null);
      setRejectNote("");
      fetchRequests();
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="records workflow space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-emerald-600" />
            Konfirmasi Pengajuan Nama
          </h1>
          <p className="text-sm text-slate-500">
            Setujui (ACC) atau tolak permintaan perubahan nama dari aplikasi
            mobile
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1">
          <button
            type="button"
            onClick={() => setStatusFilter("PENDING")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              statusFilter === "PENDING"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Menunggu ACC
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              statusFilter === "ALL"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Semua Riwayat
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span className="font-medium">{notice.text}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="flex items-center gap-3 p-4 flex-wrap">
          <input type="search" aria-label="Cari pengajuan nama" placeholder="Cari ID, nama lama, atau nama baru" className="ui-input max-w-sm" value={query} onChange={e=>setQuery(e.target.value)}/>
          <span className="work-tag">{visible.length} pengajuan</span>
        </div>
        <div tabIndex={0} role="region" aria-label="Daftar pengajuan nama" className="table-wrapper">
          <table className="responsive-table text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Akun</th>
                <th scope="col" className="px-4 py-3">Nama Lama</th>
                <th scope="col" className="px-4 py-3">Nama Diajukan</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadError ? (<tr><td colSpan={5} className="p-4"><Problem text={loadError} retry={fetchRequests} /></td></tr>) : loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    <Skeleton label="Memuat pengajuan perubahan nama..." />
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    {search?"Tidak ada pengajuan yang cocok.":"Tidak ada pengajuan perubahan nama."}
                  </td>
                </tr>
              ) : (
                visible.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <th scope="row" className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">
                        {r.employee_code}
                      </div>
                      <div className="text-xs text-slate-500">{r.role_label}</div>
                    </th>
                    <td data-label="Nama Lama" className="px-4 py-3 text-slate-600">
                      {r.old_name}
                    </td>
                    <td data-label="Nama Diajukan" className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {r.requested_name}
                      </div>
                      {r.reason && (
                        <div className="text-xs text-slate-500 italic">
                          Alasan: {r.reason}
                        </div>
                      )}
                    </td>
                    <td data-label="Status" className="px-4 py-3">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${
                          r.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "REJECTED"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {r.status === "APPROVED"
                          ? "Disetujui"
                          : r.status === "REJECTED"
                            ? "Ditolak"
                            : "Menunggu"}
                      </span>
                      {r.admin_note && (
                        <div className="text-xs text-slate-500 mt-1">
                          Catatan: {r.admin_note}
                        </div>
                      )}
                    </td>
                    <td data-label="Aksi" className="px-4 py-3 text-right whitespace-nowrap">
                      {r.status === "PENDING" ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => handleApprove(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {approving === r.id ? <Pending>Menyetujui…</Pending> : "ACC"}
                          </button>
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => setRejectingReq(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            <XIcon className="w-3.5 h-3.5" />
                            Tolak
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Oleh {r.reviewed_by || "-"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reject Reason Modal */}
      <dialog
        ref={rejectDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setRejectingReq(null)}
        className="photo-dialog m-auto rounded-2xl max-w-md w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {rejectingReq && (
          <form onSubmit={handleConfirmReject}>
            <div className="p-5 space-y-3">
              <h2 className="font-bold text-base text-slate-900">
                Tolak Pengajuan Perubahan Nama?
              </h2>
              <p className="text-xs text-slate-600">
                Pengajuan <strong>{rejectingReq.employee_code}</strong> ke{" "}
                <strong>{rejectingReq.requested_name}</strong> akan ditolak dan
                notifikasi dikirim ke aplikasi mobile.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Alasan Penolakan (Opsional)
                </label>
                <input
                  type="text"
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="Contoh: Gunakan nama lengkap sesuai KTP"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingReq(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {processing ? <Pending>Menolak…</Pending> : "Tolak Pengajuan"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
