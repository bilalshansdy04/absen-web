const ts=require("typescript"), fs=require("fs"), assert=require("node:assert/strict");
process.env.TURSO_DATABASE_URL="file::memory:";
delete process.env.TURSO_AUTH_TOKEN;
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8").replaceAll('"@/', '"'+process.cwd().replaceAll("\\","/")+'/src/'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {NextRequest}=require('next/server'), {signJwt}=require('../src/lib/auth.ts');
const route=s=>require('../src/app/api/v1/'+s+'/route.ts');
require('node:test')('branding persists, validates access and rolls back failed updates', async (t)=>{
const db=await require('../src/lib/db.ts').ensureDb();
const req=async(role,body)=> {
await db.execute({sql:"INSERT OR IGNORE INTO users(id,employee_code,full_name,password_hash,role_code,is_first_login) VALUES(?,?,?,?,?,0)",args:[role,role,role,"-",role]});
return new NextRequest("http://localhost/",{headers:{Authorization:"Bearer "+await signJwt({id:role,employee_code:role,role_code:role})},...(body?{method:"PUT",body:JSON.stringify(body)}:{})});
};

t.after(()=>db.close());
const admin = route("admin/settings/branding");
const read = async () => (await route('branding').GET()).json();
const brand = { app_name: "AbsenKu", primary_color:"#04087c", background_color:"#F8FAFC" };
const save = async (body, role="sys_custodian") => admin.PUT(await req(role,body));
assert.equal((await save(brand,"web_admin")).status,403);
assert.equal((await save(brand)).status,200);
const before = await read();
assert.equal(before.app_name,brand.app_name);
assert.equal(before.primary_color,"#04087C");
for(const bad of [{app_name:" "},{primary_color:"#FFFFFF"},{background_color:"#111111"},{primary_color:"#12"}]){
  assert.equal((await save({...brand,...bad})).status,400);
}
await db.execute("CREATE TRIGGER fail_color BEFORE UPDATE ON app_settings WHEN NEW.key='background_color' BEGIN SELECT RAISE(ABORT, 'test failure'); END");
const failed=await save({...brand, app_name:"Changed", primary_color:"#174692"}).catch(()=>null);
assert.deepEqual(await read(),before);
assert.equal(failed.status,500);
await db.execute("DROP TRIGGER fail_color");
assert.equal((await admin.DELETE(await req("sys_custodian"))).status,200);
assert.equal((await read()).app_name,"CN Presensi");
});
