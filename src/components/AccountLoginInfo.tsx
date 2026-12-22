"use client";

import { useState } from "react";
import { Clipboard, KeyRound } from "lucide-react";
import { ActionButton } from "./Feedback";

export interface LoginIdentity {
  employeeCode: string;
  username: string | null;
}

interface Props extends LoginIdentity {
  temporaryPassword?: string;
  working?: boolean;
  issuePassword?: () => void;
}

export function AccountLoginInfo({ employeeCode, username, temporaryPassword, working = false, issuePassword }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const identityLines = [
    "ID Karyawan: " + employeeCode,
    ...(username ? ["Username: " + username] : []),
  ];
  const loginLines = temporaryPassword
    ? [...identityLines, "Kata sandi sementara: " + temporaryPassword]
    : identityLines;

  async function copy(text: string, success: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus(success);
    } catch {
      setCopyStatus("Gagal menyalin. Pilih teks untuk menyalin manual.");
      if (temporaryPassword) setShowPassword(true);
    }
  }

  return <section aria-label="Informasi login" className="ui-panel space-y-3">
    <h2 className="font-semibold flex items-center gap-2"><KeyRound size={17} aria-hidden/>Informasi login</h2>
    <dl className="grid gap-2 text-sm sm:grid-cols-3">
      <div><dt>ID Karyawan</dt><dd className="font-mono">{employeeCode}</dd></div>
      <div><dt>Username</dt><dd className="font-mono break-all">{username ?? "—"}</dd></div>
      {temporaryPassword && <div>
        <dt>Kata sandi sementara</dt>
        <dd className="font-mono break-all">{showPassword ? temporaryPassword : "••••••••••••"}</dd>
      </div>}
    </dl>
    {temporaryPassword
      ? <p className="text-sm text-slate-600">Pengguna wajib mengganti kata sandi saat login pertama.</p>
      : issuePassword && <p className="text-sm text-slate-600">Buat kata sandi sementara baru jika pengguna memerlukan kredensial login.</p>}
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="ui-button ui-primary inline-flex items-center gap-2" disabled={working}
        onClick={()=>void copy(loginLines.join("\n"),"Informasi login disalin.")}>
        <Clipboard size={16} aria-hidden/>{temporaryPassword ? "Salin informasi login" : "Salin identitas login"}
      </button>
      {temporaryPassword && <>
        <button type="button" className="ui-button" disabled={working}
          onClick={()=>void copy(temporaryPassword,"Kata sandi sementara disalin.")}>Salin kata sandi</button>
        <button type="button" className="ui-button" disabled={working} aria-pressed={showPassword}
          onClick={()=>setShowPassword(value=>!value)}>{showPassword?"Sembunyikan sandi":"Tampilkan sandi"}</button>
      </>}
      {issuePassword && <ActionButton type="button" className="ui-button" pending={working}
        label="Membuat sandi…" onClick={issuePassword}>Buat kata sandi sementara</ActionButton>}
    </div>
    {copyStatus && <p role="status" className="text-sm">{copyStatus}</p>}
  </section>;
}
