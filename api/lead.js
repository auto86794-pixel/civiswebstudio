const {neon}=require('@neondatabase/serverless');
const { notificationsConfigured, sendNotification }=require('../lib/notifications');
const allowed={service:['Új weboldal','Meglévő weboldal megújítása','Egyedi webapp','Még nem tudom'],goal:['Új ügyfelek szerzése','Szolgáltatások bemutatása','Online jelenlét kialakítása','Munkafolyamatok digitalizálása'],timing:['Minél hamarabb','Egy hónapon belül','1–3 hónapon belül','Egyelőre tájékozódom'],features:['Kapcsolatfelvételi űrlap','Időpontfoglalás','Adminfelület','Képgaléria','Egyedi funkciók','Még nem tudom'],businessStatus:['Igen, már működik','Most indítom','Még csak tervezem'],websiteStatus:['Nincs még weboldalam','Van, de megújítanám','Van, és továbbfejleszteném']};
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'Nem támogatott művelet.'});
 if(req.headers.origin!==`https://${req.headers.host}`)return res.status(403).json({error:'Érvénytelen kérés.'});
 if(!String(req.headers['content-type']||'').includes('application/json'))return res.status(400).send('A kérdőív frissítése szükséges. Nyisd meg újra a főoldalt, majd próbáld újra.');
 const b=req.body||{}; const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
 const name=clean(b.name,100),email=clean(b.email,254),phone=clean(b.phone,40),company=clean(b.business,150),activity=clean(b.activity,300),notes=clean(b.message,3000);
 if(b.website)return res.status(400).json({error:'Érvénytelen kérés.'});
 if(name.length<2||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||b.contact_consent!=='Igen'||!['service','goal','timing'].every(k=>allowed[k].includes(b[k]))||!Array.isArray(b.features)||b.features.length>6||!b.features.every(v=>allowed.features.includes(v))||(b.business_status&&!allowed.businessStatus.includes(b.business_status))||(b.website_status&&!allowed.websiteStatus.includes(b.website_status))||! /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.id||''))return res.status(400).json({error:'Kérjük, ellenőrizd a megadott adatokat.'});
 try{const sql=neon(process.env.DATABASE_URL||process.env.STORAGE_URL||process.env.STORAGE_DATABASE_URL);const answers=JSON.stringify({'Vállalkozás állapota':b.business_status||'Nincs megadva','Tevékenység':activity||'Nincs megadva','Jelenlegi weboldal':b.website_status||'Nincs megadva','Cél':b.goal,'Funkciók':b.features.join(', ')||'Nincs megadva','Indítás':b.timing,'Kapcsolatfelvételi hozzájárulás':'Igen'});const inserted=await sql`insert into leads(id,name,email,phone,company,project_type,answers,notes) values(${b.id},${name},${email},${phone},${company},${b.service},${answers}::jsonb,${notes}) on conflict(id) do nothing returning id`;
 if(inserted.length&&notificationsConfigured()){
   await sendNotification('Új érdeklődő · Cívis Webstúdió', [
     'Új érdeklődő érkezett a weboldalról.',
     'Név · '+name,
     'E-mail · '+email,
     phone && 'Telefon · '+phone,
     company && 'Vállalkozás · '+company,
     b.business_status && 'Vállalkozás állapota · '+b.business_status,
     activity && 'Tevékenység · '+activity,
     b.website_status && 'Jelenlegi weboldal · '+b.website_status,
     'Szolgáltatás · '+b.service,
     'Projekt célja · '+b.goal,
     'Tervezett indulás · '+b.timing,
     'Kért funkciók · '+(b.features.join(', ') || 'Nincs megadva'),
     notes && 'Üzenet:\n'+notes,
     'Megnyitás: https://'+req.headers.host+'/admin'
   ].filter(Boolean).join('\n'));
 }
 return res.json({ok:true});}catch(e){console.error('lead insert failed',e.code||e.name);return res.status(503).json({error:'A mentés átmenetileg nem sikerült. Kérjük, próbáld újra.'});}
};
