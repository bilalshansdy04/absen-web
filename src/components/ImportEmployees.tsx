"use client";

import { useState } from "react";
import { ActionButton } from "./Feedback";
import { Panel } from "./RecordTools";

type Role = {id:string;name:string};
type Row = {number:number;name:string;role:Role|undefined;error?:string};
type Result = {number:number;name:string;id?:string;username?:string;password?:string;error?:string};

export function ImportEmployees({roles,close,onComplete}:{roles:Role[];close:()=>void;onComplete:()=>void}) {
  const [rows,setRows] = useState<Row[]>([]);
  const [results,setResults] = useState<Result[]>([]);
  const [reading,setReading] = useState(false);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const busy = reading||saving;

  async function preview(file:File) {
    setRows([]);
    setResults([]);
    setError("");
    if (file.size>2_000_000) {
      setError("Ukuran Excel maksimal 2 MB.");
      return;
    }
    setReading(true);
    try {
      const excel = await import("xlsx");
      const book = excel.read(await file.arrayBuffer(),{type:"array",sheetRows:502});
      const sheet = book.Sheets[book.SheetNames[0]];
      const values = excel.utils.sheet_to_json<unknown[]>(sheet,{header:1,defval:"",blankrows:true});
      const headers = values[0]?.map(value=>String(value).trim().toLowerCase())??[];
      const nameColumn = headers.indexOf("nama lengkap");
      const roleColumn = headers.indexOf("role");
      if (nameColumn<0) throw Error("Kolom Nama Lengkap wajib ada pada baris pertama.");
      if (values.length>501) throw Error("Satu file dapat berisi hingga 500 karyawan.");
      const seen = new Set<string>();
      const result:Row[] = [];
      for (const [index,row] of values.slice(1).entries()) {
        const name = String(row[nameColumn]??"").trim();
        const roleName = String(row[roleColumn]??"").trim();
        if (!name&&!roleName) continue;
        const role = roles.find(item=>item.name.toLowerCase()===roleName.toLowerCase());
        let issue;
        if (!name||name.length>160) issue = "Nama wajib diisi, maksimal 160 karakter.";
        else if (seen.has(name.toLowerCase())) issue = "Nama muncul lebih dari sekali di file.";
        else if (roleName&&!role) issue = "Role mobile tidak ditemukan.";
        seen.add(name.toLowerCase());
        result.push({number:index+2,name,role,error:issue});
      }
      if (!result.length) throw Error("File belum berisi data karyawan.");
      setRows(result);
    } catch (failure) {
      setError(failure instanceof Error?failure.message:"File gagal dibaca.");
    } finally {
      setReading(false);
    }
  }

  async function create() {
    if (busy||results.length||rows.some(row=>row.error)||!rows.length) return;
    setSaving(true);
    setError("");
    try {
      for (const row of rows) {
        try {
          const response=await fetch("/api/v1/admin/users",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({full_name:row.name,role_code:"fld_member",mobile_role_id:row.role?.id}),
          });
          const data=await response.json();
          if (!response.ok) throw Error(data.error||"Gagal membuat akun.");
          setResults(current=>[...current,{number:row.number,name:row.name,id:data.user.employee_code,
            username:data.user.username,password:data.default_password}]);
        } catch (failure) {
          setResults(current=>[...current,{number:row.number,name:row.name,
            error:failure instanceof Error?failure.message:"Pembuatan akun belum terkonfirmasi."}]);
        }
      }
    } finally {
      setSaving(false);
      onComplete();
    }
  }

  async function download(template = false) {
    try {
      const excel=await import("xlsx");
      const book=excel.utils.book_new();
      const sheet=excel.utils.aoa_to_sheet(template?[
        ["Nama Lengkap","Role"],["Contoh Nama Karyawan",roles[0]?.name??""],
      ]:[
        ["Nama Lengkap","ID Karyawan","Username","Kata Sandi Sementara"],
        ...results.filter(row=>row.id).map(row=>[row.name,row.id,row.username,row.password]),
      ]);
      excel.utils.book_append_sheet(book,sheet,"Karyawan");
      excel.writeFile(book,template?"template-impor-karyawan.xlsx":"kredensial-karyawan.xlsx");
    } catch {
      setError("File Excel gagal dibuat. Coba lagi.");
    }
  }

  return <Panel title="Impor karyawan" close={close} busy={busy}>
    <div className="ui-panel space-y-4">
      <p className="text-sm text-slate-600">Gunakan kolom Nama Lengkap dan Role. Kolom Role boleh kosong untuk akses bawaan.</p>
      <button className="ui-button" type="button" disabled={busy} onClick={()=>void download(true)}>Unduh template</button>
      {!results.length&&<label className="block">File Excel<input type="file" accept=".xlsx" disabled={busy}
        className="ui-input bg-white mt-1" onChange={e=>{const file=e.target.files?.[0];if(file)void preview(file);}}/></label>}
      {error&&<p role="alert" className="text-red-700">{error}</p>}
      {!!rows.length&&<div className="space-y-3">
        <p role="status">{saving
          ? "Memproses "+results.length+" dari "+rows.length+" baris…"
          : results.length ? results.filter(row=>row.id).length+" akun dibuat dari "+rows.length+" baris"
          : rows.length+" baris siap diperiksa"}</p>
        <ul className="max-h-[45vh] overflow-auto divide-y divide-slate-200">
          {rows.map(row=>{
            const result=results.find(item=>item.number===row.number);
            return <li className="py-2" key={row.number}>
              <p className="font-medium">Baris {row.number} · {row.name||"Tanpa nama"}</p>
              <p className={row.error||result?.error?"text-red-700 text-sm":"text-slate-600 text-sm"}>
                {result?.error||row.error||(result?.id?"@"+result.username+" · "+result.id:row.role?.name||"Akses bawaan")}
              </p>
            </li>;
          })}
        </ul>
        {!results.length||saving
          ? <ActionButton className="ui-button ui-primary" pending={saving} disabled={busy||rows.some(row=>row.error)}
              label="Membuat akun…" onClick={()=>void create()}>Buat {rows.length} akun</ActionButton>
          : results.some(row=>row.id)&&<div className="space-y-2">
              <p className="text-sm">Simpan file kredensial sebelum menutup panel. File berisi kata sandi sementara.</p>
              <button className="ui-button ui-primary" type="button" onClick={()=>void download()}>Unduh kredensial</button>
            </div>}
      </div>}
      {reading&&<p role="status">Membaca Excel…</p>}
    </div>
  </Panel>;
}
