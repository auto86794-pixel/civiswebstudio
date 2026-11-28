const { neon } = require('@neondatabase/serverless');
const crypto = require('node:crypto');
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
 if(req.method==='GET'){const leads=await sql`select * from leads order by created_at desc limit 200`;const counts=await sql`select status,count(*)::int as count from leads group by status`;return res.json({leads,counts});}
 if(req.method==='POST'&&body.action==='status'&&statuses.includes(body.status)&&/^[0-9a-f-]{36}$/i.test(body.id||'')){const rows=await sql`update leads set status=${body.status} where id=${body.id} returning id`;return res.status(rows.length?200:404).json({ok:!!rows.length});}
 return res.status(400).json({error:'Érvénytelen művelet.'});
 }catch(e){return res.status(500).json({error:'Adatbázis-hiba.'});}
};
