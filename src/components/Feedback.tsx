"use client";

import {createContext,useContext} from "react"
import {sharedView,invalidateResource,resetSession,type Resource} from "@/lib/session-cache"
import {ViewCache,type ReadView} from "@/lib/view-cache";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, X, Inbox, CircleHelp } from "lucide-react";

export function Pending({ children }: { children: ReactNode }) {
  return <span role="status" className="inline-flex items-center justify-center gap-2 align-middle">
    <LoaderCircle aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" />{children}
  </span>;
}

export function ActionButton({ pending, label, disabled, children, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { pending: boolean; label: string }) {
  return <button {...props} disabled={pending || disabled} aria-busy={pending}>
    {pending ? <Pending>{label}</Pending> : children}
  </button>;
}

export function Skeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return <span role="status" className="block w-full space-y-3 py-2">
    <span className="sr-only">{label}</span>
    {Array.from({length: rows}, (_, i) => <span key={i} className="flex items-center gap-4 motion-safe:animate-pulse">
      <span className="size-9 shrink-0 rounded-xl bg-slate-200" />
      <span className="grow space-y-2"><span className="block h-3 w-2/3 rounded bg-slate-200" />
        <span className="block h-2 w-2/5 rounded bg-slate-100" /></span>
      <span className="block h-6 w-1/6 rounded-full bg-slate-100" />
    </span>)}
  </span>;
}

