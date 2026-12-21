const ts=require("typescript"), fs=require("fs"), assert=require("node:assert/strict");
process.env.TURSO_DATABASE_URL="file::memory:";
delete process.env.TURSO_AUTH_TOKEN;
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8").replaceAll('"@/', '"'+process.cwd().replaceAll("\\","/")+'/src/'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {NextRequest}=require('next/server'), {signJwt}=require('../src/lib/auth.ts');
const route=s=>require('../src/app/api/v1/'+s+'/route.ts');
require('node:test')('Orbit scopes attendance, trend, late minutes and calendar by active team',async t=>{
const db=await require('../src/lib/db.ts').ensureDb();
const req=async(role,body)=> {
await db.execute({sql:"INSERT OR IGNORE INTO users(id,employee_code,full_name,password_hash,role_code,is_first_login) VALUES(?,?,?,?,?,0)",args:[role,role,role,"-",role]});
return new NextRequest("http://localhost/",{headers:{Authorization:"Bearer "+await signJwt({id:role,employee_code:role,role_code:role})},...(body?{method:"PUT",body:JSON.stringify(body)}:{})});
};

t.after(()=>db.close());
const {overview}=require('../src/lib/dashboard.ts');
const features=await require('../src/lib/features.ts').getFeatures();
const now=new Date("2024-02-05T19:00:00+07:00");
const coord=await req("fld_coord");
const admin=await req("web_admin");
await req("fld_member");
const team=()=>overview(features,"fld_coord",now);
assert.equal((await team()).active,0);
await db.batch([
  "INSERT INTO team_members (member_id,coordinator_id) VALUES ('fld_member','fld_coord')",
  "INSERT INTO shifts (day,user_id,name,start,finish,site,grace,author) VALUES ('2024-02-05','fld_member','Pagi','08:00','17:00','',10,'web_admin')",
  "INSERT INTO attendance_logs (id,user_id,attendance_date,check_in_at,check_out_at) VALUES ('log','fld_member','2024-02-05','2024-02-05T08:15:00+07:00','2024-02-05T17:00:00+07:00')",
],"write");
const view=await team();
assert.equal(view.active,1);
assert.equal(view.present,1);
assert.equal(view.out,1);
assert.equal(view.late,1);
assert.equal(view.trend.length,30);
assert.equal(view.trend.at(-1).count,1);
assert.equal(view.activity[0].incoming,false);
const calendar=auth=>route("admin/calendar").GET(new NextRequest("http://localhost/?year=2024&month=2&team=fld_coord",{headers:auth.headers}));
assert.equal((await calendar(coord)).status,403);
assert.equal((await (await calendar(admin)).json()).days["2024-02-05"].count,1);
await db.execute("UPDATE users SET is_active=0 WHERE id='fld_member'");
assert.equal((await team()).active,0);
assert.deepEqual((await (await calendar(admin)).json()).days,{});
});
