// End-to-end MOCK of the actual Edge Function handler: no Supabase or Google access.
// Development-only test; npm TypeScript is used only to transpile, not packaged.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const ts=require('typescript');
const { webcrypto, generateKeyPairSync }=require('node:crypto');
const { TextEncoder }=require('node:util');
const sourceFile=path.join(__dirname,'../supabase/functions/faceid-gateway/index.ts');
const input=fs.readFileSync(sourceFile,'utf8');
const code=input.replace("import { createClient } from 'npm:@supabase/supabase-js@2';",'const createClient = globalThis.__makeClient;');
const parsed=ts.transpileModule(code,{fileName:'index.ts',compilerOptions:{module:ts.ModuleKind.None,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert(!parsed.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error),'TypeScript syntax errors');
const logs={oauth:0,meta:0,ids:0,full:0,writes:0,locks:0,sheetCheck:0};
const sheetId='A'.repeat(30), tab='HKI';
const today=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
let cellValues={};let duplicate=false;let expiredUser=false;let oldDateOnly=false;let createdDate=false;
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key=Buffer.from(JSON.stringify({client_email:'test@example.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'})})).toString('base64');
const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'mock-service-role',GOOGLE_SERVICE_ACCOUNT_JSON_B64:key,SHEET_PERSON_START_ROW:'6',SHEET_DATE_HEADER_ROW:'5',SHEET_DATE_START_COLUMN:'C',SHEET_ID_COLUMN:'B',SHEET_NAME_COLUMN:'A'};
let handler;
const mockDb={
 auth:{getUser:async(token)=>({data:{user:{id:'user-1'}},error:expiredUser?{message:'expired'}:null})},
 from(table){return {select(fields){return {eq(col,id){return {
 async maybeSingle(){if(table!=='tk_app_users')throw Error(table);return {data:{user_id:'user-1',role:'attendance',active:true},error:null}},
 async single(){if(table==='tk_sheet_settings')return {data:{spreadsheet_id:sheetId,tab_name:tab,version:1},error:null};throw Error(table)}
 }}}}}},
 async rpc(name,args){if(name==='tk_take_sheet_lock'){logs.locks++;return {data:true,error:null}}if(name==='tk_free_sheet_lock')return {data:null,error:null};throw Error(name)}
};
const oldGlobals={...Object.fromEntries(['__makeClient','Deno','fetch'].map(k=>[k,globalThis[k]]))};
globalThis.__makeClient=()=>mockDb;
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>{handler=fn;}};
globalThis.crypto=webcrypto;
globalThis.fetch=async(url,opt={})=>{
 let status=200,data={}; const u=new URL(url);
 if(u.host==='oauth2.googleapis.com'){logs.oauth++;data={access_token:'google-token',expires_in:3599}}
 else if(u.host==='sheets.googleapis.com'){
   if(u.pathname.endsWith('/values:batchGet')){
     logs.ids++;const ranges=u.searchParams.getAll('ranges');
     assert(ranges.length===2,'only two scoped ranges must be read');
     assert(ranges[0].includes('!B6:B')&&ranges[1].includes('!C5:ZZZ5'),'ranges need IDs + headers');
     data={valueRanges:[{values:duplicate?[['12345678'],['87654321'],['12345678']]:[['12345678'],['87654321']]},
                        {values:[oldDateOnly?(createdDate?['26/10/2025',today]:['26/10/2025']):[today]]}]};
   }else if(u.pathname.includes('/values/')){
     if(opt.method==='PUT'){const addr=decodeURIComponent(u.pathname).match(/([A-Z]+\d+)$/)?.[1];if(addr?.endsWith('5')){createdDate=true;}else{logs.writes++;cellValues[addr]=1;}data={updatedCells:1}}
     else {const addr=decodeURIComponent(u.pathname).match(/([A-Z]+\d+)$/)?.[1];data={values:cellValues[addr]?[[cellValues[addr]]]:[]}}
   }else if(u.pathname.endsWith(':batchUpdate')){
     createdDate=true;data={replies:[{}]};
   }else if(u.pathname.includes('/spreadsheets/')){
     logs.meta++; data={sheets:[{properties:{title:tab,sheetId:0,gridProperties:{columnCount:40,rowCount:1000}}}]};
   } else {logs.full++; throw Error('Unexpected Sheets request: '+url)}
 } else throw Error('Unexpected network request: '+url);
 return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
};
// Evaluating the actual transpiled handler registers it via Deno.serve.
new Function('TextEncoder','Deno','crypto','fetch',parsed.outputText)(TextEncoder,globalThis.Deno,webcrypto,globalThis.fetch);
assert.equal(typeof handler,'function');
async function call(action,student_id='12345678',token='valid'){
 const req=new Request('https://test.supabase.co/functions/v1/faceid-gateway',
  {method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action,student_id})});
 const resp=await handler(req);return {status:resp.status, data:await resp.json()};
}
(async()=>{
 try{
  const first=await call('attendance');
  assert.equal(first.status,200,JSON.stringify(first.data));
  assert.equal(first.data.address,'C6');
  assert.equal(first.data.result,'new');
  const repeated=await call('attendance');
  assert.equal(repeated.data.result,'already');
  assert.equal(logs.writes,1,'never overwrite same attendance');
  const other=await call('attendance','87654321');
  assert.equal(other.data.address,'C7');
  assert.equal(logs.oauth,1,'reuse Google OAuth token');
  assert.equal(logs.meta,1,'reuse metadata within TTL');
  assert.equal(logs.ids,3,'narrow read for every attendance');
  assert.equal(logs.full,0,'must not read A1:ZZZ');
  const read=await call('sheet_check');
  assert.equal(read.data.tab,'HKI');
  assert.equal(logs.locks,3,'sheet_check must not grab write lock');
  duplicate=true;
  const bad=await call('attendance','12345678');
  assert.equal(bad.status,409,'duplicate MSSVs must fail before write');
  assert.equal(logs.writes,2,'no writes on duplicate MSSV');
  duplicate=false; oldDateOnly=true; createdDate=false;
  const dateInsert=await call('attendance','87654321');
  assert.equal(dateInsert.status,200,'new-day insertion must work');
  assert.equal(dateInsert.data.address,'D7','new day follows old date');
  assert.equal(createdDate,true,'new date header inserted');
  expiredUser=true;
  const forbidden=await call('attendance');
  assert.equal(forbidden.status,401,'server must recheck user');
  assert.equal(logs.writes,3);
  console.log('Edge Function integration mock PASS: token/metadata caching, narrow reads, write idempotence, duplicate ID guard, auth denial, nonlocking check');
  console.log(logs);
 }finally {Object.assign(globalThis,oldGlobals)}
})().catch(err=>{console.error(err);process.exitCode=1});
