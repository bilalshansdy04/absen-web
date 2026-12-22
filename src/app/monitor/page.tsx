import { redirect } from "next/navigation";
import Link from "@/components/ProgressLink";
import { AdminShell } from "@/components/AdminShell";
import { getAuthUser, WEB_ADMIN_ROLES, accountRoleLabel } from "@/lib/auth";
import { readPrimaryMobileRoleName } from "@/lib/mobile-roles";
import { teamScopeLabels } from "@/lib/mobile-role-options";
import { monitorReport } from "@/lib/team-report";

const clock = (value:unknown) => value ? String(value).slice(11,16) : "—";

export default async function Monitor({searchParams}:{searchParams:Promise<{day?:string;q?:string}>}) {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  if (user.is_first_login) redirect("/change-password");
  if (WEB_ADMIN_ROLES.includes(user.role_code)) redirect("/dashboard");
  const params = await searchParams;
  const report = await monitorReport(user.id, params.day);
  if (!report) redirect("/login");
  const {members, today, day, scope, features} = report;
  const query = String(params.q ?? "").trim().toLowerCase();
  const rows = members.filter(m=>[m.full_name,m.employee_code].some(v=>String(v).toLowerCase().includes(query)));
  const role_label = accountRoleLabel(user.role_code, await readPrimaryMobileRoleName(user.id));
  const date = new Intl.DateTimeFormat("id-ID",{dateStyle:"full",timeZone:"Asia/Jakarta"}).format(new Date(day));
  return <AdminShell user={{...user,role_label,pending:{},features:{
    team:true,shifts:features.webShifts,requests:features.webAbsences,notifications:false,nameRequests:false
  }}}>
    <section className="records workflow space-y-5">
      <header><h1>Kehadiran anggota</h1><p>{teamScopeLabels[scope]} · {date} · WIB</p></header>
      <div className="record-stats">
        <div>Anggota<strong>{members.length}</strong></div>
        <div>Sudah masuk<strong>{members.filter(m=>m.check_in_at).length}</strong></div>
        <div>Sudah pulang<strong>{members.filter(m=>m.check_out_at).length}</strong></div>
      </div>
      <form className="record-filters" action="/monitor">
        <label>Cari nama atau ID<input className="ui-input bg-white" name="q" defaultValue={query}/></label>
        {features.webHistory && <label>Tanggal kerja<input className="ui-input bg-white" type="date" name="day" max={today} defaultValue={day}/></label>}
        <button className="ui-button ui-primary">Tampilkan</button>
        <Link className="ui-button" href="/monitor">Hari ini</Link>
      </form>
      {!rows.length ? <p className="work-card">{query?"Tidak ada anggota yang cocok.":"Belum ada anggota dalam cakupan ini. Periksa penempatan di Organisasi."}</p> :
        <div className="table-wrapper bg-white">
          <table className="responsive-table text-left text-sm">
            <thead><tr><th className="px-4">Karyawan</th>{features.webShifts&&<th>Shift</th>}<th>Masuk</th><th>Pulang</th><th>Status</th></tr></thead>
            <tbody>{rows.map(m=><tr key={String(m.employee_code)} className="border-t">
              <th className="px-4">{String(m.full_name)}<div className="font-normal text-slate-600">{String(m.employee_code)}</div></th>
              {features.webShifts&&<td data-label="Shift">{m.shift ? [m.shift,m.start,m.finish].join(" · ") : "—"}</td>}
              <td data-label="Masuk">{clock(m.check_in_at)}</td><td data-label="Pulang">{clock(m.check_out_at)}</td>
              <td data-label="Status">{m.check_out_at?"Selesai":m.check_in_at?"Sudah masuk":String(m.absence??"Belum masuk")}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
  </AdminShell>;
}