export function Problem({ text, retry }: { text: string; retry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
    <AlertCircle aria-hidden className="size-4" /><span className="min-w-40 flex-1">{text}</span>
    {retry && <button type="button" className="px-2 py-1 font-semibold underline" onClick={retry}>Coba lagi</button>}
  </div>;
}

export function notify(text: string) {
  window.dispatchEvent(new CustomEvent("admin-notice", { detail: text }));
}

export function Toast() {
  const [text, setText] = useState("");
  useEffect(() => {
    let timer: number;
    const show = (event: Event) => {
      setText((event as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => setText(""), 4000);
    };
    window.addEventListener("admin-notice", show);
    return () => { clearTimeout(timer); window.removeEventListener("admin-notice", show); };
  }, []);
  return <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[100] max-w-[calc(100vw-2.5rem)]">
    {text && <div className="ui-arrive flex items-center gap-3 rounded-2xl bg-slate-950 px-4 py-3 text-sm text-white shadow-xl">
      <CheckCircle2 className="size-5 text-green-300" aria-hidden />{text}
      <button type="button" aria-label="Tutup pesan" className="p-2" onClick={() => setText("")}><X className="size-4" /></button>
    </div>}
  </div>;
}


type Question = {title:string; description:ReactNode; action:string; danger:boolean; resolve:(answer:boolean)=>void};

export function ask(title:string, description:ReactNode, action:string, danger=false) {
  return new Promise<boolean>(resolve => {
    window.dispatchEvent(new CustomEvent<Question>("admin-question", {
      detail:{title,description,action,danger,resolve}
    }));
  });
}

export function ConfirmationHost() {
  const [question,setQuestion] = useState<Question|null>(null);
  useEffect(()=>{
    const open = (event:Event) => setQuestion((event as CustomEvent<Question>).detail);
    window.addEventListener("admin-question",open);
    return ()=>window.removeEventListener("admin-question",open);
  },[]);
  if (!question) return null;
  function finish(answer:boolean) {
    setQuestion(null);
    question?.resolve(answer);
  }
  return <Confirm title={question.title} action={question.action} danger={question.danger}
    onClose={()=>finish(false)} onConfirm={()=>finish(true)}>{question.description}</Confirm>;
}

export function Confirm({ title, children, onClose, onConfirm, action, danger=false }: {
  danger?:boolean;
  title: string; children: ReactNode; action: string; onClose: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} aria-label={title} aria-describedby="question-detail" onCancel={onClose}
    className="ui-arrive m-auto w-[min(92vw,27rem)] rounded-3xl bg-white p-6 text-slate-950 shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm">
    <div className={"mb-5 grid size-12 place-items-center rounded-2xl "+(danger?"bg-rose-50 text-rose-700":"bg-[var(--ui-focus)] text-[var(--brand-primary)]")}>
      {danger?<AlertCircle aria-hidden/>:<CircleHelp aria-hidden/>}
    </div>
    <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
    <div id="question-detail" className="mt-2 mb-6 text-sm leading-relaxed wrap-anywhere text-slate-600">{children}</div>
    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
      <button type="button" className="ui-button" onClick={onClose}>Batal</button>
      <button type="button" className={"ui-button "+(danger?"!bg-rose-700 !text-white":"ui-primary")} onClick={onConfirm}>{action}</button>
    </div>
  </dialog>;
}

export const CacheScope=createContext("");
export function useRemote(load: (signal: AbortSignal,read: ReadView) => Promise<void>, delay = 0,resource?:Resource) {
  const request = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [local] = useState(()=>new ViewCache());
  const scope=useContext(CacheScope);
  const invalidate=useCallback(()=>{if(scope&&resource)invalidateResource(resource);else local.clear()},[scope,resource,local]);
  const displayed = useRef("");
  const run = useCallback(async (force: boolean) => {
    const cache=scope&&resource?sharedView(scope,resource):local;
    if(force)invalidate();
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
      let key="";
      await load(signal,(url,ttl=30000)=>{
        key=url;
        return cache.read(url, signal, ()=>{if(displayed.current!==url)setLoading(true)}, ttl);
      });
      if(!controller.signal.aborted)displayed.current=key;
    } catch (e) {
      if(!controller.signal.aborted && e instanceof Error && ["401","403"].includes(e.message))resetSession();
      if (!controller.signal.aborted) setError(e instanceof Error && e.message === "401"
        ? "Sesi berakhir. Masuk kembali untuk melanjutkan." : "Data gagal dimuat. Periksa koneksi.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [load,scope,resource,local,invalidate]);
  const reload=useCallback(()=>run(true),[run]);
  useEffect(() => {
    const timer = window.setTimeout(()=>void run(false), displayed.current ? delay : 0);
    return () => { window.clearTimeout(timer); request.current?.abort(); };
  }, [run, delay]);
  return { loading, error, reload, invalidate };
}

export function Photo({src, alt, className, loading}: {
  src: string; alt: string; className: string; loading?: "lazy" | "eager";
}) {
  const [ready, setReady] = useState("");
  const [failed, setFailed] = useState("");
  if (failed === src) return <button type="button" className="ui-button" onClick={event => {
    event.stopPropagation();
    setFailed("");
  }}>Foto gagal dimuat · Coba lagi</button>;
  return <span className={loading === "lazy" ? "absolute inset-0" : "relative block min-h-24"}>
    {ready !== src && <span role="status" className="absolute inset-0 rounded-xl bg-slate-200 motion-safe:animate-pulse">
      <span className="sr-only">Memuat foto…</span></span>}
    <Image unoptimized width={960} height={1280} key={src} alt={alt} src={src} loading={loading ?? "eager"}
      onLoad={() => setReady(src)} onError={() => setFailed(src)}
      className={className + (ready === src ? "" : " opacity-0")} />
  </span>;
}

export function EmptyState({ children }: {children: ReactNode}) {
  return <div className="flex flex-col items-center gap-3 p-6 text-center text-sm text-slate-600">
    <span className="rounded-full bg-slate-100 p-3"><Inbox className="size-6" aria-hidden /></span>
    {children}
  </div>;
}

export function Hint({ text }: {text: string}) {
  return <span className="group relative inline-flex">
    <button type="button" aria-label={text} className="rounded-full p-2 text-slate-500"><CircleHelp aria-hidden className="size-4" /></button>
    <span role="tooltip" className="pointer-events-none absolute bottom-full right-0 z-10 hidden w-52 rounded-xl bg-slate-900 p-3 text-xs font-normal text-white group-focus-within:block group-hover:block">{text}</span>
  </span>;
}

export function WorkerSelect({workers,onSelect}: {workers: {id:string;label:string}[];onSelect?: (id:string)=>void}) {
  const [text, setText] = useState("");
  const worker = workers.find(w => w.label === text);
  return <label>Pekerja
    <input required list="worker-options" className="ui-input mt-1" autoComplete="off"
      placeholder="Cari nama atau ID" value={text} onChange={event => {
        const value = event.target.value;
        setText(value);
        const selected = workers.find(w => w.label === value);
        onSelect?.(selected?.id ?? "");
        event.target.setCustomValidity(selected ? "" : "Pilih pekerja dari daftar.");
      }} />
    <datalist id="worker-options">{workers.map(w => <option key={w.id} value={w.label}/>)}</datalist>
    <input type="hidden" name="user" value={worker?.id ?? ""} />
  </label>;
}
