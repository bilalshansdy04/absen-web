"use client";
import { Pending } from "@/components/Feedback";
import { Skeleton, Problem, useRemote, Photo } from "./Feedback";

import { useEffect, useState, useCallback, useRef } from "react";
import { Range, Timeline, printReport, Pager, Avatar } from "./RecordTools";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  Download,
  Search,
  Users,
  CheckCircle2,
  Clock,
  LogOut as LogOutIcon,
  Image as ImageIcon,
  Eye,
  Trash2,
  MapPin,
  X,
} from "lucide-react";

interface AttendanceLog {
  id: string;
  user_id: string;
  employee_code: string;
  full_name: string;
  attendance_date: string;
  check_in_at: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_address: string | null;
  check_in_tg_file_id: string | null;
  check_out_at: string | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_address: string | null;
  check_out_tg_file_id: string | null;
}

interface Metrics {
  total_active_members: number;
  checked_in_today: number;
  not_checked_in_today: number;
  checked_out_today: number;
}

function formatWibTime(iso: string | null): string {
  if (!iso) return "-";
  const match = iso.match(/T(\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]} WIB` : iso;
}

function computeDurationLabel(inIso: string | null, outIso: string | null): string {
  if (!inIso || !outIso) return "Belum pulang";
  const diffMs = new Date(outIso).getTime() - new Date(inIso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "-";
  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return `${mins} menit`;
  return `${Math.floor(mins / 60)} jam ${mins % 60} menit`;
}

export function LogsClient({
  defaultDate,
  userRole = "web_admin", initialStart=defaultDate, initialEnd=defaultDate,
}: {
  defaultDate: string; initialStart?: string; initialEnd?: string;
  userRole?: string;
}) {
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(initialEnd);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total,setTotal]=useState(0);
  const [progress,setProgress]=useState("");
  const [exportError,setExportError]=useState("");
  const [totalPages, setTotalPages] = useState(1);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    total_active_members: 0,
    checked_in_today: 0,
    not_checked_in_today: 0,
    checked_out_today: 0,
  });

  const [previewPhoto, setPreviewPhoto] = useState<{
    fileId: string;
    title: string;
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const [detailLog, setDetailLog] = useState<AttendanceLog | null>(null);
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);

  const [deletingLog, setDeletingLog] = useState<AttendanceLog | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (previewPhoto) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [previewPhoto]);

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (detailLog) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [detailLog]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deletingLog) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [deletingLog]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const handleClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isDialogContent) dialog.close();
      };
      dialog.addEventListener("click", handleClick);
      return () => dialog.removeEventListener("click", handleClick);
    }
  }, []);

  const {loading, error: loadError, reload: fetchLogs} = useRemote(useCallback(async (signal: AbortSignal) => {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        page: String(page),
        limit: "50",
      });
      if (search.trim()) params.set("q", search.trim());

      const res = await fetch(`/api/v1/admin/logs?${params.toString()}`, {signal});
      if (!res.ok) throw new Error(String(res.status));
      {
        const data = await res.json();
        signal.throwIfAborted();
        setTotal(data.pagination.total_rows);
        if(page>data.pagination.total_pages) setPage(data.pagination.total_pages);
        setLogs(data.logs || []);
        if (data.metrics) setMetrics(data.metrics);
        setTotalPages(data.pagination?.total_pages || 1);
      }
  }, [startDate, endDate, page, search]), 220);

  async function handleConfirmDeleteLog() {
    if (!deletingLog) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/v1/admin/logs/${deletingLog.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      if (res.ok) {
        setDeletingLog(null);
        setDeleteReason("");
        fetchLogs();
      }
    } finally {
      setDeleting(false);
    }
  }

  async function exportData(format: "xlsx" | "csv" | "pdf") {
    if(progress) return;
    setExportError("");
    try {
    const all:AttendanceLog[]=[];
    for(let i=1;i<=totalPages;i++){
      setProgress("Menyiapkan halaman "+i+" / "+totalPages+"…");
      const params=new URLSearchParams({start_date:startDate,end_date:endDate,q:search.trim(),page:String(i),limit:"50"});
      const response=await fetch("/api/v1/admin/logs?"+params,{signal:AbortSignal.timeout(30000)});
      if(!response.ok) throw new Error();
      const batch=await response.json();
      if(batch.pagination.total_rows!==total) throw new Error();
      all.push(...batch.logs);
    }
    if(!all.length || all.length!==total || new Set(all.map(row=>row.id)).size!==total) throw new Error();
    const rows = all.map((l) => ({
      Tanggal: l.attendance_date,
      "ID Karyawan": l.employee_code,
      "Nama Lengkap": l.full_name,
      "Check-In": formatWibTime(l.check_in_at),
      "Lokasi Check-In": l.check_in_address || "-",
      "Check-Out": formatWibTime(l.check_out_at),
      "Lokasi Check-Out": l.check_out_address || "-",
      Durasi: computeDurationLabel(l.check_in_at, l.check_out_at),
    }));
    if(format==="pdf") return printReport("Presensi · "+startDate+" – "+endDate+" WIB",rows);
    const worksheet = XLSX.utils.json_to_sheet(format==="csv" ? rows.map(row=>Object.fromEntries(
      Object.entries(row).map(([key,value])=>[key,/^[\s]*[=+@-]/.test(value) ? "'"+value : value])
    )) : rows);
    worksheet["!cols"]=[14,18,28,16,42,16,42,22].map(wch=>({wch}));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Presensi");
    XLSX.writeFile(
      workbook,
      `presensi_${startDate}_sd_${endDate}.${format}`,
      { bookType: format }
    );
    } catch {setExportError("Laporan belum dibuat. Periksa koneksi dan muat ulang jika data berubah.");}
    finally {setProgress("");}
  }

  return (
    <div className="records space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Pemantauan Kehadiran
          </h1>
          <p className="text-sm text-slate-500">
            Ringkasan metrik hari ini dan log presensi lapangan (WIB)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userRole === "sys_custodian" && (
            <Link
              href="/logs/deleted"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Histori Terhapus
            </Link>
          )}
          <button className="ui-button" disabled={!!progress || !!loadError || loading || logs.length === 0} title="Pilih Simpan sebagai PDF di dialog cetak" onClick={()=>exportData("pdf")}>Cetak / PDF</button>
          <button
            onClick={() => exportData("csv")}
            disabled={!!progress || !!loadError || loading || logs.length === 0}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Ekspor CSV
          </button>
          <button
            onClick={() => exportData("xlsx")}
            disabled={!!progress || !!loadError || loading || logs.length === 0}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Ekspor Excel
          </button>
        </div>
      </div>

      {progress && <Pending>{progress}</Pending>}
      {exportError && <Problem text={exportError} retry={fetchLogs}/>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Total Anggota Aktif</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {metrics.total_active_members}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 text-xs font-medium mb-2">
            <span>Sudah Check-In</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-emerald-700">
            {metrics.checked_in_today}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-amber-600 text-xs font-medium mb-2">
            <span>Belum Check-In</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-amber-700">
            {metrics.not_checked_in_today}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-sky-600 text-xs font-medium mb-2">
            <span>Sudah Check-Out</span>
            <LogOutIcon className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-sky-700">
            {metrics.checked_out_today}
          </div>
        </div>
      </div>

      <div className="record-filters">
        <Range today={defaultDate} start={startDate} end={endDate} change={(a,b)=>{setStartDate(a);setEndDate(b);setPage(1);}}/>
        <div className="flex-1 w-full">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Cari Nama / ID Karyawan
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Contoh: Budi atau MBR-001"
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="attendance-table-caption"
          className="table-wrapper"
        >
          <table className="responsive-table attendance-list text-sm text-left">
            <caption id="attendance-table-caption" className="sr-only">
              Daftar log kehadiran anggota lapangan
            </caption>
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Tanggal</th>
                <th scope="col" className="px-4 py-3">Karyawan</th>
                <th scope="col" className="px-4 py-3">Masuk</th>
                <th scope="col" className="px-4 py-3">Pulang</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadError ? (<tr><td colSpan={5} className="p-4"><Problem text={loadError} retry={fetchLogs} /></td></tr>) : loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    <Skeleton label="Memuat data kehadiran..." />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada log kehadiran pada rentang tanggal ini.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <th
                      scope="row"
                      className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap"
                    >
                      {log.attendance_date}
                      <span className="record-badge" data-done={!!log.check_out_at}>{log.check_out_at?"Selesai":"Belum pulang"}</span>
                    </th>
                    <td data-label="Karyawan" className="px-4 py-3">
                      <Link
                        href={`/users/${log.user_id}`}
                        className="font-semibold text-slate-900 hover:text-emerald-700 hover:underline"
                      >
                        <span className="person-name"><Avatar name={log.full_name}/>{log.full_name}</span>
                      </Link>
                      <div className="whitespace-nowrap text-xs text-slate-500">
                        {log.employee_code}
                      </div>
                    </td>
                    <td data-label="Masuk" className="px-4 py-3">
                      <div className="font-medium text-emerald-700">
                        {formatWibTime(log.check_in_at)}
                      </div>
                      <div className="text-xs text-slate-500 max-w-xs whitespace-normal break-words">
                        {log.check_in_address || "Lokasi tidak tercatat"}
                      </div>
                    {log.check_in_tg_file_id && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              fileId: log.check_in_tg_file_id!,
                              title: `Check-In • ${log.full_name} (${log.attendance_date})`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          Foto masuk
                        </button>
                      )}
                    </td>
                    <td data-label="Pulang" className="px-4 py-3">
                      <div className="font-medium text-orange-700">
                        {log.check_out_at ? formatWibTime(log.check_out_at) : "Belum pulang"}
                      </div>
                      <div className="text-xs text-slate-500 max-w-xs whitespace-normal break-words">
                        {log.check_out_address || "Lokasi tidak tercatat"}
                      </div>
                    {log.check_out_tg_file_id && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              fileId: log.check_out_tg_file_id!,
                              title: `Check-Out • ${log.full_name} (${log.attendance_date})`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-orange-50 text-orange-700 hover:bg-orange-100 text-xs font-medium cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          Foto pulang
                        </button>
                      )}
                    </td>
                    <td
                      data-label="Aksi"
                      className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap"
                    >
                      
                      
                      <button
                        type="button"
                        onClick={() => setDetailLog(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                      {userRole === "sys_custodian" && (
                        <details><summary>Lainnya</summary><button
                          type="button"
                          onClick={() => setDeletingLog(log)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button></details>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && !loadError && <Pager page={page} pages={totalPages} total={total} change={setPage}/>}
      </div>
      {/* Photo Modal */}
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="photo-dialog-title"
        onClose={() => setPreviewPhoto(null)}
        className="photo-dialog m-auto rounded-2xl max-w-lg w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {previewPhoto && (
          <div>
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2
                id="photo-dialog-title"
                className="font-semibold text-sm text-slate-900"
              >
                {previewPhoto.title}
              </h2>
              <button
                type="button"
                aria-label="Tutup pratinjau foto"
                onClick={() => setPreviewPhoto(null)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center p-2">
              <Photo
                src={`/api/v1/admin/photos/${encodeURIComponent(
                  previewPhoto.fileId
                )}`}
                alt={previewPhoto.title}
                className="max-h-[75vh] object-contain rounded"
              />
            </div>
          </div>
        )}
      </dialog>

      {/* Detail Absen Modal */}
      <dialog
        ref={detailDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setDetailLog(null)}
        className="photo-dialog m-auto rounded-2xl max-w-3xl w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {detailLog && (
          <div>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-base text-slate-900">
                  Detail Presensi • {detailLog.attendance_date}
                </h2>
                <p className="text-xs text-slate-500">
                  {detailLog.full_name} ({detailLog.employee_code}) • Durasi:{" "}
                  {computeDurationLabel(
                    detailLog.check_in_at,
                    detailLog.check_out_at
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailLog(null)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto"><Timeline entry={detailLog}/><div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-emerald-700">
                  Check-In • {formatWibTime(detailLog.check_in_at)}
                </div>
                <p className="text-xs text-slate-600">
                  {detailLog.check_in_address || "-"}
                </p>
                {detailLog.check_in_lat != null &&
                  detailLog.check_in_lng != null && (
                    <a
                      href={`https://maps.google.com/?q=${detailLog.check_in_lat},${detailLog.check_in_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Buka Maps ({detailLog.check_in_lat.toFixed(5)},{" "}
                      {detailLog.check_in_lng.toFixed(5)})
                    </a>
                  )}
                {detailLog.check_in_tg_file_id && (
                  <Photo
                    src={`/api/v1/admin/photos/${encodeURIComponent(
                      detailLog.check_in_tg_file_id
                    )}`}
                    alt="Foto Check-In"
                    className="w-full rounded-xl border border-slate-200 object-contain max-h-80 bg-slate-950"
                  />
                )}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-orange-700">
                  Check-Out • {formatWibTime(detailLog.check_out_at)}
                </div>
                <p className="text-xs text-slate-600">
                  {detailLog.check_out_address || "-"}
                </p>
                {detailLog.check_out_lat != null &&
                  detailLog.check_out_lng != null && (
                    <a
                      href={`https://maps.google.com/?q=${detailLog.check_out_lat},${detailLog.check_out_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Buka Maps ({detailLog.check_out_lat.toFixed(5)},{" "}
                      {detailLog.check_out_lng.toFixed(5)})
                    </a>
                  )}
                {detailLog.check_out_tg_file_id && (
                  <Photo
                    src={`/api/v1/admin/photos/${encodeURIComponent(
                      detailLog.check_out_tg_file_id
                    )}`}
                    alt="Foto Check-Out"
                    className="w-full rounded-xl border border-slate-200 object-contain max-h-80 bg-slate-950"
                  />
                )}
              </div></div>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Soft Delete Log Absen */}
      <dialog
        ref={deleteDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setDeletingLog(null)}
        className="photo-dialog m-auto rounded-2xl max-w-md w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {deletingLog && (
          <div>
            <div className="p-5 space-y-3">
              <h2 className="font-bold text-base text-slate-900">
                Hapus Log Presensi ({deletingLog.attendance_date})?
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Log milik <strong>{deletingLog.full_name}</strong> akan
                dipindahkan ke <strong>Histori Terhapus</strong> dan karyawan
                dianggap belum absen pada tanggal tersebut (bisa Check-In
                ulang).
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Alasan Penghapusan (Opsional)
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Contoh: Foto buram / salah lokasi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeletingLog(null);
                  setDeleteReason("");
                }}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteLog}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {deleting ? <Pending>Menghapus…</Pending> : "Ya, Hapus Log"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
