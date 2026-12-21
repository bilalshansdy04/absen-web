"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X, Clock3 } from "lucide-react";

export function Avatar({name}:{name:string}) {
  const initials=name.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join("").toUpperCase();
  return <span className="record-avatar" aria-hidden>{initials || "?"}</span>;
}

export function Pager({page,pages,total,change}:{page:number;pages:number;total:number;change:(next:number)=>void}) {
  return <div className="record-pager">
    <span role="status">{total} data · Halaman {page} dari {pages}</span>
    <button className="ui-button" aria-label="Sebelumnya" disabled={page<=1} onClick={()=>change(page-1)}><ChevronLeft size={16}/></button>
    <button className="ui-button" aria-label="Berikutnya" disabled={page>=pages} onClick={()=>change(page+1)}><ChevronRight size={16}/></button>
  </div>;
}

export function Range({today,start,end,change}:{today:string;start:string;end:string;change:(a:string,b:string)=>void}) {
  return <div className="record-range">
    <label>Dari tanggal<input type="date" value={start} onChange={e=>{const d=e.target.value;if(d)change(d,d>end?d:end);}}/></label>
    <label>Sampai tanggal<input type="date" value={end} onChange={e=>{const d=e.target.value;if(d)change(d<start?d:start,d);}}/></label>
    <div className="record-choice">{[1,7,30].map(n=>{
      const day=new Date(Date.parse(today)-(n-1)*86400000).toISOString().slice(0,10);
      return <button key={n} aria-pressed={start===day && end===today} onClick={()=>change(day,today)}>{n===1?"Hari ini":n+" hari"}</button>;
    })}</div>
  </div>;
}

export function Panel({title,close,children,busy=false}:{title:string;close:()=>void;children:ReactNode;busy?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=ref.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog className="record-panel" aria-label={title} ref={ref} onCancel={event=>{event.preventDefault();if(!busy)close();}}
    onClick={e=>{if(e.target===e.currentTarget&&!busy)close();}}>
    <section className="min-h-full p-4 sm:p-7">
      <header className="mb-6 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2>
        <button className="ui-button" aria-label="Tutup detail" onClick={close} disabled={busy}><X size={18}/></button></header>
      {children}
    </section>
  </dialog>;
}

export function Timeline({entry}:{entry:{check_in_at:string|null;check_out_at:string|null}}) {
  return <div className="record-timeline">
    {([["Masuk",entry.check_in_at],["Pulang",entry.check_out_at]] as const).map(([label,iso])=>
      <div key={label}><Clock3 size={16}/><span>{label}<strong>{iso?new Date(iso).toLocaleTimeString("id-ID",{timeZone:"Asia/Jakarta",hour:"2-digit",minute:"2-digit"})+" WIB":"Belum tercatat"}</strong></span></div>)}
  </div>;
}

export function printReport(title:string, rows:Record<string,string>[]) {
  if (!rows.length) throw new Error("Tidak ada data.");
  const frame=document.createElement("iframe");
  frame.style.cssText="position:fixed;inset:0;width:0;height:0;border:none";
  frame.title="Cetak laporan";
  document.body.append(frame);
  const doc=frame.contentDocument!;
  doc.title=title;
  const css=doc.createElement("style");
  css.textContent="@page{size:A4 landscape;margin:12mm} body{font:10pt Arial;color:#172139} h1{font-size:17pt} table{border-collapse:collapse;width:100%;font-size:9pt} th,td{border:1px solid #bbc7d6;padding:6px;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}";
  doc.head.append(css);
  const heading=doc.createElement("h1");
  heading.textContent=title+" · "+rows.length+" catatan";
  const table=doc.createElement("table");
  doc.body.append(heading,table);
  const header=table.createTHead().insertRow();
  const keys=Object.keys(rows[0]);
  for(const key of keys) header.appendChild(doc.createElement("th")).textContent=key;
  const body=table.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    for(const key of keys) tr.insertCell().textContent=row[key];
  }
  const win=frame.contentWindow!;
  win.addEventListener("afterprint",()=>setTimeout(()=>frame.remove(),0),{once:true});
  win.focus();
  win.print();
}
