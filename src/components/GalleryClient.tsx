"use client";
import { EmptyState, Skeleton, Problem, useRemote, Photo } from "./Feedback";

import { useState, useCallback } from "react";
import { Range, Pager, Panel } from "./RecordTools";
import JSZip from "jszip";
import { Archive, Search, CheckSquare, Square } from "lucide-react";

interface PhotoItem {
  key: string;
  fileId: string;
  filename: string;
  type: "CHECK-IN" | "CHECK-OUT";
  employeeCode: string;
  fullName: string;
  date: string;
  time: string;
}

export function GalleryClient({ defaultDate }: { defaultDate: string }) {
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [search, setSearch] = useState("");
  const [page,setPage]=useState(1);
  const [total,setTotal]=useState(0);
  const [preview,setPreview]=useState<PhotoItem|null>(null);
  const [zipError,setZipError]=useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [zipping, setZipping] = useState(false);

  const {loading, error: loadError, reload: fetchPhotos} = useRemote(useCallback(async (signal: AbortSignal, read: import("@/lib/view-cache").ReadView) => {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        limit:"12",page:String(page),photos:"1",
      });
      if (search.trim()) params.set("q", search.trim());

      const res = await read(`/api/v1/admin/logs?${params.toString()}`, 30000);
      if (!res.ok) throw new Error(String(res.status));
      {
        const data = await res.json();
        signal.throwIfAborted();
        const items: PhotoItem[] = [];
        for (const l of data.logs || []) {
          if (l.check_in_tg_file_id) {
            items.push({
              key: `${l.id}-in`,
              fileId: l.check_in_tg_file_id,
              filename: `IN_${l.employee_code}_${l.attendance_date}.jpg`,
              type: "CHECK-IN",
              employeeCode: l.employee_code,
              fullName: l.full_name,
              date: l.attendance_date,
              time: l.check_in_at || "",
            });
          }
          if (l.check_out_tg_file_id) {
            items.push({
              key: `${l.id}-out`,
              fileId: l.check_out_tg_file_id,
              filename: `OUT_${l.employee_code}_${l.attendance_date}.jpg`,
              type: "CHECK-OUT",
              employeeCode: l.employee_code,
              fullName: l.full_name,
              date: l.attendance_date,
              time: l.check_out_at || "",
            });
          }
        }
        setTotal(data.pagination.total_rows);
        setPhotos(items);
        setSelected({});
      }
  }, [startDate, endDate, search, page]), 220, "attendance");

  const selectedItems = photos.filter((p) => selected[p.key]);
  const allSelected = photos.length > 0 && selectedItems.length === photos.length;

  function toggleAll() {
    if (allSelected) {
      setSelected({});
    } else {
      const next: Record<string, boolean> = {};
      for (const p of photos) next[p.key] = true;
      setSelected(next);
    }
  }

  async function handleDownloadZip() {
    const targets = selectedItems.length > 0 ? selectedItems : photos;
    if (targets.length === 0) return;

    setZipping(true);
    setZipError("");
    try {
      const zip = new JSZip();
      await Promise.all(
        targets.map(async (item) => {
          const res = await fetch(
            `/api/v1/admin/photos/${encodeURIComponent(item.fileId)}`
          );
          if(!res.ok) throw new Error();
          {
            const blob = await res.blob();
            zip.file(item.filename, blob);
          }
        })
      );

      const content = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(content);
      const a = document.createElement("a");
      a.href = url;
      a.download = `foto_presensi_${startDate}_sd_${endDate}.zip`;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch {setZipError("ZIP gagal dibuat. Pastikan semua foto dapat dibuka lalu coba lagi.");
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="records space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Galeri Foto Absensi
          </h1>
          <p className="text-sm text-slate-500">
            Pilih foto pada halaman ini untuk mengunduh ZIP. Buka detail untuk membandingkan foto masuk dan pulang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={toggleAll}
            disabled={!!loadError || loading || photos.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            {allSelected ? (
              <CheckSquare className="w-4 h-4 text-emerald-600" />
            ) : (
              <Square className="w-4 h-4" />
            )}
            {allSelected ? "Batal Pilih" : "Pilih Semua"}
          </button>
          <button
            onClick={handleDownloadZip}
            disabled={!!loadError || loading || photos.length === 0 || zipping}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Archive className="w-4 h-4" />
            {zipping
              ? "Mengompres ZIP..."
              : `Unduh ${selectedItems.length > 0 ? selectedItems.length : photos.length} Foto (.zip)`}
          </button>
        </div>
      </div>

      {zipError && <Problem text={zipError}/>}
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
              onChange={(e) => {setSearch(e.target.value);setPage(1);}}
              placeholder="Contoh: Budi atau MBR-001"
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
            />
          </div>
        </div>
      </div>

      {loadError ? (<Problem text={loadError} retry={fetchPhotos} />) : loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400 text-sm">
          <Skeleton label="Memuat galeri foto..." />
        </div>
      ) : photos.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400 text-sm">
          <EmptyState>Tidak ada foto presensi pada rentang tanggal ini.</EmptyState>
        </div>
      ) : (
        <div className="photo-grid">
          {photos.map((item) => {
            const isChecked = !!selected[item.key];
            return (
              <div
                key={item.key}
                className={`bg-white rounded-xl border overflow-hidden cursor-pointer transition ${
                  isChecked
                    ? "border-emerald-500 ring-2 ring-emerald-200"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="aspect-[3/4] bg-slate-900 relative">
                  <button className="absolute inset-0 z-[1] focus-visible:outline-offset-[-4px]" onClick={()=>setPreview(item)} aria-label={"Lihat foto "+item.filename}/>
                  <input aria-label={"Pilih "+item.filename} className="absolute top-3 right-3 z-[2] size-5" type="checkbox" checked={isChecked} onChange={()=>setSelected(prev=>({...prev,[item.key]:!prev[item.key]}))}/>
                  <Photo
                    src={`/api/v1/admin/photos/${encodeURIComponent(
                      item.fileId
                    )}`}
                    alt={item.filename}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span
                    className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold text-white ${
                      item.type === "CHECK-IN"
                        ? "bg-emerald-600"
                        : "bg-orange-500"
                    }`}
                  >
                    {item.type}
                  </span>
                </div>
                <div className="p-3">
                  <div className="font-semibold text-sm text-slate-900 truncate">
                    {item.fullName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {item.employeeCode} • {item.date}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!loading && !loadError && <Pager page={page} pages={Math.max(1,Math.ceil(total/12))} total={total} change={setPage}/>}
      {preview && <Panel title={preview.fullName+" · "+preview.date} close={()=>setPreview(null)}>
        <div className="grid gap-4 sm:grid-cols-2">
          {["CHECK-IN","CHECK-OUT"].map(type=>{
            const p=photos.find(i=>i.date===preview.date && i.employeeCode===preview.employeeCode && i.type===type);
            return <div key={type}><h3 className="mb-3 font-semibold">{type==="CHECK-IN"?"Masuk":"Pulang"} · {p?.time.slice(11,16) || "—"}</h3>
              {p?<Photo src={"/api/v1/admin/photos/"+encodeURIComponent(p.fileId)} alt={p.filename} className="w-full max-h-[70vh] object-contain rounded-xl"/>:<p>Foto belum tersedia.</p>}</div>;
          })}
        </div>
      </Panel>}
    </div>
  );
}
