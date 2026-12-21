"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActionButton, EmptyState, WorkerSelect } from "@/components/Feedback";
import { mobilePermissions, permissionLabels, type MobilePermission, teamScopeLabels, type TeamScope } from "@/lib/mobile-role-options";

type Policy = {radius:number|null;hours:number|null};
type Role = {id:string; name:string; permissions:MobilePermission[];teamScope:TeamScope;policy:Policy};
type Worker = {id:string; label:string; policy:Policy; primary:string; additional:string[];
  overrides:{permission:string; allowed:boolean; expiry:string|null; reason:string}[]};

type Audit = {id:string;actor:string;action:string;target:string;details:string;date:string};
const auditActions:Record<string,string> = {
  create:"Buat role",edit:"Edit role",assign:"Tetapkan role",policy:"Ubah kebijakan",
  override:"Ubah pengecualian",archive:"Arsipkan role",bulkAssign:"Penetapan role massal",
};
type Preview = {permissions:MobilePermission[];geofence:{radius:number}|null;offline:{hours:number}|null};

export function MobileRoles({roles,workers,audit}:{roles:Role[];workers:Worker[];audit:Audit[]}) {
  const router = useRouter();
  const [refreshing,refresh] = useTransition();
  const [editing,setEditing] = useState("");
  const [name,setName] = useState("");
  const [teamScope,setTeamScope] = useState<TeamScope>("team");
  const [permissions,setPermissions] = useState<MobilePermission[]>([]);
  const [selectedIds,setSelectedIds] = useState<string[]>([]);
  const [workerId,setWorkerId] = useState("");
  const [primary,setPrimary] = useState("");
  const [additional,setAdditional] = useState<string[]>([]);
  const [action,setAction] = useState("");
  const [message,setMessage] = useState("");
  const [preview,setPreview] = useState<Preview|null>(null);
  const [error,setError] = useState("");
  const worker = workers.find(item=>item.id===workerId);
  const editedRole = roles.find(item=>item.id===editing);
  const busy = !!action || refreshing;

  function edit(role?:Role, clone=false) {
    setEditing(clone?"":role?.id??"");
    setName(role ? (clone?("Salinan "+role.name).slice(0,60):role.name):"");
    setPermissions(role?.permissions??[]);
    setTeamScope(role?.teamScope??"team");
    document.getElementById("mobile-role-name")?.focus();
  }

  async function save(body:Record<string,unknown>) {
    if (busy) return false;
    setAction(String(body.action));
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/v1/admin/mobile-roles",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error||"Perubahan gagal disimpan.");
        return false;
      }
      setPreview(null);
      setMessage("Perubahan disimpan.");
      refresh(()=>router.refresh());
      return true;
    } catch {
      setError("Perubahan gagal dikonfirmasi. Periksa koneksi.");
      return false;
    } finally {
      setAction("");
    }
  }

  return <section className="records workflow space-y-5">
    <header><h1>Role Mobile</h1><p>Tentukan fitur yang tersedia pada akun karyawan saat fitur tersebut aktif secara global.</p></header>
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <form className="work-card" onSubmit={async e=>{
        e.preventDefault();
        if (await save({action:editing?"edit":"create",id:editing,name,permissions,teamScope})) edit();
      }}>
        <h2 className="text-lg font-semibold mb-4">{editing?"Edit role":"Buat role"}</h2>
        <fieldset disabled={busy} className="grid gap-3">
          {!editing && <div className="flex flex-wrap gap-2">
            <button type="button" className="ui-button" onClick={()=>{
              setName("Karyawan");
              setPermissions(mobilePermissions.filter(key=>key!=="offline"&&key!=="teamView"));
            }}>Template Karyawan</button>
            <button type="button" className="ui-button" onClick={()=>{
              setName("Karyawan Lapangan");
              setPermissions(mobilePermissions.filter(key=>key!=="teamView"));
            }}>Template Lapangan</button>
          </div>}
          <label>Nama role<input id="mobile-role-name" className="ui-input bg-white mt-1"
            value={name} onChange={e=>setName(e.target.value)} required maxLength={60}/></label>
          {mobilePermissions.map(key=><label key={key} className="flex items-center gap-2 min-h-10">
            <input type="checkbox" checked={permissions.includes(key)} onChange={e=>
              setPermissions(current=>e.target.checked?[...current,key]:current.filter(p=>p!==key))}/>
            {permissionLabels[key]}
          </label>)}
          {permissions.includes("teamView")&&<label>Cakupan pemantauan
            <select className="ui-input bg-white mt-1" value={teamScope} onChange={e=>setTeamScope(e.target.value as TeamScope)}>
              {Object.entries(teamScopeLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </select>
          </label>}
          <div className="flex gap-2 flex-wrap">
            <ActionButton className="ui-button ui-primary" pending={action==="create"||action==="edit"} label="Menyimpan…">Simpan role</ActionButton>
            {editing&&<button type="button" className="ui-button" onClick={()=>edit()}>Batal</button>}
          </div>
        </fieldset>
      </form>
      <form className="work-card" onSubmit={e=>{
        e.preventDefault();
        void save({action:"assign",id:workerId,primary,additional:primary?additional:[]});
      }}>
        <h2 className="text-lg font-semibold mb-4">Tetapkan role karyawan</h2>
        <fieldset disabled={busy} className="grid gap-3">
          <WorkerSelect workers={workers} onSelect={id=>{
            const worker = workers.find(item=>item.id===id);
            setPreview(null);
            setWorkerId(id);
            setPrimary(worker?.primary??"");
            setAdditional(worker?.additional??[]);
          }}/>
          <label>Role utama<select className="ui-input bg-white mt-1" value={primary} onChange={e=>{
            setPrimary(e.target.value);
            setAdditional(current=>e.target.value?current.filter(id=>id!==e.target.value):[]);
          }}>
            <option value="">Akses bawaan</option>
            {roles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}
          </select></label>
          {primary && roles.some(role=>role.id!==primary) && <fieldset>
            <legend className="font-medium">Role tambahan</legend>
            {roles.filter(role=>role.id!==primary).map(role=><label className="flex items-center gap-2 min-h-10" key={role.id}>
              <input type="checkbox" checked={additional.includes(role.id)} onChange={e=>
                setAdditional(list=>e.target.checked?[...list,role.id]:list.filter(id=>id!==role.id))}/>
              {role.name}
            </label>)}
          </fieldset>}
          <button className="ui-button" type="button" disabled={!workerId||selectedIds.includes(workerId)||selectedIds.length>=100}
            onClick={()=>setSelectedIds(ids=>[...ids,workerId])}>Tambah ke pilihan massal</button>
          {!!selectedIds.length&&<div className="space-y-2">
            <p>{selectedIds.length} karyawan dipilih</p>
            <ul className="flex flex-wrap gap-2">
              {selectedIds.map(id=><li key={id}>
                <button className="ui-button" type="button" onClick={()=>setSelectedIds(values=>values.filter(value=>value!==id))}
                  aria-label={"Hapus dari pilihan: "+workers.find(item=>item.id===id)?.label}>
                  {workers.find(item=>item.id===id)?.label} ×
                </button>
              </li>)}
            </ul>
            <ActionButton type="button" className="ui-button" pending={action==="bulkAssign"} label="Menyimpan…"
              onClick={async()=>{
                if (!confirm("Terapkan role yang dipilih ke "+selectedIds.length+" karyawan?")) return;
                if (await save({action:"bulkAssign",ids:selectedIds,primary,additional:primary?additional:[]})) setSelectedIds([]);
              }}>Terapkan ke pilihan</ActionButton>
          </div>}
          <div><ActionButton className="ui-button ui-primary" disabled={!workerId}
            pending={action==="assign"} label="Menyimpan…">Simpan penetapan</ActionButton></div>
        </fieldset>
      </form>
    </div>
    {worker&&<section className="work-card space-y-3">
      <h2 className="font-semibold text-lg">Akses efektif {worker.label}</h2>
      <ActionButton type="button" className="ui-button" disabled={busy} pending={action==="preview"} label="Memeriksa…"
        onClick={async()=>{
          setAction("preview");
          setError("");
          try {
            const response=await fetch("/api/v1/admin/mobile-roles?"+new URLSearchParams({user:worker.id}));
            if (!response.ok) throw new Error();
            setPreview(await response.json());
          } catch {
            setError("Akses efektif gagal dimuat.");
          } finally {
            setAction("");
          }
        }}>Lihat akses efektif</ActionButton>
      {preview&&<div className="space-y-2" aria-live="polite">
        <ul className="grid gap-2 sm:grid-cols-2">
          {mobilePermissions.map(key=><li key={key}>{permissionLabels[key]} · <strong>{preview.permissions.includes(key)?"Aktif":"Nonaktif"}</strong></li>)}
        </ul>
        {preview.geofence&&<p>Radius berlaku {preview.geofence.radius} meter.</p>}
        {preview.offline&&<p>Usia antrean maksimum {preview.offline.hours} jam.</p>}
      </div>}
    </section>}
    {editedRole&&<PolicyForm key={editedRole.id} title={"Kebijakan role "+editedRole.name} policy={editedRole.policy}
      busy={busy} saving={action==="policy"} onSave={values=>void save({action:"policy",target:"role",id:editedRole.id,...values})}/>}
    {worker&&<PolicyForm key={worker.id} title={"Kebijakan akun "+worker.label} policy={worker.policy}
      busy={busy} saving={action==="policy"} onSave={values=>void save({action:"policy",target:"account",id:worker.id,...values})}/>}
    {worker&&<section className="work-card space-y-3">
      <h2 className="font-semibold text-lg">Pengecualian akses</h2>
      <p>{worker.label}</p>
      <form onSubmit={e=>{
        e.preventDefault();
        void save({action:"override",id:worker.id,...Object.fromEntries(new FormData(e.currentTarget))});
      }}>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <label>Hak akses<select className="ui-input bg-white mt-1" name="permission">
            {mobilePermissions.map(key=><option key={key} value={key}>{permissionLabels[key]}</option>)}
          </select></label>
          <label>Aturan<select className="ui-input bg-white mt-1" name="rule">
            <option value="inherit">Ikuti role</option>
            <option value="allow">Izinkan</option>
            <option value="deny">Tolak</option>
          </select></label>
          <label>Berakhir (WIB, opsional)<input type="datetime-local" className="ui-input bg-white mt-1" name="expiry"/></label>
          <label>Alasan<input className="ui-input bg-white mt-1" maxLength={200} name="reason"/></label>
          <div><ActionButton className="ui-button ui-primary" pending={action==="override"} label="Menyimpan…">Simpan pengecualian</ActionButton></div>
        </fieldset>
      </form>
      {worker.overrides.map(rule=><div key={rule.permission} className="border-t border-slate-200 py-2">
        <p className="font-medium">{permissionLabels[rule.permission as MobilePermission]} · {rule.allowed?"Izinkan":"Tolak"}</p>
        <p className="text-slate-600">{rule.expiry?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(rule.expiry))+" WIB":"Tanpa batas waktu"}{rule.reason?" · "+rule.reason:""}</p>
      </div>)}
    </section>}
    <section className="work-card space-y-3">
      <h2 className="font-semibold text-lg">Role aktif</h2>
      {!roles.length&&<EmptyState>Belum ada role yang dibuat.</EmptyState>}
      {roles.map(role=><article key={role.id} className="flex flex-wrap items-center gap-2 border-t border-slate-200 py-3">
        <div className="mr-auto"><h3 className="font-medium">{role.name}</h3><p className="text-slate-600">
          {role.permissions.length} hak akses · {workers.filter(worker=>worker.primary===role.id||worker.additional.includes(role.id)).length} karyawan aktif
        </p></div>
        <button className="ui-button" type="button" disabled={busy} onClick={()=>edit(role)}>Edit</button>
        <button className="ui-button" type="button" disabled={busy} onClick={()=>edit(role,true)}>Duplikat</button>
        <button className="ui-button" type="button" disabled={busy} onClick={()=>{
          if(confirm("Arsipkan "+role.name+"?")) void save({action:"archive",id:role.id});
        }}>Arsipkan</button>
      </article>)}
    </section>
    <section className="work-card space-y-3">
      <h2 className="font-semibold text-lg">Riwayat perubahan akses</h2>
      {!audit.length&&<EmptyState>Belum ada perubahan akses.</EmptyState>}
      {audit.map(item=><div key={item.id} className="border-t border-slate-200 pt-3">
        <p className="font-medium">{auditActions[item.action]??item.action} · {item.actor}</p>
        <p className="text-slate-600">{new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(item.date))} WIB
          {" · "}{item.action==="bulkAssign"?JSON.parse(item.details).ids.length+" karyawan":workers.find(value=>value.id===item.target)?.label??roles.find(value=>value.id===item.target)?.name??item.target}</p>
      </div>)}
    </section>
  </section>;
}

function PolicyForm({title,policy,busy,saving,onSave}:{title:string;policy:Policy;busy:boolean;saving:boolean;onSave:(values:Policy)=>void}) {
  return <form className="work-card space-y-3" onSubmit={e=>{
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const number = (key:string) => data.get(key) ? Number(data.get(key)) : null;
    onSave({radius:number("radius"),hours:number("hours")});
  }}>
    <h2 className="font-semibold text-lg">{title}</h2>
    <p className="text-slate-600">Kosongkan kolom untuk mengikuti aturan bawaan. Nilai berlaku jika fitur terkait aktif.</p>
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <label>Radius lokasi (meter)<input name="radius" type="number" min={25} max={50000}
        defaultValue={policy.radius??""} className="ui-input bg-white mt-1"/></label>
      <label>Maksimal usia presensi offline (jam)<input name="hours" type="number" min={1} max={168}
        defaultValue={policy.hours??""} className="ui-input bg-white mt-1"/></label>
      <div><ActionButton className="ui-button ui-primary" pending={saving} label="Menyimpan…">Simpan kebijakan</ActionButton></div>
    </fieldset>
  </form>;
}
