const form = document.querySelector('#projekt-urlap');
const steps = [...form.querySelectorAll('.wizard-step')];
const bars = [...form.querySelectorAll('.wizard-progress span')];
const back = document.querySelector('#wizard-back');
const next = document.querySelector('#wizard-next');
const submit = document.querySelector('#wizard-submit');
let current = 0;
let fromOnlineChecker = false;
try {
  const handoff = JSON.parse(sessionStorage.getItem('cwsOnlineCheck') || 'null');
  sessionStorage.removeItem('cwsOnlineCheck');
  if (handoff && typeof handoff === 'object') {
    for (const field of ['service', 'goal']) {
      const option = [...form.querySelectorAll(`[name="${field}"]`)].find(input => input.value === handoff[field]);
      if (option) option.checked = true;
    }
    const business = form.querySelector('[name="business"]');
    if (business && typeof handoff.business === 'string') business.value = handoff.business.slice(0, 150);
    const message = form.querySelector('[name="message"]');
    if (message && typeof handoff.message === 'string') message.value = handoff.message.slice(0, 2500);
    const notice = document.createElement('p');
    notice.className = 'caption';
    notice.setAttribute('role', 'status');
    notice.textContent = 'Az online jelenlét-ellenőrző összefoglalóját betöltöttük a kérdőívbe. Beküldés előtt a válaszaidat még átnézheted és módosíthatod.';
    document.querySelector('#wizard-status').after(notice);
    fromOnlineChecker = true;
    fetch('/api/funnel', {
      method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({event:'project_open'})
    }).catch(() => {});
  }
} catch (_) {
  // The contact form remains usable when browser session storage is disabled.
}
function show(i, focus = false) {
  current = i;
  steps.forEach((step,j)=>{step.hidden=j!==i;});
  bars.forEach((bar,j)=>bar.classList.toggle('active',j<=i));
  document.querySelector('#wizard-status').textContent = `${i+1} / ${steps.length}. lépés`;
  back.hidden=i===0; next.hidden=i===steps.length-1; submit.hidden=!next.hidden;
  if(focus) {const legend=steps[i].querySelector('legend'); legend.tabIndex=-1; legend.focus();}
}
function valid(i){for(const input of steps[i].querySelectorAll('input,textarea,select')){if(!input.checkValidity()){input.reportValidity();return false;}}return true;}
next.addEventListener('click',()=>{if(valid(current))show(current+1,true);});
back.addEventListener('click',()=>show(current-1,true));
form.addEventListener('invalid',e=>{const i=steps.findIndex(s=>s.contains(e.target));if(i>=0&&i!==current)show(i);},true);
let sending=false, requestId=null;
const feedback=document.createElement('p');feedback.setAttribute('role','alert');form.append(feedback);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(sending)return;
 if(current<steps.length-1){if(valid(current))show(current+1,true);return;}
 for(let i=0;i<steps.length;i++){if(!valid(i)){show(i);return;}}
 const features=[...form.querySelectorAll('[name="feature_option"]:checked')].map(x=>x.value);
 document.querySelector('#wizard-features').value=features.join(', ')||'Nincs megadva';
 const data=Object.fromEntries(new FormData(form));data.features=features;data.id=requestId||(requestId=crypto.randomUUID());
 if(fromOnlineChecker)data.source='online_checker';
 sending=true;submit.disabled=true;back.disabled=true;feedback.textContent='Mentés folyamatban…';
 try{const r=await fetch('/api/lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'A mentés nem sikerült.');location.assign('/koszonjuk.html');}
 catch(err){feedback.textContent=err.message||'Kapcsolati hiba. Próbáld újra.';sending=false;submit.disabled=false;back.disabled=false;}
});
document.querySelectorAll('a[data-service]').forEach(link=>link.addEventListener('click',()=>{const radio=[...form.querySelectorAll('[name="service"]')].find(x=>x.value===link.dataset.service);if(radio)radio.checked=true;show(0);}));
show(0);
