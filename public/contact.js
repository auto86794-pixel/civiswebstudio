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
form.addEventListener('submit',e=>{if(current<steps.length-1){e.preventDefault();if(valid(current))show(current+1,true);return;}document.querySelector('#wizard-features').value=[...form.querySelectorAll('[name="feature_option"]:checked')].map(x=>x.value).join(', ')||'Nincs megadva';});
document.querySelectorAll('a[data-service]').forEach(link=>link.addEventListener('click',()=>{const radio=[...form.querySelectorAll('[name="service"]')].find(x=>x.value===link.dataset.service);if(radio)radio.checked=true;show(0);}));
show(0);
