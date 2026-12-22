"use client";
import { ask } from "@/components/Feedback";
import { Avatar, Pager } from "@/components/RecordTools";
import { Pending, Problem, notify } from "@/components/Feedback";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type Person = { id: string; name: string; code: string; coordinator: string; lead: boolean };
const field = "min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm";

export function Roster({ people }: { people: Person[] }) {
  const router = useRouter();
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("*");
  const [page,setPage] = useState(1);
  const [picked,setPicked] = useState<string[]>([]);
  const [target,setTarget] = useState("*");
  const [refreshing,refresh]=useTransition();
  const [savingId,setSavingId]=useState("");
  const [progress,setProgress] = useState("");
  const [error,setError] = useState("");
  const leads=people.filter(p=>p.lead);
  const members=people.filter(p=>!p.lead);
  const visible=members.filter(p=>(filter==="*" || filter===p.coordinator)
    && (p.name+" "+p.code).toLowerCase().includes(query.trim().toLowerCase()));
  const pages=Math.max(1,Math.ceil(visible.length/12));
  const current=Math.min(page,pages);
  const rows=visible.slice((current-1)*12,current*12);
  const selected=rows.filter(p=>picked.includes(p.id));
  function reset() { setPicked([]);setTarget("*");setError(""); }
  async function apply(list:Person[], coordinator:string) {
    const changes=list.filter(m=>m.coordinator!==coordinator);
    if(!changes.length || progress || coordinator==="*") return;
    const label=leads.find(l=>l.id===coordinator)?.name ?? "Tanpa koordinator";
    const members = changes.length === 1 ? changes[0].name : changes.length+" anggota";
    if(!await ask(coordinator?"Tetapkan koordinator?":"Lepas koordinator?",
      <div className="space-y-4">
        <p>{coordinator?"Periksa penugasan sebelum menyimpan.":"Anggota berikut tidak lagi memiliki koordinator."}</p>
        <dl className="divide-y divide-slate-200 rounded-2xl bg-slate-50 px-4">
          <div className="py-3"><dt className="text-xs">Anggota</dt>
            <dd className="font-semibold text-slate-900">{members}</dd>
          </div>
          <div className="py-3"><dt className="text-xs">Koordinator setelah disimpan</dt>
            <dd className="mt-2 flex items-center gap-3 font-semibold text-slate-900">
              {coordinator && <Avatar name={label}/>}{label}
            </dd>
          </div>
        </dl>
      </div>,
      coordinator?"Tetapkan":"Lepas",!coordinator)) return;
    setError("");
    setSavingId(picked.length?"":changes[0].id);
    const failed:Person[]=[];
    try {
      for(const [i,person] of changes.entries()){
        setProgress("Menyimpan "+(i+1)+" / "+changes.length+"…");
        try {
          const res=await fetch("/api/v1/admin/team",{method:"PUT",headers:{"Content-Type":"application/json"},
            signal:AbortSignal.timeout(15000),body:JSON.stringify({member:person.id,previous:person.coordinator,coordinator})});
          if(!res.ok) failed.push(person);
        } catch { failed.push(person); }
      }
      if(failed.length) setError("Belum terkonfirmasi untuk "+failed.map(m=>m.name+" ("+m.code+")").join(", ")+". Periksa penugasan lalu coba lagi.");
      if(changes.length>failed.length) notify((changes.length-failed.length)+" penugasan tersimpan.");
      setPicked(failed.map(m=>m.id));
      refresh(()=>router.refresh());
    } finally { setProgress(""); }
  }
  return <div className="records space-y-5">
    <header><h1>Kelola Tim</h1><p className="mt-1 text-sm text-slate-600">Tentukan siapa yang dapat memantau kehadiran setiap anggota di aplikasi mobile.</p></header>
    <div className="record-stats">
      <div>Anggota aktif<strong>{members.length}</strong></div>
      <div>Koordinator aktif<strong>{leads.length}</strong></div>
      <div>Tanpa koordinator<strong>{members.filter(m=>!m.coordinator).length}</strong></div>
    </div>
    {!leads.length && <p>Belum ada koordinator aktif. Di Manajemen Akun, pilih Edit pada akun yang dituju, lalu ubah Jenis akun menjadi Koordinator Tim. Role akses saja tidak menambahkan koordinator.</p>}
    {refreshing && <Pending>Memperbarui tim…</Pending>}
    <fieldset disabled={!!progress || refreshing} className="min-w-0 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <input type="search" className={field} placeholder="Cari nama atau ID anggota" aria-label="Cari anggota"
          value={query} onChange={e=>{reset();setPage(1);setQuery(e.target.value);}}/>
        <select className={field} aria-label="Filter koordinator" value={filter} onChange={e=>{reset();setPage(1);setFilter(e.target.value);}}>
          <option value="*">Semua anggota</option><option value="">Tanpa koordinator</option>
          {leads.map(l=><option key={l.id} value={l.id}>{l.name} · {l.code} ({members.filter(m=>m.coordinator===l.id).length})</option>)}
        </select>
      </div>
      {error && <Problem text={error}/>}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="record-tools">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" disabled={!rows.length} checked={!!rows.length && selected.length===rows.length}
              onChange={e=>setPicked(e.target.checked?rows.map(m=>m.id):[])}/>
            {selected.length ? selected.length+" dipilih":"Pilih halaman ini"}
          </label>
          <select aria-label="Koordinator baru" className={field+" max-w-full"} value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="*">Pilih koordinator baru</option><option value="">Tanpa koordinator</option>
            {leads.map(l=><option key={l.id} value={l.id}>{l.name} · {l.code}</option>)}
          </select>
          <button className="ui-button ui-primary" disabled={target==="*" || !selected.some(m=>m.coordinator!==target)}
            onClick={()=>apply(selected,target)}>{progress&&!savingId?<Pending>{progress}</Pending>:"Terapkan"}</button>
        </div>
        <ul className="divide-y divide-slate-100">
          {rows.map(m=><li key={m.id} className="team-row">
            <label className="person-name"><input type="checkbox" checked={picked.includes(m.id)}
              onChange={e=>setPicked(e.target.checked?[...picked,m.id]:picked.filter(id=>id!==m.id))}/>
              <Avatar name={m.name}/><span>{m.name}<small className="block text-slate-500">{m.code}</small></span>
            </label>
            <form className="flex min-w-0 gap-2" key={m.coordinator} onSubmit={e=>{e.preventDefault();void apply([m],String(new FormData(e.currentTarget).get("lead")));}}>
              <select className={field+" flex-1"} aria-label={"Koordinator untuk "+m.name} name="lead" defaultValue={m.coordinator}>
                <option value="">Tanpa koordinator</option>
                {m.coordinator&&!leads.some(l=>l.id===m.coordinator)&&<option disabled value={m.coordinator}>Koordinator tidak aktif</option>}
                {leads.map(l=><option key={l.id} value={l.id}>{l.name} · {l.code}</option>)}
              </select>
              <button className="ui-button" disabled={!!selected.length}>{savingId===m.id && progress?<Pending>Menyimpan…</Pending>:"Simpan"}</button>
            </form>
          </li>)}
          {!rows.length && <li className="p-6 text-center text-sm">Tidak ada anggota yang cocok.</li>}
        </ul>
        <Pager page={current} pages={pages} total={visible.length} change={n=>{reset();setPage(n);}}/>
      </div>
    </fieldset>
  </div>;
}
