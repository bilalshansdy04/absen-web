"use client";
import { Pending } from "@/components/Feedback";
import { Skeleton, Problem, useRemote } from "./Feedback";

import { Avatar, Panel, Pager } from "./RecordTools";
import { ImportEmployees } from "./ImportEmployees";
import { UserHistoryClient } from "./UserHistoryClient";
import { AccountLoginInfo } from "./AccountLoginInfo";
import { LayoutGrid, List } from "lucide-react";
import Link from "@/components/ProgressLink";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  UserPlus,
  KeyRound,
  Search,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Trash2,
  History,
  RotateCcw,
  X,
} from "lucide-react";

type RoleCode =
  | "sys_custodian"
  | "web_admin"
  | "fld_office"
  | "fld_coord"
  | "fld_member";

interface UserRow {
  id: string;
  employee_code: string;
  username?: string | null;
  full_name: string;
  role_code: RoleCode;
  role_label: string;
  account_type: string;
  primary_role: string | null;
  is_first_login: boolean;
  is_active: boolean;
  deleted_at?: string | null;
  created_by: string | null;
}

export function UsersClient({
  currentUserRole, today, mobileRoles = [],
}: {
  today:string;
  currentUserRole: RoleCode;
  mobileRoles?: {id:string;name:string}[];
}) {
  const [grid,setGrid]=useState(false);
  const [role,setRole]=useState("");
  const [selected,setSelected]=useState<UserRow|null>(null);
  const [page,setPage]=useState(1);
  const [pagination,setPagination]=useState({page:1,pages:1,total:0});
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [showDeletedTab, setShowDeletedTab] = useState(false);

  const [username, setUsername] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionError, setSuggestionError] = useState(false);
  const [suggestionVersion, refreshSuggestions] = useState(0);
  const [fullName, setFullName] = useState("");
  const [creationRole, setCreationRole] = useState("fld_member");
  const [importOpen,setImportOpen]=useState(false);
  const [createOpen,setCreateOpen]=useState(false);
  const [createError,setCreateError]=useState("");
  const [credentials,setCredentials]=useState<{id:string;username:string;password:string;name:string;place:boolean}|null>(null);
  const [temporaryPasswords,setTemporaryPasswords]=useState<Record<string,string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<RoleCode>("fld_member");
  const [editPassword, setEditPassword] = useState("");
  const editChanged = editingUser && (editName.trim() !== editingUser.full_name || editRole !== editingUser.role_code || !!editPassword.trim());
  const [savingEdit, setSavingEdit] = useState(false);
  const editDialogRef = useRef<HTMLDialogElement | null>(null);

  const [deletingUser, setDeletingUser] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);

  const [actionLoadingText, setActionLoadingText] = useState<string | null>(
    null
  );

  useEffect(() => {
    const d = editDialogRef.current;
    if (!d) return;
    if (editingUser) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [editingUser]);

  useEffect(() => {
    const d = deleteDialogRef.current;
    if (!d) return;
    if (deletingUser) {
      if (!d.open) d.showModal();
    } else if (d.open) {
      d.close();
    }
  }, [deletingUser]);

  function openEditModal(u: UserRow) {
    setEditingUser(u);
    setEditName(u.full_name);
    setEditRole(u.role_code);
    setEditPassword("");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser || !editChanged || savingEdit) return;
    setNotice(null);
    setSavingEdit(true);
    setActionLoadingText("Menyimpan perubahan akun...");
    try {
      const payload: Record<string, string> = {
        full_name: editName.trim().toUpperCase(),
        role_code: editRole,
      };
      if (editPassword.trim().length > 0) {
        payload.new_password = editPassword;
      }

      const res = await fetch(`/api/v1/admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal menyimpan perubahan.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: `Data akun ${editingUser.employee_code} berhasil diperbarui.`,
      });
      if (payload.new_password) {
        setTemporaryPasswords(current=>{
          const next = {...current};
          delete next[editingUser.id];
          return next;
        });
      }
      setEditingUser(null);
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setSavingEdit(false);
      setActionLoadingText(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;
    setNotice(null);
    setDeleting(true);
    setActionLoadingText("Menghapus akun (soft delete)...");
    try {
      const res = await fetch(`/api/v1/admin/users/${deletingUser.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal menghapus akun.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: data.message || `Akun ${deletingUser.employee_code} dihapus.`,
      });
      setDeletingUser(null);
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setDeleting(false);
      setActionLoadingText(null);
    }
  }

  async function handleRestoreUser(u: UserRow) {
    setNotice(null);
    setActionLoadingText(`Memulihkan akun ${u.employee_code}...`);
    try {
      const res = await fetch(`/api/v1/admin/users/${u.id}/restore`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Gagal memulihkan akun.",
        });
        return;
      }
      setNotice({
        type: "success",
        text: data.message || `Akun ${u.employee_code} berhasil dipulihkan.`,
      });
      await fetchUsers();
    } catch {
      setNotice({ type: "error", text: "Gagal terhubung ke server." });
    } finally {
      setActionLoadingText(null);
    }
  }

  const {loading, error: loadError, reload: fetchUsers, invalidate: invalidateUsers} = useRemote(useCallback(async (signal: AbortSignal, read: import("@/lib/view-cache").ReadView) => {
      const params = new URLSearchParams({page:String(page),role});
      if (search.trim()) params.set("q", search.trim());
      if (showDeletedTab) params.set("deleted", "true");
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await read(`/api/v1/admin/users${qs}`, 120000);
      if (!res.ok) throw new Error(String(res.status));
      {
        const data = await res.json();
        signal.throwIfAborted();
        setPagination({page:data.page,pages:data.pages,total:data.total});
        setUsers(data.users || []);
      }
  }, [search, showDeletedTab, page, role]), 220, "users");

  useEffect(() => {
    const name = fullName.trim();
    if (!name) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSuggesting(true);
      setSuggestionError(false);
      try {
        const res = await fetch("/api/v1/admin/users/username-suggestions?" +
          new URLSearchParams({name}), {signal: controller.signal});
        if (!res.ok) throw new Error();
        const data = await res.json();
        controller.signal.throwIfAborted();
        setSuggestions(data.usernames);
        setUsername(current => current || data.usernames[0] || "");
      } catch {
        if (!controller.signal.aborted) setSuggestionError(true);
      } finally {
        if (!controller.signal.aborted) setSuggesting(false);
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fullName, suggestionVersion]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setCreateError("");
    setSubmitting(true);
    setActionLoadingText("Menambahkan akun baru...");
    try {
      const res = await fetch("/api/v1/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          full_name: fullName.trim(),
          role_code: creationRole.startsWith("mobile:") ? "fld_member" : creationRole,
          mobile_role_id: creationRole.startsWith("mobile:") ? creationRole.slice(7) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Gagal membuat akun.");
        return;
      }
      setCredentials({id:data.user.employee_code, username:data.user.username, password:data.default_password, name:data.user.full_name, place:data.user.role_code.startsWith('fld_')});
      setTemporaryPasswords(current=>({...current,[data.user.id]:data.default_password}));
      setUsername("");
      setSuggestions([]);
      setSuggesting(false);
      setFullName("");
      setCreationRole("fld_member");
      await fetchUsers();
    } catch {
      setCreateError("Gagal mengonfirmasi akun. Periksa daftar sebelum mencoba lagi.");
    } finally {
      setSubmitting(false);
      setActionLoadingText(null);
    }
  }

  async function handleToggleActive(u: UserRow) {
    if (actionLoadingText) return;
    setActionLoadingText("Mengubah status akun…");
    try {
    setNotice(null);
    const res = await fetch(`/api/v1/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({
        type: "error",
        text: data.error || "Gagal mengubah status.",
      });
      return;
    }
    await fetchUsers();
    } catch {
      setNotice({type:"error", text:"Gagal memperbarui status. Periksa koneksi."});
    } finally { setActionLoadingText(null); }
  }

  return (
    <div className="records space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Manajemen Akun</h1>
        <p className="text-sm text-slate-500">
          Pilih nama untuk melihat profil, statistik, dan riwayat presensi.
        </p>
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

      <div className="flex flex-wrap gap-2">
        <button type="button" className="ui-button ui-primary inline-flex gap-2 items-center" onClick={()=>{
          setCreateOpen(true);setCreateError("");
        }}><UserPlus size={17}/>Tambah akun</button>
        <button type="button" className="ui-button" onClick={()=>setImportOpen(true)}>Impor Excel</button>
        <Link className="ui-button inline-flex items-center" href="/roles">Role &amp; Akses</Link>
        <Link className="ui-button inline-flex items-center" href="/organization">Organisasi</Link>
      </div>

      {importOpen&&<ImportEmployees roles={mobileRoles} close={()=>setImportOpen(false)} onComplete={()=>void fetchUsers()}/>}
      {createOpen&&<Panel title={credentials?"Akun berhasil dibuat":"Tambah akun"} busy={submitting} close={()=>{
        setCreateOpen(false);setCredentials(null);
      }}>
      {credentials ? <div className="space-y-4">
        <div className="flex gap-3 items-center"><Avatar name={credentials.name}/><strong>{credentials.name}</strong></div>
        <AccountLoginInfo employeeCode={credentials.id} username={credentials.username} temporaryPassword={credentials.password}/>
        {credentials.place && <Link className="ui-button ui-primary" href={"/team?place="+encodeURIComponent(credentials.id)}>Tempatkan sekarang</Link>} <button type="button" className="ui-button" onClick={()=>setCredentials(null)}>Buat akun lagi</button>
      </div> : <form
        onSubmit={handleCreateUser}
        className="ui-panel account-form space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label htmlFor="new-account-name" className="block text-xs font-medium text-slate-600 mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              id="new-account-name"
              maxLength={160}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setSuggestions([]);
                setUsername("");
                setSuggesting(false);
                setSuggestionError(false);
              }}
              placeholder="BUDI SANTOSO"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 uppercase"
            />
          </div>
          <div>
            <label htmlFor="new-account-username" className="block text-xs font-medium text-slate-600 mb-1">Username</label>
            <input id="new-account-username" className="ui-input bg-white" value={username}
              onChange={e=>setUsername(e.target.value.toLowerCase())} autoComplete="off" maxLength={16}
              pattern="[a-z][a-z0-9]{5,15}" placeholder="Dibuat otomatis" aria-describedby="username-help"/>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Akses awal
            </label>
            <select
              aria-label="Akses awal"
              value={creationRole}
              onChange={(e) => setCreationRole(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
            >
              <option value="fld_member">Karyawan · akses bawaan</option>
              <option value="fld_coord">Koordinator Tim</option>
              {mobileRoles.length > 0 && <optgroup label="Karyawan dengan role akses">
                {mobileRoles.map(role=><option key={role.id} value={"mobile:"+role.id}>{role.name}</option>)}
              </optgroup>}
              {currentUserRole === "sys_custodian" && (
                <>
                  <option value="web_admin">Admin Web</option>
                  <option value="sys_custodian">Super Admin</option>
                </>
              )}
            </select>
          </div>
        </div>
        {createError&&<p role="alert" className="text-sm text-red-700">{createError}</p>}
        <div id="username-help" className="space-y-2 text-sm">
          <p className="text-slate-600">ID dibuat saat akun disimpan. Untuk jabatan seperti Admin Marketing, pilih Karyawan lalu atur jabatan di Kelola Tim. Admin Web memiliki akses pengelolaan aplikasi.</p>
          {fullName.trim() && <div className="flex flex-wrap gap-2 items-center" aria-busy={suggesting}>
            {suggesting ? <Pending>Mencari username…</Pending> : suggestions.map(value =>
              <button key={value} type="button" className="ui-button" aria-pressed={username===value}
                onClick={()=>setUsername(value)}>{value}</button>)}
            <button type="button" className="ui-button" disabled={suggesting||submitting}
              onClick={()=>refreshSuggestions(value=>value+1)}>Saran baru</button>
          </div>}
          {suggestionError && <p role="status">Saran belum tersedia. Kamu bisa mengisi username atau membiarkannya dibuat saat disimpan.</p>}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Pending>Membuat…</Pending> : "Buat Akun"}
          </button>
        </div>
      </form>}
      </Panel>}

      {/* Search, Tabs & Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {currentUserRole === "sys_custodian" && (
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-1 self-start">
              <button
                type="button"
                onClick={() => {setShowDeletedTab(false);setPage(1);}}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  !showDeletedTab
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:bg-slate-200"
                }`}
              >
                Akun Aktif &amp; Nonaktif
              </button>
              <button
                type="button"
                onClick={() => {setShowDeletedTab(true);setPage(1);}}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  showDeletedTab
                    ? "bg-rose-600 text-white"
                    : "text-slate-600 hover:bg-slate-200"
                }`}
              >
                Akun Terhapus
              </button>
            </div>
          )}
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              aria-label="Cari akun" onChange={(e) => {setSearch(e.target.value);setPage(1);}}
              placeholder="Cari ID atau nama..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="record-tools">
          <select className="ui-input max-w-60" aria-label="Filter jenis akun" value={role} onChange={e=>{setRole(e.target.value);setPage(1);}}>
            <option value="">Semua jenis akun</option>
            <option value="fld_member">Karyawan</option>
            <option value="fld_coord">Koordinator Tim</option>
            <option value="fld_office">Staf Kantor</option>
            <option value="web_admin">Admin Web</option>
            <option value="sys_custodian">Super Admin</option>
          </select>
          <div className="record-choice">
            <button aria-label="Tabel akun" aria-pressed={!grid} onClick={()=>setGrid(false)}><List size={18}/></button>
            <button aria-label="Kartu akun" aria-pressed={grid} onClick={()=>setGrid(true)}><LayoutGrid size={18}/></button>
          </div>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="users-table-caption"
          className={"table-wrapper"+(grid && users.length && !loading && !loadError?" people-grid":"")}
        >
          <table className="responsive-table text-sm text-left">
            <caption id="users-table-caption" className="sr-only">
              Daftar akun pengguna sistem presensi
            </caption>
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">
                  ID Karyawan
                </th>
                <th scope="col" className="px-4 py-3">
                  Nama Lengkap
                </th>
                <th scope="col" className="px-4 py-3">
                  Jenis akun / Role akses
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadError ? (<tr><td colSpan={5} className="p-4"><Problem text={loadError} retry={fetchUsers} /></td></tr>) : loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    <Skeleton label="Memuat daftar akun..." />
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada akun ditemukan.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const canManage =
                    currentUserRole === "sys_custodian" ||
                    ["fld_office", "fld_coord", "fld_member"].includes(
                      u.role_code
                    );
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <th
                        scope="row"
                        className="px-4 py-3 font-mono font-semibold text-slate-800"
                      >
                        {u.employee_code}
                        {u.username && <span className="block text-xs font-normal text-slate-600">@{u.username}</span>}
                      </th>
                      <td data-label="Nama Lengkap" className="px-4 py-3">
                        <button className="person-name" onClick={()=>setSelected(u)}><Avatar name={u.full_name}/><span>{u.full_name}</span></button>
                        {u.deleted_at ? (
                          <span className="inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-medium">
                            Dihapus: {u.deleted_at}
                          </span>
                        ) : (
                          u.is_first_login && (
                            <span className="inline-block mt-0.5 text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                              Belum ganti sandi bawaan
                            </span>
                          )
                        )}
                      </td>
                      <td
                        data-label="Jenis akun / Role akses"
                        className="px-4 py-3 text-slate-700"
                      >
                        {u.account_type}
                        {u.primary_role && <span className="block text-xs text-slate-600">Role akses · {u.primary_role}</span>}
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        {showDeletedTab ? (
                          <span className="account-status px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                            Terhapus
                          </span>
                        ) : (
                          <button
                            disabled={!canManage}
                            onClick={() => handleToggleActive(u)}
                            className={`account-status px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                              u.is_active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {u.is_active ? "Aktif" : "Nonaktif"}
                          </button>
                        )}
                      </td>
                      <td
                        data-label="Aksi"
                        className="px-4 py-3 text-right whitespace-nowrap"
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/users/${u.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium"
                          >
                            <History className="w-3.5 h-3.5" />
                            Histori
                          </Link>
                          {canManage && showDeletedTab && (
                            <button
                              type="button"
                              onClick={() => handleRestoreUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Pulihkan
                            </button>
                          )}
                          {canManage && !showDeletedTab && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelected(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                Info Login
                              </button>
                              {currentUserRole === "sys_custodian" && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingUser(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {!loadError && !loading && <Pager {...pagination} change={setPage}/>}
      </div>
      {selected && <Panel title="Detail karyawan" close={()=>setSelected(null)}>
        <UserHistoryClient key={selected.id} userId={selected.id} compact
          defaultStartDate={new Date(Date.parse(today)-30*86400000).toISOString().slice(0,10)} defaultEndDate={today}
          temporaryPassword={temporaryPasswords[selected.id]}
          onPasswordIssued={password=>{setTemporaryPasswords(current=>({...current,[selected.id]:password}));invalidateUsers();setUsers(rows=>rows.map(row=>row.id===selected.id?{...row,is_first_login:true}:row));}}/>
      </Panel>}

      {/* Modal Edit Akun */}
      <dialog
        ref={editDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="edit-user-title"
        onClose={() => setEditingUser(null)}
        className="photo-dialog account-edit m-auto rounded-2xl max-w-md w-[calc(100%-2rem)] p-0 overflow-auto shadow-xl border border-slate-200 bg-white"
      >
        {editingUser && (
          <form onSubmit={handleSaveEdit}>
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2
                id="edit-user-title"
                className="font-semibold text-sm text-slate-900"
              >
                Edit Akun ({editingUser.employee_code})
              </h2>
              <button
                type="button"
                aria-label="Tutup modal edit"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ID Karyawan
                </label>
                <input
                  type="text"
                  required
                  value={editingUser.employee_code} readOnly
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 uppercase"
                />
              </div>
              <div>
                <label htmlFor="edit-account-type" className="block text-xs font-medium text-slate-600 mb-1">
                  Jenis akun
                </label>
                <select
                  id="edit-account-type"
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as RoleCode)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
                >
                  <option value="fld_member">
                    Karyawan
                  </option>
                  <option value="fld_coord">
                    Koordinator Tim
                  </option>
                  {editingUser.role_code==="fld_office" && <option value="fld_office">Staf Kantor (akun lama)</option>}
                  {currentUserRole === "sys_custodian" && (
                    <>
                      <option value="web_admin">Admin Web</option>
                      <option value="sys_custodian">Super Admin</option>
                    </>
                  )}
                </select>
                <p className="mt-2 text-sm text-slate-600">Pilih Koordinator Tim agar akun aktif ini bisa dipilih sebagai koordinator di Kelola Tim.</p>
              </div>
              {editingUser.role_code.startsWith("fld_") && (
                <div className="rounded-xl bg-slate-50 p-4 text-sm">
                  <p className="text-slate-600">Role akses utama saat ini</p>
                  <p className="font-semibold">{editingUser.primary_role ?? "Akses bawaan"}</p>
                  <Link href="/roles#penetapan" pendingLabel="Membuka…" className="inline-block mt-2 underline underline-offset-4">Ubah di Role &amp; Akses</Link>
                  <p className="mt-1 text-xs text-slate-600">Simpan perubahan akun sebelum pindah halaman.</p>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kata Sandi Baru (Opsional)
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Kosongkan jika tidak ingin mengubah sandi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editChanged}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? <Pending>Menyimpan…</Pending> : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Modal Konfirmasi Soft Delete */}
      <dialog
        ref={deleteDialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="delete-user-title"
        onClose={() => setDeletingUser(null)}
        className="photo-dialog m-auto rounded-2xl max-w-sm w-[calc(100%-2rem)] p-0 overflow-hidden shadow-xl border border-slate-200 bg-white"
      >
        {deletingUser && (
          <div>
            <div className="p-5 space-y-2">
              <h2
                id="delete-user-title"
                className="font-bold text-base text-slate-900"
              >
                Hapus Akun {deletingUser.employee_code}?
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Akun <strong>{deletingUser.full_name}</strong> akan dihapus
                secara <em>soft delete</em> (dinonaktifkan &amp; disembunyikan
                dari daftar akun). Data log dan foto presensi historis tetap
                tersimpan utuh.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {deleting ? <Pending>Menghapus…</Pending> : "Ya, Hapus Akun"}
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Modal Loading Aksi User */}
      {actionLoadingText && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 px-8 py-6 flex flex-col items-center gap-3 min-w-[230px]">
            <progress
              aria-label={actionLoadingText}
              className="loading-spinner"
            />
            <div className="text-sm font-bold text-slate-900 text-center">
              {actionLoadingText}
            </div>
            <div className="text-xs text-slate-500">
              Mohon tunggu sebentar
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
