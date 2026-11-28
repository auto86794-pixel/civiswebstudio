const form = document.querySelector('#projekt-urlap');
const redirect = document.createElement('input');
redirect.type = 'hidden'; redirect.name = '_next';
redirect.value = new URL('/koszonjuk.html', location.origin).href;
form.append(redirect);
const steps = [...form.querySelectorAll('.wizard-step')];
const bars = [...form.querySelectorAll('.wizard-progress span')];
const back = document.querySelector('#wizard-back');
const next = document.querySelector('#wizard-next');
const submit = document.querySelector('#wizard-submit');
let current = 0;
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
 sending=true;submit.disabled=true;back.disabled=true;feedback.textContent='Mentés folyamatban…';
 try{const r=await fetch('/api/lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'A mentés nem sikerült.');feedback.textContent='Az igényfelmérés mentve. E-mail továbbítása…';form.action='https://formsubmit.co/infociviswebstudio@gmail.com';HTMLFormElement.prototype.submit.call(form);}
 catch(err){feedback.textContent=err.message||'Kapcsolati hiba. Próbáld újra.';sending=false;submit.disabled=false;back.disabled=false;}
});
document.querySelectorAll('a[data-service]').forEach(link=>link.addEventListener('click',()=>{const radio=[...form.querySelectorAll('[name="service"]')].find(x=>x.value===link.dataset.service);if(radio)radio.checked=true;show(0);}));
show(0);
