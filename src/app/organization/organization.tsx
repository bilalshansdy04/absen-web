"use client";
import { ask } from "@/components/Feedback";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pending, ActionButton, EmptyState, WorkerSelect } from "@/components/Feedback";

const labels = {branch:"Cabang", division:"Divisi", team:"Tim", position:"Jabatan"} as const;
export type UnitKind = keyof typeof labels;
type Unit = {id:string; name:string; kind:UnitKind; parent:string};
type Worker = {id:string; label:string; unit:string; position:string};

export function Organization({units, workers}: {units:Unit[];workers:Worker[]}) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [kind, setKind] = useState<UnitKind>("branch");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Unit | null>(null);
  const [busy, setBusy] = useState("");
  const [workerId, setWorkerId] = useState("");
  const selectedWorker = workers.find(worker => worker.id===workerId);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const organization = units.filter(item=>item.kind!=="position");
  const positions = units.filter(item=>item.kind==="position");
  const lookup = new Map(units.map(unit=>[unit.id,unit]));
  const parentKind = kind==="team" ? "division" : kind==="division" ? "branch" : null;
  const blocked = !!busy || refreshing;

  function path(unit:Unit):string {
    const parent = lookup.get(unit.parent);
    return parent ? path(parent)+" / "+unit.name : unit.name;
  }
  async function save(data:Record<string,unknown>) {
    if (blocked) return false;
    setBusy(data.action==="remove"?"remove:"+data.id:String(data.action));
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/v1/admin/organization", {
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(result.error || "Perubahan gagal disimpan.");
        return false;
      }
      setNotice("Struktur organisasi diperbarui.");
      refresh(()=>router.refresh());
      return true;
    } catch {
      setError("Perubahan gagal dikonfirmasi. Periksa koneksi.");
      return false;
    } finally {
      setBusy("");
    }
  }

  return <section className="records workflow space-y-5">
    {refreshing && <span className="ui-progress" role="progressbar" aria-label="Memperbarui data"/>}
    <header><h1>Organisasi</h1><p>Kelola cabang, divisi, tim, dan jabatan karyawan.</p></header>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <form className="work-card space-y-4" onSubmit={async e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (await save(editing ? {action:"rename",id:editing.id,name} :
          {action:"create",kind,name,parent:data.get("parent")})) {
          setName("");
          setEditing(null);
        }
      }}>
        <h2 className="font-semibold text-lg">{editing?"Ubah nama":"Tambah bagian organisasi"}</h2>
        <fieldset disabled={blocked} className="grid gap-3">
          {!editing && <>
            <label>Jenis<select className="ui-input bg-white mt-1" value={kind}
              onChange={e=>setKind(e.target.value as UnitKind)}>
              {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select></label>
            {parentKind && <label>Induk<select key={parentKind} className="ui-input bg-white mt-1" name="parent" required defaultValue="">
              <option value="">Pilih {labels[parentKind].toLowerCase()}</option>
              {units.filter(unit=>unit.kind===parentKind).map(unit=><option key={unit.id} value={unit.id}>{path(unit)}</option>)}
            </select></label>}
          </>}
          <label>Nama<input id="organization-name" className="ui-input bg-white mt-1" required maxLength={80}
            value={name} onChange={e=>setName(e.target.value)}/></label>
          <div className="flex gap-2 flex-wrap">
            <ActionButton className="ui-button ui-primary" pending={busy==="create"||busy==="rename"} label="Menyimpan…">Simpan</ActionButton>
            {editing&&<button type="button" className="ui-button" onClick={()=>{setEditing(null);setName("");}}>Batal</button>}
          </div>
        </fieldset>
      </form>
      <form className="work-card space-y-4" onSubmit={e=>{
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        void save({action:"assign",id:data.get("user"),unit:data.get("unit"),position:data.get("position")});
      }}>
        <h2 className="font-semibold text-lg">Tempatkan karyawan</h2>
        <fieldset disabled={blocked || !workers.length} className="grid gap-3">
          <WorkerSelect workers={workers} onSelect={setWorkerId}/>
          <label>Unit<select key={workerId} className="ui-input bg-white mt-1" name="unit" defaultValue={selectedWorker?.unit??""}>
            <option value="">Tanpa unit</option>
            {organization.map(unit=><option value={unit.id} key={unit.id}>{path(unit)}</option>)}
          </select></label>
          <label>Jabatan<select key={workerId+"-position"} className="ui-input bg-white mt-1" name="position" defaultValue={selectedWorker?.position??""}>
            <option value="">Tanpa jabatan</option>
            {positions.map(unit=><option value={unit.id} key={unit.id}>{unit.name}</option>)}
          </select></label>
          <div><ActionButton className="ui-button ui-primary" pending={busy==="assign"} disabled={!selectedWorker} label="Menyimpan…">Simpan penempatan</ActionButton></div>
        </fieldset>
      </form>
    </div>
    <section className="work-card space-y-3">
      <h2 className="font-semibold text-lg">Struktur dan jabatan</h2>
      {!units.length && <EmptyState>Belum ada bagian organisasi.</EmptyState>}
      {[...units].sort((a,b)=>path(a).localeCompare(path(b),"id")).map(unit=>
        <div className="flex items-center flex-wrap gap-2 border-t border-slate-200 py-2" key={unit.id}>
          <div className="mr-auto"><span className="work-tag">{labels[unit.kind]}</span><p className="mt-1 font-medium">{path(unit)}</p></div>
          <button type="button" disabled={blocked} className="ui-button" onClick={()=>{setEditing(unit);setName(unit.name);document.getElementById("organization-name")?.focus();}}>Ubah nama</button>
          <button type="button" disabled={blocked} className="ui-button text-red-700" onClick={async()=>{
            if (await ask("Hapus dari organisasi?",unit.name+" akan dihapus dari struktur organisasi.","Hapus",true)) void save({action:"remove",id:unit.id});
          }}>{busy==="remove:"+unit.id?<Pending>Menghapus…</Pending>:"Hapus"}</button>
        </div>
      )}
    </section>
    <section className="work-card space-y-3">
      <h2 className="font-semibold text-lg">Penempatan karyawan</h2>
      {!workers.some(worker=>worker.unit||worker.position) && <EmptyState>Belum ada penempatan.</EmptyState>}
      {workers.filter(worker=>worker.unit||worker.position).map(worker=>{
        const unit = lookup.get(worker.unit);
        return <div key={worker.id} className="border-t border-slate-200 py-2">
          <p className="font-medium">{worker.label}</p>
          <p className="text-slate-600">{unit?path(unit):"Tanpa unit"} · {lookup.get(worker.position)?.name??"Tanpa jabatan"}</p>
        </div>;
      })}
    </section>
  </section>;
}
