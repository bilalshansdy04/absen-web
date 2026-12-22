const ts=require("typescript"), fs=require("fs"), assert=require("node:assert/strict");
process.env.TURSO_DATABASE_URL="file::memory:";
delete process.env.TURSO_AUTH_TOKEN;
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8").replaceAll('"@/', '"'+process.cwd().replaceAll("\\","/")+'/src/'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {NextRequest}=require('next/server'), {signJwt}=require('../src/lib/auth.ts');
const route=s=>require('../src/app/api/v1/'+s+'/route.ts');
require('node:test')('Record pagination, employee role filter, exports and archived permissions',async t=>{
const db=await require('../src/lib/db.ts').ensureDb();
const req=async(role,body)=> {
await db.execute({sql:"INSERT OR IGNORE INTO users(id,employee_code,full_name,password_hash,role_code,is_first_login) VALUES(?,?,?,?,?,0)",args:[role,role,role,"-",role]});
return new NextRequest("http://localhost/",{headers:{Authorization:"Bearer "+await signJwt({id:role,employee_code:role,role_code:role})},...(body?{method:"PUT",body:JSON.stringify(body)}:{})});
};

t.after(()=>db.close());
const admin=await req('web_admin');
const worker=await req('fld_office');
await db.batch(Array.from({length:205},(_,i)=>({
  sql:"INSERT INTO users(id,employee_code,full_name,password_hash,role_code) VALUES(?,?,?,'-','fld_member')",
  args:["record-"+i,"CODE"+i,"Sample "+i]
})), "write");
await db.batch(Array.from({length:106},(_,i)=>({
  sql:"INSERT INTO attendance_logs(id,user_id,attendance_date,check_in_at,check_in_tg_file_id) VALUES(?,'record-1',?, ?, ?)",
  args:["log"+i,new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),"2026-01-01T08:00:00+07:00",i%2 ? "image":null]
})), "write");
const get=(path,q,auth=admin)=>route("admin/"+path).GET(new NextRequest("http://localhost/?"+q,{headers:auth.headers}));
assert.equal((await get("users","page=1",worker)).status,403);
assert.equal((await get("logs/deleted","page=1")).status,403);
const members=await (await get("users","role=fld_member&page=18&q=Sample")).json();
assert.equal(members.total,205);
assert.equal(members.users.length,1);
const q="start_date=2026-01-01&end_date=2026-12-31";
const logs=await (await get("logs",q+"&page=3")).json();
assert.equal(logs.logs.length,6);
const photos=await (await get("logs",q+"&photos=1&limit=12&page=5")).json();
assert.equal(photos.pagination.total_rows,53);
assert.equal(photos.logs.length,5);
const result=await route("admin/users/[id]/logs").GET(new NextRequest("http://localhost/?"+q,{headers:admin.headers}),{params:Promise.resolve({id:"record-1"})});
const fallback=await result.json();
assert.equal(fallback.summary.total_days_present,106);
assert.equal(fallback.user.role_label,"Karyawan");
await db.batch([
  "UPDATE users SET username='sample101' WHERE id='record-1'",
  "INSERT INTO mobile_roles(id,name,permissions) VALUES ('supervisor','Supervisor Gudang','[]')",
  "INSERT INTO employee_mobile_roles(user_id,primary_role_id) VALUES ('record-1','supervisor')",
], "write");
const detail=await route("admin/users/[id]/logs").GET(new NextRequest("http://localhost/?"+q,{headers:admin.headers}),{params:Promise.resolve({id:"record-1"})});
const profile=(await detail.json()).user;
assert.equal(profile.role_label,"Supervisor Gudang");
assert.equal(profile.username,"sample101");
assert.equal(profile.can_reset_password,true);
assert.equal(Object.hasOwn(profile,"password_hash"),false);
const reset=(id,auth=admin)=>route("admin/users/[id]/reset-password").POST(
  new NextRequest("http://localhost/",{method:"POST",headers:auth.headers}),
  {params:Promise.resolve({id})}
);
assert.equal((await reset("web_admin")).status,403);
assert.equal((await reset("record-1",worker)).status,403);
const newPassword=await reset("record-1");
assert.equal(newPassword.status,200);
assert.equal(newPassword.headers.get("cache-control"),"private, no-store");
const issued=await newPassword.json();
const record=(await db.execute("SELECT password_hash,is_first_login FROM users WHERE id='record-1'")).rows[0];
assert.notEqual(record.password_hash,issued.default_password);
assert.equal(record.is_first_login,1);
assert.ok(await require("../src/lib/auth.ts").verifyPassword(issued.default_password,record.password_hash));
await db.execute("UPDATE users SET is_active=0 WHERE id='record-1'");
assert.equal((await reset("record-1")).status,404);
});
