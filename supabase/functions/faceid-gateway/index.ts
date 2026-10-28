// Taekwondo UIT V4 Cloud Gateway: Supabase Auth JWT required for EVERY operation.
// No anonymous pairing; Google credential and Face ID data key live only in server secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET_MAX = 9_000_000;
const TZ = 'Asia/Ho_Chi_Minh';
const textEncoder = new TextEncoder();
function env(name: string): string { return Deno.env.get(name) ?? ''; }
function secureKey(): string {
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { return JSON.parse(env('SUPABASE_SECRET_KEYS')).default as string; } catch { return ''; }
}
const baseUrl = env('SUPABASE_URL');
const adminKey = secureKey();
if (!baseUrl || !adminKey) throw new Error('Missing Supabase server secrets');
const db = createClient(baseUrl, adminKey, { auth: { persistSession: false } });

class AppError extends Error { constructor(message:string, public status=400) { super(message); } }
function answer(data: unknown, status=200): Response {
 return new Response(JSON.stringify(data), { status, headers: {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'} });
}
function b64url(input:Uint8Array | string): string {
 const bytes = typeof input === 'string' ? textEncoder.encode(input) : input;
 let b=''; for(const v of bytes) b += String.fromCharCode(v);
 return btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
}
async function sha(value:string):Promise<string>{
 const d = new Uint8Array(await crypto.subtle.digest('SHA-256',textEncoder.encode(value)));
 return Array.from(d).map(n=>n.toString(16).padStart(2,'0')).join('');
}
function requireText(v:unknown,label:string,max=100):string {
 if(typeof v!=='string'||!v.trim()||v.length>max) throw new AppError('Invalid '+label);
 return v.trim();
}
function col(n:number):string {
 let s=''; while(n>0){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;
}
function colNum(x:string):number {
 let n=0; for(const c of x.toUpperCase()) { if(c<'A'||c>'Z') throw new AppError('Invalid column'); n=n*26+c.charCodeAt(0)-64; }
 return n;
}
function quoteTab(tab:string):string {return "'"+tab.replace(/'/g,"''")+"'";}
function vnDate():string {
 const parts = new Intl.DateTimeFormat('en-GB',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric'}).formatToParts(new Date());
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value])); return `${p.day}/${p.month}/${p.year}`;
}
function datesEqual(value:string,today:string):boolean {
 const s = String(value??''); const [dd,mm,yyyy]=today.split('/');
 const dmy=/(?:^|[^\d])(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}))?(?!\d)/g;
 const iso=/(?:^|[^\d])(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})(?!\d)/g;
 let match:RegExpExecArray|null;
 while((match=iso.exec(s))) if(+match[1]===+yyyy&&+match[2]===+mm&&+match[3]===+dd)return true;
 while((match=dmy.exec(s))) if(+match[1]===+dd&&+match[2]===+mm&&(!match[3]||+match[3]===+yyyy))return true;
 return false;
}
async function authorizedUser(req:Request){
 const bearer=req.headers.get('Authorization')??'';
 if(!/^Bearer\s+\S+$/i.test(bearer))throw new AppError('Chưa đăng nhập',401);
 const token=bearer.replace(/^Bearer\s+/i,'').trim();
 // Auth server verifies the JWT; never trust roles in client JSON/JWT metadata.
 const {data:identity,error:authError}=await db.auth.getUser(token);
 if(authError||!identity.user)throw new AppError('Phiên đăng nhập không hợp lệ',401);
 const {data,error}=await db.from('tk_app_users')
   .select('user_id,role,active').eq('user_id',identity.user.id).maybeSingle();
 if(error||!data||!data.active)throw new AppError('Tài khoản chưa được cấp quyền hoặc đã bị khóa',403);
 return {id:data.user_id as string,role:data.role as string};
}
function manager(user:{role:string}){
 if(user.role!=='manager')throw new AppError('Chỉ tài khoản quản lý được sửa Face ID',403);
}
// Google OAuth access tokens are reusable for approximately one hour. Keep the
// token only in the warm Edge Function isolate (never in a response or database).
// Cache requests in flight too, so concurrent authorized calls do not sign a
// fresh service-account JWT for every person who scans the camera.
let cachedGoogleToken: {value:string; expiresAt:number}|null=null;
let inflightGoogleToken:Promise<string>|null=null;
async function googleToken():Promise<string>{
 if(cachedGoogleToken && Date.now()<cachedGoogleToken.expiresAt)return cachedGoogleToken.value;
 if(inflightGoogleToken)return await inflightGoogleToken;
 const operation=issueGoogleToken();
 inflightGoogleToken=operation;
 try{return await operation;}finally{if(inflightGoogleToken===operation)inflightGoogleToken=null;}
}
async function issueGoogleToken():Promise<string>{
 let raw=env('GOOGLE_SERVICE_ACCOUNT_JSON_B64');
 if(!raw)throw new AppError('Google credential not configured on server',503);
 let cred:any;try{cred=JSON.parse(atob(raw));}catch{throw new AppError('Malformed server Google credential',503);}
 if(!cred.client_email||!cred.private_key)throw new AppError('Google credential missing fields',503);
 const pem=cred.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
 const der=Uint8Array.from(atob(pem),c=>c.charCodeAt(0));
 const pk=await crypto.subtle.importKey('pkcs8',der,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const now=Math.floor(Date.now()/1000);
 const header=b64url(JSON.stringify({alg:'RS256',typ:'JWT'}));
 const payload=b64url(JSON.stringify({iss:cred.client_email,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3000}));
 const unsigned=header+'.'+payload;
 const signature=new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pk,textEncoder.encode(unsigned)));
 const body=new URLSearchParams({'grant_type':'urn:ietf:params:oauth:grant-type:jwt-bearer','assertion':unsigned+'.'+b64url(signature)});
 const resp=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
 if(!resp.ok)throw new AppError('Cannot obtain Google access token: '+resp.status,502);
 const tokenData=await resp.json();
 if(typeof tokenData.access_token!=='string'||!tokenData.access_token)throw new AppError('Google did not issue an access token',502);
 const expires=Number(tokenData.expires_in||3600);
 cachedGoogleToken={value:tokenData.access_token,
   expiresAt:Date.now()+Math.max(30,Math.min(expires-90,3300))*1000};
 return tokenData.access_token;
}
async function sheets(method:string,path:string,token:string,body?:unknown):Promise<any>{
 const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 // Drop a rejected token; a later explicit user action may obtain a fresh one.
 // Do not blindly repeat a write because request outcome may be uncertain.
 if(r.status===401)cachedGoogleToken=null;
 if(!r.ok) throw new AppError('Google Sheets HTTP '+r.status+': '+(await r.text()).slice(0,170),502);
 return await r.json();
}
type SheetConfig={spreadsheet_id:string,tab:string,version:number};
function validateSheetId(input:unknown):string {
 const value=requireText(input,'Google Sheet link/ID',500);
 const parsed=value.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,150})(?:[/?#].*)?$/);
 const id=parsed?parsed[1]:value;
 if(!/^[A-Za-z0-9_-]{20,150}$/.test(id))throw new AppError('Link Google Sheet/ID không hợp lệ',400);
 return id;
}
function validateTab(input:unknown):string {
 const tab=requireText(input,'tab',90);
 if(/[\u0000-\u001f\u007f]/.test(tab))throw new AppError('Tên tab có ký tự không hợp lệ');
 return tab;
}
async function currentSheet():Promise<SheetConfig>{
 const {data,error}=await db.from('tk_sheet_settings')
   .select('spreadsheet_id,tab_name,version').eq('id',1).single();
 if(error||!data)throw new AppError('Chưa chạy SQL 003_sheet_switch_manager.sql trong Supabase',503);
 return {spreadsheet_id:String(data.spreadsheet_id),tab:String(data.tab_name),version:Number(data.version)};
}
// Metadata is stable during an attendance burst. Keep only a very short TTL
// and invalidate it whenever this Function changes the sheet dimensions.
let cachedSheetMetadata:{key:string;value:any;expiresAt:number}|null=null;
async function sheetAccess(target?:{spreadsheet_id:string,tab:string}){
 const setting=target||await currentSheet();
 const spreadsheet=validateSheetId(setting.spreadsheet_id);
 const tab=validateTab(setting.tab);
 const gtoken=await googleToken();
 const base=encodeURIComponent(spreadsheet);
 const key=spreadsheet+'/'+tab;
 const now=Date.now();
 let tabObj:any;
 if(cachedSheetMetadata?.key===key && now<cachedSheetMetadata.expiresAt){
   tabObj=cachedSheetMetadata.value;
 } else {
   const metadata=await sheets('GET',base+'?fields=sheets(properties(title,sheetId,gridProperties(columnCount,rowCount)))',gtoken);
   tabObj=metadata.sheets?.map((x:any)=>x.properties).find((x:any)=>x.title===tab);
   if(!tabObj)throw new AppError('Không tìm thấy tab "'+tab+'" trên Sheet này',409);
   cachedSheetMetadata={key,value:tabObj,expiresAt:now+20_000};
 }
 return {spreadsheet,base,tab,tabObj,gtoken};
}
// Read-only preview. Verifies that Service Account can open this exact tab,
// headers match the established A/B/C + rows 5/6 layout, and MSSVs are unique.
// Does not create dates, edit data, or alter Cloud configuration.
async function previewDestination(spreadsheet_id:string,tab:string){
 const ctx=await sheetAccess({spreadsheet_id,tab});
 const grid=await gridRead(ctx);
 const header=Number(env('SHEET_DATE_HEADER_ROW')||'5');
 const start=colNum(env('SHEET_DATE_START_COLUMN')||'C');
 const startRow=Number(env('SHEET_PERSON_START_ROW')||'6');
 const idCol=colNum(env('SHEET_ID_COLUMN')||'B')-1;
 const nameCol=colNum(env('SHEET_NAME_COLUMN')||'A')-1;
 const dayHeaders=grid[header-1]||[];
 if(!dayHeaders.slice(start-1).some(v=>/(?:\d{1,2}[\/.-]\d{1,2}|\d{4}[\/.-]\d{1,2})/.test(String(v))))
   throw new AppError('Sheet chưa có cột ngày ở hàng '+header+' (từ cột '+col(start)+'). Hãy thêm một ngày như 27/10/2026.',409);
 const ids=new Set<string>(); let people=0; let lastRow=startRow-1;
 for(let i=startRow-1;i<grid.length;i++){
   const row=grid[i]||[];
   const sid=String(row[idCol]||'').trim();
   const name=String(row[nameCol]||'').trim();
   if(!sid && !name)continue;
   if(!sid||!name)throw new AppError('Dòng '+(i+1)+' thiếu họ tên hoặc MSSV',409);
   if(!/^[A-Za-z0-9_-]{1,32}$/.test(sid))throw new AppError('MSSV không hợp lệ ở dòng '+(i+1),409);
   if(ids.has(sid))throw new AppError('MSSV bị trùng trong Sheet: '+sid,409);
   ids.add(sid);people++;lastRow=i+1;
 }
 const headerFields=dayHeaders.slice(start-1).map(String);
 const fingerprint=await sha(JSON.stringify({spreadsheet_id,tab,headerFields,people:[...ids].sort()}));
 return {spreadsheet_id,tab,people_count:people,last_person_row:lastRow,
         date_headers:headerFields.filter(v=>v.trim()).length,
         fingerprint,empty_warning:people===0};
}
async function gridRead(ctx:any):Promise<string[][]>{
 const range=encodeURIComponent(`${quoteTab(ctx.tab)}!A1:ZZZ`);
 const data=await sheets('GET',ctx.base+'/values/'+range+'?valueRenderOption=FORMATTED_VALUE',ctx.gtoken);
 return (data.values||[]) as string[][];
}
// The attendance fast path needs only student IDs and date headers. Reading
// A1:ZZZ for every single attendance request previously transferred the ENTIRE
// attendance history, which grows with every training day.
async function attendanceGridRead(ctx:any):Promise<string[][]>{
 const head=Number(env('SHEET_DATE_HEADER_ROW')||'5');
 const firstPerson=Number(env('SHEET_PERSON_START_ROW')||'6');
 const idColumn=(env('SHEET_ID_COLUMN')||'B').toUpperCase();
 const dateColumn=(env('SHEET_DATE_START_COLUMN')||'C').toUpperCase();
 const base=quoteTab(ctx.tab)+'!';
 const ranges=[`${base}${idColumn}${firstPerson}:${idColumn}`,
               `${base}${dateColumn}${head}:ZZZ${head}`];
 const query=ranges.map(r=>'ranges='+encodeURIComponent(r)).join('&');
 const data=await sheets('GET',ctx.base+'/values:batchGet?'+query+
      '&valueRenderOption=FORMATTED_VALUE',ctx.gtoken);
 const values=data.valueRanges||[];
 const ids=(values[0]?.values||[]) as string[][];
 const header=(values[1]?.values?.[0]||[]) as string[];
 const grid:string[][]=Array.from({length:Math.max(head,firstPerson-1+ids.length)},()=>[]);
 const idIndex=colNum(idColumn)-1;
 const dateIndex=colNum(dateColumn)-1;
 for(let i=0;i<ids.length;i++)grid[firstPerson-1+i][idIndex]=String(ids[i]?.[0]??'');
 for(let j=0;j<header.length;j++)grid[head-1][dateIndex+j]=String(header[j]??'');
 return grid;
}
function targetRow(grid:string[][],sid:string):number {
 const start=Number(env('SHEET_PERSON_START_ROW')||'6');const idcol=colNum(env('SHEET_ID_COLUMN')||'B')-1;
 const rows:number[]=[];
 for(let r=start-1;r<grid.length;r++)if(String(grid[r]?.[idcol]||'').trim()===sid)rows.push(r+1);
 if(rows.length!==1)throw new AppError(rows.length?'Duplicate MSSV in Sheet':'MSSV not in Sheet',409);
 return rows[0];
}
function dateCol(grid:string[][],today:string):number|undefined {
 const head=Number(env('SHEET_DATE_HEADER_ROW')||'5');const start=colNum(env('SHEET_DATE_START_COLUMN')||'C');
 const row=grid[head-1]||[];const matches:number[]=[];
 for(let i=start-1;i<row.length;i++)if(datesEqual(String(row[i]||''),today))matches.push(i+1);
 if(matches.length>1)throw new AppError('Duplicate date columns detected',409);
 return matches[0];
}
async function ensureDate(ctx:any,grid:string[][]):Promise<{date:string,column:number,created:boolean,grid:string[][]}>{
 const date=vnDate();let c=dateCol(grid,date);
 if(c)return {date,column:c,created:false,grid};
 const header=Number(env('SHEET_DATE_HEADER_ROW')||'5');const start=colNum(env('SHEET_DATE_START_COLUMN')||'C');
 const h=grid[header-1]||[];
 let last=-1;
 // Never insert into an ambiguous header: require at least one date-formatted existing column.
 for(let i=start-1;i<h.length;i++)if(/(?:\d{1,2}[\/.-]\d{1,2}|\d{4}[\/.-]\d{1,2})/.test(String(h[i]||'')))last=i;
 if(last===-1)throw new AppError('No date-formatted header found; refuse automatic insertion',409);
 c=last+2; // 1-based column immediately following last date
 const gridCount=ctx.tabObj.gridProperties.columnCount||26;
 if(c>gridCount){
   await sheets('POST',ctx.base+':batchUpdate',ctx.gtoken,{requests:[{appendDimension:{sheetId:ctx.tabObj.sheetId,dimension:'COLUMNS',length:c-gridCount}}]});
 } else {
   await sheets('POST',ctx.base+':batchUpdate',ctx.gtoken,{requests:[{insertDimension:{range:{sheetId:ctx.tabObj.sheetId,dimension:'COLUMNS',startIndex:c-1,endIndex:c},inheritFromBefore:true}}]});
 }
 const range=encodeURIComponent(`${quoteTab(ctx.tab)}!${col(c)}${header}`);
 await sheets('PUT',ctx.base+'/values/'+range+'?valueInputOption=RAW',ctx.gtoken,{range:`${quoteTab(ctx.tab)}!${col(c)}${header}`,majorDimension:'ROWS',values:[[date]]});
 cachedSheetMetadata=null;
 const updated=await attendanceGridRead(ctx);
 const verified=dateCol(updated,date);
 if(verified!==c)throw new AppError('Date inserted but header check failed',409);
 return {date,column:c,created:true,grid:updated};
}
async function sheetLock<T>(callback:()=>Promise<T>):Promise<T>{
 const owner=crypto.randomUUID();
 const {data,error}=await db.rpc('tk_take_sheet_lock',{p_owner:owner});
 if(error)throw new AppError('Cannot acquire Sheet lock: '+error.message,503);
 if(!data)throw new AppError('Sheet busy, try again in a few seconds',423);
 try {return await callback();} finally {await db.rpc('tk_free_sheet_lock',{p_owner:owner});}
}
async function sheetOp(action:string,body:any,role:string):Promise<unknown>{
 // A read-only connectivity test must not block (or be blocked by) attendance.
 if(action==='sheet_check'){
   const current=await currentSheet();
   const ctx=await sheetAccess({spreadsheet_id:current.spreadsheet_id,tab:current.tab});
   const grid=await attendanceGridRead(ctx);
   return {ok:true,tab:ctx.tab,spreadsheet_id:ctx.spreadsheet,people_rows:grid.length,sheet:current};
 }
 return await sheetLock(async()=>{
   const ctx=await sheetAccess();
   let grid=action==='attendance'?await attendanceGridRead(ctx):await gridRead(ctx);
   const sid=requireText(body.student_id,'student_id',32);
   if(!/^[A-Za-z0-9_-]+$/.test(sid))throw new AppError('Invalid MSSV format');
   if(action==='attendance'){
     const row=targetRow(grid,sid);
     const dateInfo=await ensureDate(ctx,grid);
     grid=dateInfo.grid;
     const addr=`${col(dateInfo.column)}${row}`;
     const dest=encodeURIComponent(`${quoteTab(ctx.tab)}!${addr}`);
     const old=await sheets('GET',ctx.base+'/values/'+dest+'?valueRenderOption=FORMULA',ctx.gtoken);
     const oldval=String(old.values?.[0]?.[0]??'').trim();
     if(oldval==='1')return {result:'already',address:addr,col:dateInfo.column,date:dateInfo.date};
     if(oldval!=='')throw new AppError('Attendance cell not empty; no overwrite: '+addr,409);
     await sheets('PUT',ctx.base+'/values/'+dest+'?valueInputOption=RAW',ctx.gtoken,{range:`${quoteTab(ctx.tab)}!${addr}`,majorDimension:'ROWS',values:[[1]]});
     return {result:'new',address:addr,col:dateInfo.column,date:dateInfo.date};
   }
   if(role!=='manager')throw new AppError('Manager role required',403);
   const name=requireText(body.name,'name',120);
   const start=Number(env('SHEET_PERSON_START_ROW')||'6'); const idcol=colNum(env('SHEET_ID_COLUMN')||'B')-1;
   const namecol=colNum(env('SHEET_NAME_COLUMN')||'A')-1;
   let found:number[]=[];
   for(let i=start-1;i<grid.length;i++)if(String(grid[i]?.[idcol]||'').trim()===sid)found.push(i+1);
   if(found.length>1)throw new AppError('Duplicate MSSV in Sheet',409);
   if(found.length===1){
     const current=String(grid[found[0]-1]?.[namecol]||'');
     if(current.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu,'')!==name.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu,''))throw new AppError('MSSV belongs to different name: '+current,409);
     return {state:'already',row:found[0]};
   }
   let last=start-1;for(let i=start-1;i<grid.length;i++)if(grid[i]?.some(v=>String(v).trim()!==''))last=i+1;
   const row=last+1;
   if(action==='person_plan')return {state:'new',row};
   if(body.expected_row!==row)throw new AppError('Sheet changed since confirmation; preview again',409);
   if(row>(ctx.tabObj.gridProperties.rowCount||1000)){
     await sheets('POST',ctx.base+':batchUpdate',ctx.gtoken,{requests:[{appendDimension:{sheetId:ctx.tabObj.sheetId,dimension:'ROWS',length:row-(ctx.tabObj.gridProperties.rowCount||1000)}}]});
   }
   // Only safe on A:name and B:MSSV layout, configured server-side.
   if(namecol!==0||idcol!==1)throw new AppError('Server configured for unsupported person columns',503);
   const range=encodeURIComponent(`${quoteTab(ctx.tab)}!A${row}:B${row}`);
   await sheets('PUT',ctx.base+'/values/'+range+'?valueInputOption=RAW',ctx.gtoken,{range:`${quoteTab(ctx.tab)}!A${row}:B${row}`,majorDimension:'ROWS',values:[[name,sid]]});
   return {state:'added',row};
 });
}
Deno.serve(async(req)=>{
 try{
   if(req.method!=='POST')throw new AppError('POST required',405);
   const size=Number(req.headers.get('content-length')||'0');
   if(size>BUCKET_MAX+1024)throw new AppError('Payload too large',413);
   const raw=await req.text(); if(raw.length>BUCKET_MAX+1024)throw new AppError('Payload too large',413);
   let body:any;try{body=JSON.parse(raw);}catch{throw new AppError('JSON required');}
   const action=requireText(body.action,'action',36);
   const user=await authorizedUser(req);
   // Initial app boot: one authorized request rather than 3+ sequential
   // status / vault_key / status / face_get requests. Permission is checked
   // before any biometric data or key is returned. Never cache this response.
   if(action==='bootstrap'){
     const rawKey=env('FACEID_DATA_KEY_B64');
     if(!rawKey || !/^[A-Za-z0-9+/]{43}=$/.test(rawKey))throw new AppError('Server chưa cấu hình khóa Face ID',503);
     // Fast path for a laptop with a fully synchronized local registry.
     // The version is only a hint, not proof of authorization. Always validate
     // Supabase Auth and tk_app_users first (see authorizedUser above).
     const known=body.known_version;
     const hasKnown=Number.isSafeInteger(known) && known>=0;
     const [faceResult, sheet]=await Promise.all([
       db.from('tk_face_state')
         .select(hasKnown?'version,updated_at':'version,ciphertext,updated_at')
         .eq('id',1).single(),
       currentSheet()
     ]);
     if(faceResult.error || !faceResult.data)throw new AppError('Chưa có bảng Face ID Cloud',503);
     const face=faceResult.data as {version:number,ciphertext?:string|null,updated_at:string};
     const basic={ok:true,user_id:user.id,role:user.role,key:rawKey,
       version:face.version,updated_at:face.updated_at,sheet};
     if(hasKnown && known===face.version){
       // No biometric payload: client verifies local hashes before reuse.
       return answer({...basic,snapshot_unchanged:true});
     }
     if(hasKnown){
       const {data:latest,error}=await db.from('tk_face_state')
         .select('version,ciphertext,updated_at').eq('id',1).single();
       if(error||!latest)throw new AppError('Không tải được Face ID Cloud',503);
       return answer({...basic,version:latest.version,updated_at:latest.updated_at,
                      ciphertext:latest.ciphertext});
     }
     return answer({...basic,ciphertext:face.ciphertext??null});
   }
   if(action==='vault_key'){
     const raw=env('FACEID_DATA_KEY_B64');
     if(!raw || !/^[A-Za-z0-9+/]{43}=$/.test(raw))throw new AppError('Server chưa cấu hình khóa Face ID',503);
     return answer({ok:true,key:raw});
   }
   if(action==='status'){
     const {data,error}=await db.from('tk_face_state').select('version,updated_at').eq('id',1).single();
     if(error)throw new AppError(error.message,502);
     return answer({ok:true,user_id:user.id,role:user.role,version:data.version,
                    updated_at:data.updated_at,sheet:await currentSheet()});
   }
   if(action==='sheet_preview'){
     manager(user);
     const spreadsheet_id=validateSheetId(body.spreadsheet_id);
     const tab=validateTab(body.tab);
     const [target,current]=await Promise.all([previewDestination(spreadsheet_id,tab),currentSheet()]);
     return answer({ok:true,...target,expected_version:current.version,current_sheet:current});
   }
   if(action==='sheet_switch'){
     manager(user);
     const spreadsheet_id=validateSheetId(body.spreadsheet_id);
     const tab=validateTab(body.tab);
     const expected=body.expected_version;
     if(!Number.isSafeInteger(expected)||expected<1)throw new AppError('Phiên bản cấu hình Sheet không hợp lệ');
     const fingerprint=requireText(body.fingerprint,'mã kiểm tra Sheet',64);
     if(!/^[a-f0-9]{64}$/.test(fingerprint))throw new AppError('Mã kiểm tra Sheet không hợp lệ');
     return answer(await sheetLock(async()=>{
       const current=await currentSheet();
       if(current.version!==expected)throw new AppError('Một quản lý khác đã đổi Sheet. Hãy kiểm tra lại trước khi lưu.',409);
       const target=await previewDestination(spreadsheet_id,tab);
       if(target.fingerprint!==fingerprint)throw new AppError('Sheet đã thay đổi từ lúc kiểm tra. Hãy bấm Kiểm tra lại.',409);
       const {data,error}=await db.rpc('tk_sheet_settings_compare_swap',{
         p_expected:expected,p_spreadsheet_id:spreadsheet_id,p_tab:tab,p_actor:user.id});
       if(error)throw new AppError('Không lưu được cấu hình: '+error.message,409);
       cachedSheetMetadata=null;
       return {ok:true,unchanged:Boolean(data.unchanged),sheet:{spreadsheet_id,tab,version:Number(data.version)}};
     }));
   }
   if(action==='face_get'){
     const {data,error}=await db.from('tk_face_state').select('version,ciphertext').eq('id',1).single();
     if(error)throw new AppError(error.message,502);
     return answer({ok:true,version:data.version,ciphertext:data.ciphertext});
   }
   if(action==='face_put'){
     manager(user);
     const ciphertext=requireText(body.ciphertext,'ciphertext',BUCKET_MAX);
     let snapshot:any;try{snapshot=JSON.parse(ciphertext);}catch{throw new AppError('Invalid JSON snapshot');}
     if(snapshot.format!=='faceid-encrypted-snapshot'||snapshot.version!==2)throw new AppError('Requires encrypted V4 snapshot');
     const expected=body.expected_version;
     if(!Number.isSafeInteger(expected)||expected<0)throw new AppError('Invalid version');
     const {data,error}=await db.rpc('tk_face_compare_swap',{p_expected:expected,p_ciphertext:ciphertext});
     if(error)throw new AppError(error.message.includes('VERSION_CONFLICT')?'Cloud updated by another laptop; retry sync':error.message,409);
     return answer({ok:true,version:Number(data)});
   }
   if(action==='sheet_check'||action==='attendance'||action==='person_plan'||action==='person_add'){
     if(action.startsWith('person_'))manager(user);
     const result=await sheetOp(action,body,user.role);
     return answer({ok:true,...(result as object)});
   }
   throw new AppError('Unknown action',404);
 } catch(e){
   const err=e instanceof AppError?e:new AppError('Internal error; check Edge Function logs',500);
   if(!(e instanceof AppError))console.error(e);
   return answer({ok:false,error:err.message},err.status);
 }
});
