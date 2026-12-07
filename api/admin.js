const { neon } = require('@neondatabase/serverless');
const crypto = require('node:crypto');
const { handle07, load07 } = require('../lib/admin07');
const { loadFunnel } = require('../lib/funnel');
const statuses=['new','contacted','qualified','converted','closed'];
const mac=(s,key)=>crypto.createHmac('sha256',key).update(s).digest('hex');
const equal=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const password=process.env.ADMIN_PASSWORD, secret=process.env.ADMIN_SESSION_SECRET;
 if(!password||password.length<16||!secret||secret.length<32)return res.status(503).json({error:'Az adminisztráció még nincs konfigurálva.'});
 const cookie=(req.headers.cookie||'').match(/(?:^|;\s*)civis_session=([^;]+)/)?.[1]||'';
 const [expiry,sig]=cookie.split('.');
 const authorized=Number(expiry)>Date.now()&&equal(sig,mac(expiry,secret));
 const body=req.body||{};
 if(req.method==='POST'){
  if(req.headers.origin!==`https://${req.headers.host}`)return res.status(403).json({error:'Érvénytelen kérés.'});
  if(body.action==='login'){
   if(!equal(mac(body.password||'',secret),mac(password,secret)))return res.status(401).json({error:'Hibás jelszó.'});
   const exp=String(Date.now()+8*3600000);res.setHeader('Set-Cookie',`civis_session=${exp}.${mac(exp,secret)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`);return res.json({ok:true});
  }
  if(body.action==='logout'){res.setHeader('Set-Cookie','civis_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');return res.json({ok:true});}
 }
 if(!authorized)return res.status(401).json({error:'Bejelentkezés szükséges.'});
 try{
 const sql=neon(process.env.DATABASE_URL||process.env.STORAGE_URL||process.env.STORAGE_DATABASE_URL);
 if(req.method==='GET'&&(req.query?.document!==undefined||req.query?.export!==undefined)){
  if(req.query.export!==undefined&&!['xlsx','json'].includes(req.query.export))return res.status(400).json({error:'Ismeretlen exportformátum.'});
  return await handle07(req,res,sql,body);
 }
 if(req.method==='POST'&&['offer-save','document-upload','notification-send'].includes(body.action))return await handle07(req,res,sql,body);
 if(req.method==='GET'){const leads=await sql`select * from leads order by created_at desc limit 200`;const counts=await sql`select status,count(*)::int as count from leads group by status`;const clients=await sql`select * from clients order by created_at desc`;const projects=await sql`select p.*, c.name as client_name from projects p left join clients c on c.id=p.client_id order by p.created_at desc`;const tasks=await sql`select t.*,p.title as project_title from tasks t left join projects p on p.id=t.project_id order by t.completed,t.due_at nulls last`;const appointments=await sql`select a.*,c.name as client_name from appointments a left join clients c on c.id=a.client_id order by a.starts_at`;const finances=await sql`select f.*, coalesce((select sum(amount) from project_payments where project_id=f.project_id),0) as paid from project_finances f`;const payments=await sql`select * from project_payments order by paid_on desc`;const websites=await sql`select w.*,c.name as client_name from websites w left join clients c on c.id=w.client_id order by w.name`;const history=await sql`select * from client_history order by created_at desc`;const checklist=await sql`select * from project_checklist order by position,id`;const extras=await load07(sql).catch(error=>{if(error.code==='42P01')return {migrationRequired:true};throw error;});const funnel=await loadFunnel(sql);return res.json({leads,counts,clients,projects,tasks,appointments,finances,payments,websites,history,checklist,funnel,...extras});}
 if(req.method==='POST'){
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const str=(v,n=500)=>typeof v==='string'?v.trim().slice(0,n):'';
 const fail=(msg='Érvénytelen adat.',code=400)=>res.status(code).json({error:msg});
 const done=rows=>rows.length?res.json({ok:true}):fail('A rekord nem található vagy nem módosítható.',409);
 const instant=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v));
 const date=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
 const amount=v=>/^\d{1,12}$/.test(String(v))&&Number.isSafeInteger(Number(v));
 if(body.action==='history-add'&&uuid(body.client_id)&&['call','email','meeting','offer','note'].includes(body.kind)&&str(body.notes,5000))return done(await sql`insert into client_history(client_id,kind,notes) values(${body.client_id},${body.kind},${str(body.notes,5000)}) returning id`);
 if(body.action==='checklist-init'&&uuid(body.project_id)){const titles=['Ügyféligények felmérése','Ajánlat elfogadása','Domain regisztráció','Arculat és grafikai tervezés','Weboldal fejlesztése','Mobilnézet ellenőrzése','Kapcsolati űrlap tesztelése','SEO és GEO beállítások','Google Search Console','Ügyfél jóváhagyása','Élesítés','Projekt átadása'];await sql`insert into project_checklist(project_id,title,position) select ${body.project_id}::uuid,t,ord::int from unnest(${titles}::text[]) with ordinality as x(t,ord) on conflict(project_id,title) do nothing`;return res.json({ok:true});}
 if(body.action==='checklist-add'&&uuid(body.project_id)&&str(body.title))return done(await sql`insert into project_checklist(project_id,title) values(${body.project_id},${str(body.title)}) on conflict do nothing returning id`);
 if(body.action==='checklist-edit'&&uuid(body.id)&&str(body.title))return done(await sql`update project_checklist set title=${str(body.title)} where id=${body.id} returning id`);
 if(body.action==='checklist-toggle'&&uuid(body.id)&&typeof body.completed==='boolean')return done(await sql`update project_checklist set completed=${body.completed} where id=${body.id} returning id`);
 if(body.action==='checklist-delete'&&uuid(body.id))return done(await sql`delete from project_checklist where id=${body.id} returning id`);
 if(body.action==='finance-save'&&uuid(body.project_id)&&amount(body.amount)&&date(body.due_date))return done(await sql`insert into project_finances(project_id,agreed_amount,due_date) values(${body.project_id},${Number(body.amount)},${body.due_date||null}) on conflict(project_id) do update set agreed_amount=excluded.agreed_amount,due_date=excluded.due_date returning project_id`);
 if(body.action==='payment-add'&&uuid(body.project_id)&&amount(body.amount)&&Number(body.amount)>0&&body.paid_on&&date(body.paid_on))return done(await sql`insert into project_payments(project_id,amount,paid_on,notes) values(${body.project_id},${Number(body.amount)},${body.paid_on},${str(body.notes)}) returning id`);
 if(body.action==='website-save'){
 const name=str(body.name),domain=str(body.domain),client=body.client_id||null,dates=[body.domain_expiry,body.maintenance_due,body.warranty_until];
 if(!name||!domain||!dates.every(date)||(client&&!uuid(client))||(body.id&&!uuid(body.id)))return fail();
 const v=[name,domain,client,dates[0]||null,str(body.vercel_url),str(body.database_type),dates[1]||null,dates[2]||null];
 if(body.id)return done(await sql`update websites set name=${v[0]},domain=${v[1]},client_id=${v[2]},domain_expiry=${v[3]},vercel_url=${v[4]},database_type=${v[5]},maintenance_due=${v[6]},warranty_until=${v[7]} where id=${body.id} returning id`);
 return done(await sql`insert into websites(name,domain,client_id,domain_expiry,vercel_url,database_type,maintenance_due,warranty_until) values(${v[0]},${v[1]},${v[2]},${v[3]},${v[4]},${v[5]},${v[6]},${v[7]}) returning id`);
 }
 if(body.action==='task-create'||body.action==='appointment-create'){
 const title=str(body.title), notes=str(body.notes,5000), ref=body.reference||null, time=body.time||null;
 if(!title||(ref&&!uuid(ref))||(time&&!instant(time))||(body.action==='appointment-create'&&!time))return fail();
 if(body.action==='task-create')return done(await sql`insert into tasks(project_id,title,notes,due_at) values(${ref},${title},${notes},${time}) returning id`);
 return done(await sql`insert into appointments(client_id,title,notes,starts_at) values(${ref},${title},${notes},${time}) returning id`);
 }
 if(body.action==='task-toggle'&&uuid(body.id)&&typeof body.completed==='boolean')return done(await sql`update tasks set completed=${body.completed} where id=${body.id} returning id`);
 if(body.action==='task-delete'&&uuid(body.id))return done(await sql`delete from tasks where id=${body.id} returning id`);
 if(body.action==='appointment-delete'&&uuid(body.id))return done(await sql`delete from appointments where id=${body.id} returning id`);
 if(body.action==='appointment-reschedule'&&uuid(body.id)&&instant(body.time))return done(await sql`update appointments set starts_at=${body.time} where id=${body.id} returning id`);
 if(body.action==='edit'&&uuid(body.id)){
 const name=str(body.name),email=str(body.email);if(!name||!/^\S+@\S+\.\S+$/.test(email))return fail();
 return done(await sql`update leads set name=${name},email=${email},phone=${str(body.phone)},company=${str(body.company)},notes=${str(body.notes,5000)} where id=${body.id} returning id`);
 }
 if(body.action==='delete'&&uuid(body.id))return done(await sql`delete from leads where id=${body.id} and not exists(select 1 from clients where lead_id=${body.id}) and not exists(select 1 from appointments where lead_id=${body.id}) returning id`);
 if(body.action==='convert'&&uuid(body.id))return done(await sql`with changed as (update leads set status='converted' where id=${body.id} and status<>'converted' and not exists(select 1 from clients where lead_id=${body.id}) returning *) insert into clients(lead_id,name,email,phone,company,notes) select id,name,email,phone,company,notes from changed returning id`);
 if(body.action==='project-create'&&uuid(body.client_id)){
 const title=str(body.title);if(!title)return fail();const due=str(body.due_date);if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))return fail();
 return done(await sql`insert into projects(client_id,title,description,due_date) values(${body.client_id},${title},${str(body.description,5000)},${due||null}) returning id`);
 }
 if(body.action==='project-status'&&uuid(body.id)&&['planning','proposal','development','review','delivered','closed'].includes(body.status))return done(await sql`update projects set status=${body.status} where id=${body.id} returning id`);
 }
 if(req.method==='POST'&&body.action==='status'&&statuses.includes(body.status)&&body.status!=='converted'&&/^[0-9a-f-]{36}$/i.test(body.id||'')){const rows=await sql`update leads set status=${body.status} where id=${body.id} and status<>'converted' returning id`;return res.status(rows.length?200:404).json({ok:!!rows.length});}
 return res.status(400).json({error:'Érvénytelen művelet.'});
 }catch(e){if(res.headersSent)return;console.error('Admin request failed',e.code||e.name);return res.status(500).json({error:'A művelet átmenetileg nem sikerült.'});}
};
