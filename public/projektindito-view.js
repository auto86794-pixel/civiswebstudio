(() => {
  const cover=document.querySelector('#cover-screen');
  const questionnaire=document.querySelector('#question-screen');
  const start=document.querySelector('#begin-questionnaire');
  const back=document.querySelector('#return-to-cover');
  if(!cover||!questionnaire||!start||!back)return;

  function showQuestionnaire(updateHistory=true){
    cover.hidden=true;
    questionnaire.hidden=false;
    if(updateHistory)history.pushState({view:'questionnaire'},'',`${location.pathname}${location.search}#kerdoiv`);
    window.scrollTo({top:0,behavior:'smooth'});
    const firstLegend=questionnaire.querySelector('.intake-step:not([hidden]) legend');
    if(firstLegend){firstLegend.tabIndex=-1;firstLegend.focus({preventScroll:true});}
  }
  function showCover(updateHistory=true){
    questionnaire.hidden=true;
    cover.hidden=false;
    if(updateHistory)history.replaceState(null,'',`${location.pathname}${location.search}`);
    window.scrollTo({top:0,behavior:'smooth'});
    start.focus({preventScroll:true});
  }
  start.addEventListener('click',()=>showQuestionnaire());
  back.addEventListener('click',()=>showCover());
  window.addEventListener('popstate',()=>{
    if(location.hash==='#kerdoiv')showQuestionnaire(false);
    else showCover(false);
  });
  if(location.hash==='#kerdoiv')showQuestionnaire(false);
})();
