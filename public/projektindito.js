(() => {
  const form=document.querySelector('#project-intake');
  const steps=[...form.querySelectorAll('.intake-step')];
  const bars={fill:document.querySelector('#progress-fill'),status:document.querySelector('#step-status'),percent:document.querySelector('#progress-percent')};
  const back=document.querySelector('#step-back'),next=document.querySelector('#step-next'),submit=document.querySelector('#step-submit');
  const feedback=document.querySelector('#form-feedback');
  let current=0,sending=false,requestId=null;

  function show(index,focus=false){
    current=Math.max(0,Math.min(index,steps.length-1));
    steps.forEach((step,i)=>step.hidden=i!==current);
    const percent=Math.round((current+1)/steps.length*100);
    bars.fill.style.width=percent+'%';
    bars.status.textContent=`${current+1} / ${steps.length}. lépés`;
    bars.percent.textContent=percent+'%';
    back.hidden=current===0;
    next.hidden=current===steps.length-1;
    submit.hidden=current!==steps.length-1;
    feedback.textContent='';
    if(focus){const legend=steps[current].querySelector('legend');legend.tabIndex=-1;legend.focus();}
  }
  function validStep(){
    for(const input of steps[current].querySelectorAll('input,select,textarea')){
      if(input.type==='checkbox'&&!input.required)continue;
      if(!input.checkValidity()){input.reportValidity();return false;}
    }
    return true;
  }
  next.addEventListener('click',()=>{if(validStep())show(current+1,true);});
  back.addEventListener('click',()=>show(current-1,true));
  form.addEventListener('invalid',event=>{
    const step=steps.findIndex(item=>item.contains(event.target));
    if(step>=0&&step!==current)show(step,true);
  },true);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    if(current!==steps.length-1){if(validStep())show(current+1,true);return;}
    for(let i=0;i<steps.length;i++){
      show(i);
      if(!validStep())return;
    }
    show(steps.length-1);
    const data=Object.fromEntries(new FormData(form));
    data.features=[...form.querySelectorAll('[name="feature_option"]:checked')].map(input=>input.value);
    data.id=requestId||(requestId=crypto.randomUUID());
    sending=true;submit.disabled=true;back.disabled=true;feedback.textContent='Küldés folyamatban…';
    try{
      const response=await fetch('/api/lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      const result=await response.json();
      if(!response.ok||!result.ok)throw new Error(result.error||'A küldés nem sikerült.');
      form.hidden=true;
      document.querySelector('#intake-success').hidden=false;
      document.querySelector('#intake-success').scrollIntoView({behavior:'smooth',block:'center'});
    }catch(error){
      feedback.textContent=error.message||'Kapcsolati hiba. Kérjük, próbáld újra.';
      sending=false;submit.disabled=false;back.disabled=false;
    }
  });
  show(0);
})();
