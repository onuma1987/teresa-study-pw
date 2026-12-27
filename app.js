const root=document.getElementById('app');
const connection=document.getElementById('connectionState');
let catalog={subjects:[]};
let sample=[];
let selectedUnitId=null;
function subjectUnits(){const s=catalog.subjects.find(x=>x.name===subject);return s?.units||[];}
function subjectQuestions(){return subjectUnits().filter(u=>!selectedUnitId||u.id===selectedUnitId).flatMap(u=>u.questions.map(q=>({...q,unitId:u.id,unitName:u.name,lessonNumber:u.lessonNumber})));}
let unitBadgeRefreshTimer=null;
const STUDY_MODES=['all','random','wrong','check'];
const BONE_COOLDOWN_MS=3*60*60*1000;
function modeCooldownKey(subjectName,unitId,modeKey){return `${subjectName}:${String(unitId||'default')}:${modeKey}`;}
function modeCanEarn(ledger,subjectName,unitId,modeKey,now=Date.now()){
 const last=Number((ledger.modeCooldowns||{})[modeCooldownKey(subjectName,unitId,modeKey)]||0);
 if(last)return now-last>=BONE_COOLDOWN_MS;
 const legacy=Number((ledger.unitCooldowns||{})[`${subjectName}:${String(unitId||'default')}`]||0);
 return !legacy||now-legacy>=BONE_COOLDOWN_MS;
}
async function selectUnit(){
 document.querySelector('.app-shell')?.classList.remove('on-home');
 if(unitBadgeRefreshTimer){clearTimeout(unitBadgeRefreshTimer);unitBadgeRefreshTimer=null;}
 root.classList.add('is-scroll-page');
 const units=subjectUnits(),ledger=await getBoneLedger(),now=Date.now();
 const states=units.map(u=>({unit:u,available:STUDY_MODES.some(m=>modeCanEarn(ledger,subject,u.id,m,now))}));
 root.innerHTML=`<section class="panel unit-panel"><div class="bilingual-heading mode-title"><h1>${esc(subject)}の単元選択</h1><span>SELECT UNIT</span></div><p class="muted">学習する単元を選んでください。</p><div class="unit-list">${states.map(({unit:u,available})=>`<button class="unit-card unit-choice${available?' has-bone-available':''}" data-unit="${esc(u.id)}">${available?'<img class="unit-bone-badge" src="assets/bone-original.png" alt="骨を獲得できます">':''}<span class="unit-book">📘</span><span class="unit-copy"><b>${esc(u.name)}</b><small>${u.questions.length}問</small></span><i>›</i></button>`).join('')}</div><div class="actions"><button class="secondary" id="unitBack">教科選択に戻る</button></div></section>`;
 root.querySelectorAll('[data-unit]').forEach(b=>b.onclick=()=>{selectedUnitId=b.dataset.unit;modes()});document.getElementById('unitBack').onclick=home;
 const deadlines=[];for(const {unit:u} of states)for(const m of STUDY_MODES){const last=Number((ledger.modeCooldowns||{})[modeCooldownKey(subject,u.id,m)]||0);if(last&&now-last<BONE_COOLDOWN_MS)deadlines.push(last+BONE_COOLDOWN_MS);else if(!last){const legacy=Number((ledger.unitCooldowns||{})[`${subject}:${String(u.id||'default')}`]||0);if(legacy&&now-legacy<BONE_COOLDOWN_MS)deadlines.push(legacy+BONE_COOLDOWN_MS);}}
 if(deadlines.length){const nextAt=Math.min(...deadlines);unitBadgeRefreshTimer=setTimeout(()=>{if(root.querySelector('.unit-choice'))selectUnit();},Math.max(1000,nextAt-now+100));}
}

const messages=['一意専心 — 一つのことに集中して取り組もう！','初志貫徹 — 決めた目標を最後までやり抜こう！','七転八起 — 失敗しても、何度でも挑戦しよう！','日進月歩 — 少しずつでも、毎日成長していこう！','温故知新 — 復習から新しい発見を見つけよう！','切磋琢磨 — 努力を重ねて、さらに成長しよう！','千里の道も一歩から — まずは今日の一問から！'];
let subject='理科',mode='all',index=0,selected=null,answerConfirmed=false,answers=[],answerRecorded=[],activeQuestions=[],hintLevel=0,startedAt=0,elapsed=0,reviewQueue=[],currentRecord=null,settings={opening:false,bgm:false};
let db;let sessionBonusLabels=[];let sessionHintsUsed=false;
function updateConnection(){connection.textContent=navigator.onLine?'オンライン':'オフライン';}
window.addEventListener('online',updateConnection);window.addEventListener('offline',updateConnection);updateConnection();
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('teresa-study-db',3);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('history'))d.createObjectStore('history',{keyPath:'id',autoIncrement:true});if(!d.objectStoreNames.contains('questionStats'))d.createObjectStore('questionStats',{keyPath:'id'});if(!d.objectStoreNames.contains('settings'))d.createObjectStore('settings',{keyPath:'key'});if(!d.objectStoreNames.contains('contentMeta'))d.createObjectStore('contentMeta',{keyPath:'key'});};req.onsuccess=()=>{db=req.result;resolve(db)};req.onerror=()=>reject(req.error)});}
function tx(store,mode='readonly'){return db.transaction(store,mode).objectStore(store)}
function getAll(store){return new Promise((res,rej)=>{const r=tx(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function getOne(store,key){return new Promise((res,rej)=>{const r=tx(store).get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function put(store,value){return new Promise((res,rej)=>{const t=db.transaction(store,'readwrite');t.objectStore(store).put(value);t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})}
function add(store,value){return new Promise((res,rej)=>{const t=db.transaction(store,'readwrite');t.objectStore(store).add(value);t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})}
function esc(s){return String(s??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function home(){
 root.classList.remove('is-scroll-page');
 document.querySelector('.app-shell')?.classList.add('on-home');
 ensureDailyLoginBone().then(refreshBoneBalance);
 root.innerHTML=`<section class="home-screen" aria-label="テレサスタディ ホーム">
  <div class="home-spacer" aria-hidden="true"></div>
  <div class="home-menu">
   <div class="subjects">${[['理科','⚗️','SCIENCE'],['社会','🏛️','SOCIAL STUDIES'],['算数','📐','MATHEMATICS'],['国語','📚','JAPANESE']].map(([n,i,e])=>`<button class="subject" data-s="${n}"><span class="subject-icon">${i}</span><b>${n}</b><small>${e}</small><i>›</i></button>`).join('')}</div>
   <div class="home-tools">
    <button class="tool-button" id="resumeSession" hidden>▶　続きから再開</button>
    <button class="tool-button" id="showBones"><img class="bone-icon bone-icon-button" src="assets/bone-original.png" alt=""> 骨の記録</button>
    <button class="tool-button" id="showHistory">▣　学習記録</button>
    <button class="tool-button" id="showReport">▤　成績・分析</button>
    <button class="tool-button" id="showProgress">✓　習得度・復習</button>
    <button class="tool-button" id="settings">⚙　設定</button>
   </div>
  </div>
  <span class="home-version">V1.21</span>
 </section>`;
 root.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{subject=b.dataset.s;selectedUnitId=null;selectUnit()});
 document.getElementById('showBones').onclick=bonePage;refreshBoneBalance();updateResumeButton();
 document.getElementById('showHistory').onclick=history;
 document.getElementById('showReport').onclick=reportPage;
 document.getElementById('showProgress').onclick=()=>progressPage();
 document.getElementById('settings').onclick=settingsPage;
}
async function modes(){
 document.querySelector('.app-shell')?.classList.remove('on-home');root.classList.add('is-scroll-page');
 const ledger=await getBoneLedger(),unitId=selectedUnitId||'default',now=Date.now();
 const unitName=subjectUnits().find(u=>u.id===selectedUnitId)?.name||'';
 const modeCards=[['start','📖','最初から','単元の問題を順番にすべて解く','+1','all'],['random','🔀','ランダム','最大10問。順番を入れ替えて出題','+1','random'],['wrong','🎯','間違えた問題だけ','これまでに間違えた問題を復習','+1','wrong'],['check','🧭','理解度確認','最大5問で理解度をチェック','+2','check']];
 root.innerHTML=`<section class="panel mode-panel"><div class="bilingual-heading mode-title"><h1>${esc(subject)}の学習モード</h1><p class="selected-unit-name">${esc(unitName)}</p><span>STUDY MODE</span></div><p class="muted">取り組み方を選んでください。</p><div class="mode-list">${modeCards.map(([id,icon,title,desc,reward,key])=>{const canEarn=modeCanEarn(ledger,subject,unitId,key,now);return `<button class="mode mode-choice${canEarn?' has-bone-available':''}" id="${id}">${canEarn?'<img class="mode-bone-badge" src="assets/bone-original.png" alt="骨を獲得できます">':''}<span>${icon}</span><div><b>${title}</b><small>${desc}</small><em class="mode-bone-reward">🦴 ${reward}</em></div><i>›</i></button>`}).join('')}</div><div class="actions"><button class="secondary" id="back">単元選択に戻る</button></div></section>`;
 document.getElementById('start').onclick=()=>begin('all');document.getElementById('random').onclick=()=>begin('random');document.getElementById('wrong').onclick=()=>begin('wrong');document.getElementById('check').onclick=()=>begin('check');document.getElementById('back').onclick=selectUnit;
 const deadlines=modeCards.map(([id,,,,,key])=>Number((ledger.modeCooldowns||{})[modeCooldownKey(subject,unitId,key)]||0)).filter(t=>t&&now-t<BONE_COOLDOWN_MS).map(t=>t+BONE_COOLDOWN_MS);const legacy=Number((ledger.unitCooldowns||{})[`${subject}:${String(unitId)}`]||0);if(legacy&&now-legacy<BONE_COOLDOWN_MS)deadlines.push(legacy+BONE_COOLDOWN_MS);if(deadlines.length)setTimeout(()=>{if(root.querySelector('.mode-choice'))modes();},Math.max(1000,Math.min(...deadlines)-now+100));
}
async function begin(which){mode=which;sessionBonusLabels=[];sessionHintsUsed=false;sample=subjectQuestions();if(!sample.length){alert('この教科には、まだ教材が登録されていません。教材データの移植後に利用できます。');return;}let stats=await getAll('questionStats');let wrongIds=new Set(stats.filter(s=>s.status==='wrong').map(s=>s.id));let qs=[...sample];if(which==='random')qs.sort((a,b)=>{const sa=stats.find(s=>s.id===statKey(a)),sb=stats.find(s=>s.id===statKey(b));return reviewRank(sa)-reviewRank(sb)||Math.random()-.5}).splice(0,10);else if(which==='wrong')qs=qs.filter(q=>wrongIds.has(statKey(q)));else if(which==='check')qs.sort(()=>Math.random()-.5).splice(5);if(!qs.length){alert('復習対象の問題はありません。');return}activeQuestions=qs;index=0;selected=null;answerConfirmed=false;answers=[];answerRecorded=[];hintLevel=0;reviewQueue=[];startedAt=Date.now();elapsed=0;await saveSession();quiz();}
function normalizeText(v){
 return String(v??'').normalize('NFKC').toLowerCase()
 .replace(/[　\s、。，．,・「」『』（）()［］\[\]{}:：;；!！?？]/g,'')
 .replace(/[‐‑‒–—―ー]/g,'-')
 .replace(/①|1[).、]/g,'').replace(/②|2[).、]/g,'')
 .trim();
}
function getChoices(q){
 return q.choices?.length?q.choices:(q.c||[]).map((text,i)=>({id:String(i),text}));
}
function correctIds(q){
 if(q.correctChoiceIds?.length)return q.correctChoiceIds.map(String);
 if(Number.isInteger(q.a))return [String(q.a)];
 return [];
}
function isCorrect(q,answer){
 if(q.type==='multi_text'){
  const actual=(Array.isArray(answer)?answer:[]).map(normalizeText);
  const accepted=q.acceptedAnswers||[q.answer||[]];
  return accepted.some(row=>Array.isArray(row)&&row.length===actual.length&&row.every((v,i)=>normalizeText(v)===actual[i]));
 }
 if(q.type==='text'){
  const accepted=q.acceptedAnswers||q.correctAnswers||[q.answer??''];
  const actual=normalizeText(answer);
  return accepted.some(x=>normalizeText(x)===actual);
 }
 const expected=correctIds(q).sort();
 const actual=(Array.isArray(answer)?answer:[answer]).map(String).sort();
 return expected.length===actual.length&&expected.every((v,i)=>v===actual[i]);
}
function answerLabel(q,answer){
 if(q.type==='text')return String(answer??'');
 if(q.type==='multi_text')return (Array.isArray(answer)?answer:[]).join('、');
 const choices=getChoices(q);
 return (Array.isArray(answer)?answer:[answer]).map(id=>choices.find(c=>String(c.id)===String(id))?.text||'').join('、');
}
function renderChoice(q,c,i){
 const id=String(c.id??i), picked=Array.isArray(selected)?selected.includes(id):String(selected)===id;
 const correct=selected!==null&&correctIds(q).includes(id);
 return `<button class="choice ${picked?'selected':''} ${selected!==null&&correct?'correct':''} ${selected!==null&&picked&&!correct?'wrong':''}" data-choice="${esc(id)}" ${selected!==null?'disabled':''}><b>${String.fromCharCode(65+i)}</b>${esc(c.text)}${selected!==null&&correct?'<strong>✓</strong>':''}</button>`;
}
function quiz(){
 document.querySelector('.app-shell')?.classList.remove('on-home');
 const q=activeQuestions[index], choices=getChoices(q), isText=q.type==='text';
 const explanation=q.explanation||{correctReason:q.explain||'',keyPoint:q.point||'',wrongReason:''};
 const answered=answerConfirmed;
 const correct=answered&&isCorrect(q,selected);
 const isMultiple=q.type==='multiple'||q.type==='true_false_combo';
 const isMultiText=q.type==='multi_text';
 const exprUI=q.mathExpression?`<div class="math-expression">${esc(q.mathExpression)}</div>`:'';
 let answerUI=isMultiText
  ? `<div class="multi-answer-fields">${(q.answerParts||[]).map((part,i)=>`<label>${esc(part.label)}<input class="text-answer multi-text-answer" data-part="${i}" type="text" inputmode="none" readonly aria-label="数字入力欄。下の数字キーを使ってください" pattern="[0-9]*" autocomplete="off" placeholder="数字を入力" value="${esc(Array.isArray(selected)?selected[i]??'':'')}" ${answered?'disabled':''}></label>`).join('')}</div>`
  : isText
  ? `<label class="single-answer-label">答え${q.answerUnit?`（${esc(q.answerUnit)}）`:''}<input id="textAnswer" class="text-answer" type="text" inputmode="none" readonly aria-label="数字入力欄。下の数字キーを使ってください" autocomplete="off" placeholder="数字を入力" value="${esc(selected??'')}" ${answered?'disabled':''}></label>`
  : `<div class="${isMultiple?'multiple-choice-wrap':''}">${isMultiple?`<p class="selection-instruction">${esc(q.selectionInstruction||'正しい選択肢をすべて選んでください。')}</p>`:''}<div class="choices">${choices.map(renderChoice.bind(null,q)).join('')}</div></div>`;
 root.innerHTML=`<section class="quiz-layout"><div class="quiz-main"><div class="bilingual-heading question-title"><h1>問題に挑戦</h1><span>QUESTION</span></div><div class="q-meta"><span>${subject}　｜　問題 ${index+1} / ${activeQuestions.length}</span><span>正解 ${answers.filter((a,i)=>isCorrect(activeQuestions[i],a)).length} 問</span></div><div class="progress"><span style="width:${((index+(answered?1:0))/activeQuestions.length)*100}%"></span></div><h1 class="question" style="white-space:pre-line;max-height:none;overflow:visible;">${esc(q.question||q.q).replace(/\r\n?/g,"\n")}</h1>${exprUI}${q.diagramHtml?`<div class="question-diagram">${q.diagramHtml}</div>`:''}${answerUI}
 ${!answered&&(isText||isMultiText)?`<div class="numeric-keypad" role="group" aria-label="数字キー"><div class="numeric-keys">${["1","2","3","4","5","6","7","8","9","clear","0",...(q.allowDecimal?["decimal"]:[]),"back"].map(k=>`<button type="button" class="numeric-key ${k==='clear'||k==='back'?'numeric-key-function':''}" data-key="${k}">${k==='clear'?'C':k==='back'?'⌫':k==='decimal'?'.':k}</button>`).join('')}</div><p class="numeric-key-help">画面内の数字キーで入力してください</p></div><div class="quiz-actions"><span></span><button class="primary" id="submitText">回答を確定</button></div>`:''}
 <div id="feedback">${answered?`<div class="feedback ${correct?'good':'bad'}"><b>${correct?'正解！':'不正解'}</b><p><b>正解の理由：</b>${esc(explanation.correctReason||'解答を確認しましょう。')}</p><p><b>重要ポイント：</b>${esc(explanation.keyPoint||'')}</p><p><b>間違いの理由：</b>${esc(explanation.wrongReason||'自分の回答と正解を比べ、どの考え方が違ったか確認しましょう。')}</p>${!correct?`<p><b>正解：</b>${esc((q.type==='text'||q.type==='multi_text')?(Array.isArray(q.answer)?q.answer.join('、'):(q.answer||'')):answerLabel(q,correctIds(q)))}</p>`:''}</div>`:''}</div>
 </div>
 <aside class="hint-panel"><div><span class="eyebrow">HINT</span><h2>考えるヒント</h2><p>${hintLevel?(q.hints||[])[0]||'この問題のヒントはありません。':'ヒントを使って考える方向をつかもう。'}</p></div><button class="secondary" id="hint1" ${hintLevel>=1||answered?'disabled':''}>ヒントを見る</button><div class="question-icon-nav"><button class="secondary icon-nav" id="prev" ${index===0?'disabled':''}><span aria-hidden="true">←</span><small>前の問題</small></button><button class="primary icon-nav" id="next"><span aria-hidden="true">→</span><small>${index===activeQuestions.length-1?'結果を見る':'次の問題'}</small></button></div><div class="quiz-bottom-nav"><button class="secondary mode-return" id="exit">☷ モード選択に戻る</button><button class="secondary home-return" id="home">ホームへ戻る</button></div></aside></section>`;
 if(!answered&&!isText){
  root.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
   const id=b.dataset.choice;
   if(isMultiple){
    selected=Array.isArray(selected)?selected:[];
    selected=selected.includes(id)?selected.filter(x=>x!==id):[...selected,id];
    quiz();
   }else{selected=id;answerConfirmed=true;quiz();}
  });
  if(isMultiple){
   const old=document.getElementById('next');old.disabled=false;old.textContent='選択を確定　›';
   old.onclick=()=>{if(!Array.isArray(selected)||!selected.length)return;answerConfirmed=true;quizConfirm();}
  }
 }
 if(!answered&&(isText||isMultiText)){
  let activeNumericInput=isMultiText?document.querySelector('.multi-text-answer'):document.getElementById('textAnswer');
  const numericInputs=[...document.querySelectorAll('.multi-text-answer, #textAnswer')];
  numericInputs.forEach(el=>el.addEventListener('click',()=>{activeNumericInput=el;numericInputs.forEach(x=>x.classList.toggle('numeric-active',x===el));}));
  activeNumericInput?.classList.add('numeric-active');
  root.querySelectorAll('[data-key]').forEach(btn=>btn.addEventListener('click',()=>{
   if(!activeNumericInput||activeNumericInput.disabled)return;
   const key=btn.dataset.key;let value=activeNumericInput.value;
   if(key==='clear')value='';else if(key==='back')value=value.slice(0,-1);else if(key==='decimal'){if(!value.includes('.')&&value.length<12)value=value?value+'.':'0.';}else if(value.length<12)value+=key;
   activeNumericInput.value=value;
  }));
 }
 if(!answered&&(isText||isMultiText))document.getElementById('submitText').onclick=()=>{if(isMultiText){const vals=[...document.querySelectorAll('.multi-text-answer')].map(el=>el.value.trim());if(vals.some(v=>!v))return;selected=vals;}else{const v=document.getElementById('textAnswer').value.trim();if(!v)return;selected=v;}answerConfirmed=true;quiz()};
 document.getElementById('hint1').onclick=()=>{sessionHintsUsed=true;hintLevel=1;quiz()};
 document.getElementById('prev').onclick=()=>{if(index>0){index--;selected=answers[index]??null;answerConfirmed=Boolean(answerRecorded[index]);hintLevel=0;quiz();}};
 document.getElementById('next').onclick=async()=>{
  if(!answerConfirmed&&isText){const v=document.getElementById('textAnswer')?.value.trim();if(v){selected=v;answerConfirmed=true;quiz();return;}}
  if(!answerConfirmed&&isMultiText){const vals=[...document.querySelectorAll('.multi-text-answer')].map(el=>el.value.trim());if(vals.every(Boolean)){selected=vals;answerConfirmed=true;quiz();return;}}
  if(isMultiple&&!answerConfirmed&&Array.isArray(selected)&&selected.length){answerConfirmed=true;quizConfirm();return;}
  await advanceAnswer();
 };
 document.getElementById('exit').onclick=modes;
 document.getElementById('home').onclick=home;
}

function quizConfirm(){answerConfirmed=true;const q=activeQuestions[index];const explanation=q.explanation||{};const correct=isCorrect(q,selected);root.querySelector('#feedback').innerHTML=`<div class="feedback ${correct?'good':'bad'}"><b>${correct?'正解！':'不正解'}</b><p><b>正解の理由：</b>${esc(explanation.correctReason||q.explain||'解答を確認しましょう。')}</p><p><b>重要ポイント：</b>${esc(explanation.keyPoint||q.point||'')}</p><p><b>間違いの理由：</b>${esc(explanation.wrongReason||'自分の回答と正解を比べ、どの考え方が違ったか確認しましょう。')}</p>${!correct?`<p><b>正解：</b>${esc((q.type==='text'||q.type==='multi_text')?(Array.isArray(q.answer)?q.answer.join('、'):(q.answer||'')):answerLabel(q,correctIds(q)))}</p>`:''}</div>`;root.querySelectorAll('[data-choice]').forEach(b=>{b.disabled=true;if(correctIds(q).includes(b.dataset.choice))b.classList.add('correct');if((selected||[]).includes(b.dataset.choice)&&!correctIds(q).includes(b.dataset.choice))b.classList.add('wrong')});root.querySelector('#next').textContent=index===activeQuestions.length-1?'結果を見る　›':'次の問題へ　›';root.querySelector('#next').onclick=advanceAnswer;root.querySelector('#hint1').disabled=true;}

// V18 bone ledger: learning rewards and weekly login stamps share one balance.
function localDateKey(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function mondayKey(d=new Date()){
 const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return localDateKey(x);
}
async function getBoneLedger(){return await getOne('settings','boneLedger')||{key:'boneLedger',balance:0,entries:[],daily:{},loginWeeks:{}}}
async function refreshBoneBalance(){
 const el=document.getElementById('topBoneBalance');if(!el)return;
 const ledger=await getBoneLedger();el.textContent=String(ledger.balance||0);
}
async function ensureDailyLoginBone(date=new Date()){
 const ledger=await getBoneLedger(),day=localDateKey(date),week=mondayKey(date);
 ledger.entries=ledger.entries||[];ledger.loginWeeks=ledger.loginWeeks||{};
 const stamps=ledger.loginWeeks[week]||{};
 if(stamps[day])return false;
 stamps[day]=true;ledger.loginWeeks[week]=stamps;
 ledger.balance=(ledger.balance||0)+1;
 ledger.entries.push({type:'login-daily',amount:1,date:new Date(date).toISOString(),dateKey:day,weekKey:week,reason:'週間ログインボーナス'});
 const days=Array.from({length:7},(_,i)=>{const d=new Date(`${week}T00:00:00`);d.setDate(d.getDate()+i);return localDateKey(d)});
 if(days.every(k=>stamps[k])&&!ledger.entries.some(e=>e.type==='login-streak'&&e.weekKey===week)){
  ledger.balance+=3;ledger.entries.push({type:'login-streak',amount:3,date:new Date(date).toISOString(),dateKey:day,weekKey:week,reason:'7日間連続スタンプ達成ボーナス'});
 }
 await put('settings',ledger);return true;
}
function totalRoundMultiplier(q){
 const n=Number(q.lessonNumber||0),name=String(q.unitName||'');
 return (([5,10,15].includes(n)||/第\s*(5|10|15)\s*回/.test(name))&&/総合/.test(name))?2:1;
}
async function awardBoneIfEligible(q,correct,whichMode){return false;}

async function awardMilestoneBone(type,id,label,amount){
 const ledger=await getBoneLedger();ledger.entries=ledger.entries||[];
 const rewardKey=`${type}:${id}`;if(ledger.entries.some(e=>e.rewardKey===rewardKey))return false;
 ledger.balance=(ledger.balance||0)+amount;ledger.entries.push({type,amount,rewardKey,label,date:new Date().toISOString(),dateKey:localDateKey(),reason:label});await put('settings',ledger);return true;
}
function gaussComment(score){
 if(score===100)return '全問正解！すばらしい集中力だね。テレサもとても誇らしいよ！';
 if(score>=80)return 'とてもいい調子！間違えた問題を確認すれば、さらに力がつくよ。';
 if(score>=50)return '着実に前進しているよ。間違えた問題を復習して、もう一度挑戦しよう！';
 return '大丈夫。失敗は学びのチャンス。少しずつ一緒に身につけていこう！';
}
async function bonePage(){
 await ensureDailyLoginBone();
 const ledger=await getBoneLedger(),entries=[...(ledger.entries||[])].sort((x,y)=>new Date(y.date)-new Date(x.date));
 const week=mondayKey(),stamps=(ledger.loginWeeks||{})[week]||{};
 const days=['月','火','水','木','金','土','日'].map((name,i)=>{const d=new Date(`${week}T00:00:00`);d.setDate(d.getDate()+i);const key=localDateKey(d);return {name,key,done:Boolean(stamps[key])}});
 root.innerHTML=`<section class="panel history-panel scroll-page"><div class="bilingual-heading"><h1>骨の記録</h1><span>BONE COLLECTION</span></div><div class="bone-total"><img class="bone-icon bone-icon-total" src="assets/bone-original.png" alt=""><span class="bone-multiply">×</span><strong>${ledger.balance||0}</strong></div><p class="muted">累計骨本数は、学習による獲得分とログインボーナスを合算しています。</p><div class="bone-conditions"><h3>骨の獲得条件</h3><ul><li>「最初から」で問題に初回正解すると、骨1個を獲得。</li><li>「間違えた問題だけ」でヒントを使わず全問正解すると、骨2個を獲得。</li><li>第5回・第10回・第15回の総合回では、学習による骨の獲得数が2倍になります。</li><li>月曜日から日曜日まで、ログインした日に骨1個を獲得（1日1回）。</li><li>7日間連続でスタンプを獲得すると、追加で骨3個を獲得。</li><li>週間スタンプは毎週リセットされます。累計骨本数と獲得履歴は残ります。</li><li>単元達成ボーナスは今後の教材実装後に検討します。</li></ul></div><h2 class="bone-section-title">週間ログインボーナス</h2><p class="muted">月曜日から日曜日まで、ログインした日に骨1個。7日間連続達成で追加3個！</p><div class="weekly-stamps">${days.map(d=>`<div class="stamp-day ${d.done?'stamped':''}"><span>${d.name}</span><b class="stamp-mark"><img class="bone-icon bone-icon-stamp" src="assets/bone-original.png" alt="骨"></b><small>×1個</small></div>`).join('')}</div><h2 class="bone-section-title">獲得履歴</h2><div class="history-list">${entries.length?entries.map(e=>`<div class="history-item"><span>${new Date(e.date).toLocaleString('ja-JP')}<small>${esc(e.subject||'')}　${esc(e.reason||'')}</small></span><b>+${e.amount||1}本</b></div>`).join(''):'<p class="muted">まだ骨の獲得記録はありません。</p>'}</div><div class="actions"><button class="primary" id="boneBack">ホームへ戻る</button></div></section>`;
 document.getElementById('boneBack').onclick=home;
}
async function advanceAnswer(){const q=activeQuestions[index];answers[index]=selected;if(selected!==null&&!answerRecorded[index]){await awardBoneIfEligible(q,isCorrect(q,selected),mode);await updateQuestionStat(q,isCorrect(q,selected),hintLevel);answerRecorded[index]=true;}if(index<activeQuestions.length-1){index++;selected=answers[index]??null;answerConfirmed=Boolean(answerRecorded[index]);hintLevel=0;await saveSession();quiz()}else{await clearSession();finish();}}

async function saveSession(){
 if(!activeQuestions.length)return;
 const payload={key:'activeSession',active:true,subject,mode,activeQuestions,index,answers,answerRecorded,startedAt,elapsed,hintLevel,sessionHintsUsed,updatedAt:new Date().toISOString()};
 await put('settings',payload);
}
async function clearSession(){await put('settings',{key:'activeSession',active:false,updatedAt:new Date().toISOString()});}
async function updateResumeButton(){
 const b=document.getElementById('resumeSession');if(!b)return;
 const s=await getOne('settings','activeSession');
 if(s&&s.active!==false&&Array.isArray(s.activeQuestions)&&s.index<s.activeQuestions.length){
  b.hidden=false;b.onclick=resumeSession;
 }else b.hidden=true;
}
async function resumeSession(){
 const s=await getOne('settings','activeSession');
 if(!s||!Array.isArray(s.activeQuestions)||s.index>=s.activeQuestions.length){alert('再開できる学習はありません。');return}
 subject=s.subject;mode=s.mode;activeQuestions=s.activeQuestions;index=s.index;answers=s.answers||[];answerRecorded=s.answerRecorded||[];
 startedAt=Date.now()-(s.elapsed||0)*1000;elapsed=s.elapsed||0;sessionHintsUsed=Boolean(s.sessionHintsUsed);hintLevel=0;selected=answers[index]??null;answerConfirmed=Boolean(answerRecorded[index]);reviewQueue=[];quiz();
}
function statKey(q){return `${subject}::${q.unitId||'default'}::${q.id}`;}
async function updateQuestionStat(q,correct,hints){
 const key=statKey(q),old=await getOne('questionStats',key)||{id:key,questionId:q.id,subject,unitId:q.unitId||'default',attempts:0,correctStreak:0,mastered:false,status:'new',wrongCount:0,correctVariantIds:[]};
 old.attempts++;
 old.lastCorrect=correct;
 old.lastHintLevel=hints;
 old.updatedAt=new Date().toISOString();
 if(!correct){
  old.status='wrong';old.wrongCount++;old.mastered=false;old.correctStreak=0;
 }else{
  old.correctStreak=(old.correctStreak||0)+1;
  // 同じ問題に連続して2回正解したら習得済みとする。
  old.mastered=old.correctStreak>=2;
  old.status=old.mastered?'mastered':'learning';
  if(old.mastered)old.masteredAt=new Date().toISOString();
 }
 old.firstAttemptCorrect=old.firstAttemptCorrect===undefined?Boolean(correct):old.firstAttemptCorrect;
 old.hintUsed=Boolean(old.hintUsed||hints>0);
 await put('questionStats',old);
}
async function awardUnitCompletionBone(unitId,label,amount,subjectName=subject,modeKey=mode){
 const ledger=await getBoneLedger();ledger.entries=ledger.entries||[];ledger.unitCooldowns=ledger.unitCooldowns||{};ledger.modeCooldowns=ledger.modeCooldowns||{};
 const unitKey=String(unitId||'default'),key=modeCooldownKey(subjectName,unitKey,modeKey),now=Date.now(),last=Number(ledger.modeCooldowns[key]||0);
 if(last&&now-last<BONE_COOLDOWN_MS)return false;
 const legacyKey=`${subjectName}:${unitKey}`,legacyLast=Number(ledger.unitCooldowns[legacyKey]||0);
 if(!last&&legacyLast&&now-legacyLast<BONE_COOLDOWN_MS)return false;
 ledger.modeCooldowns[key]=now;ledger.unitCooldowns[legacyKey]=now;ledger.balance=(ledger.balance||0)+amount;
 ledger.entries.push({type:'unit-completion',amount,unitId:unitKey,subject:subjectName,label,date:new Date(now).toISOString(),dateKey:localDateKey(),reason:`${label}（3時間ごとに獲得可能）`});
 await put('settings',ledger);await refreshBoneBalance();return true;
}
async function finish(){
 const completedUnit=activeQuestions[0]||{},unitId=completedUnit.unitId||'default';
 const sessionReward=mode==='check'?2:1;
 const sessionLabel=({all:'最初から',random:'ランダム',wrong:'間違えた問題',check:'理解度確認'})[mode]||mode;
 const unitRewarded=await awardUnitCompletionBone(unitId,`${completedUnit.unitName||'選択単元'}／${sessionLabel} 完了`,sessionReward,subject,mode);
 if(unitRewarded)sessionBonusLabels.push(`単元学習完了 +${sessionReward}本`);
 const perfectWrongMode=mode==='wrong'&&answers.length===activeQuestions.length&&answers.every((a,i)=>isCorrect(activeQuestions[i],a))&&!sessionHintsUsed;
 if(perfectWrongMode){const rewardId=String(startedAt);await awardMilestoneBone('wrong-review-perfect',rewardId,'間違えた問題だけ：ヒントなし全問正解ボーナス',1);sessionBonusLabels.push('復習全問正解ボーナス +1本');}
mode==='wrong'&&answers.length===activeQuestions.length&&answers.every((a,i)=>isCorrect(activeQuestions[i],a))&&!sessionHintsUsed;
 if(perfectWrongMode){const multiplier=totalRoundMultiplier(activeQuestions[0]||{}),amount=2*multiplier;const rewardId=String(startedAt);await awardMilestoneBone('wrong-review-perfect',rewardId,`間違えた問題だけ：ヒントなし全問正解${multiplier===2?'（総合回2倍）':''}`,amount);sessionBonusLabels.push(`復習全問正解ボーナス +${amount}本`);}
 const correct=answers.filter((a,i)=>isCorrect(activeQuestions[i],a)).length,score=Math.round(correct/activeQuestions.length*100),duration=Math.max(1,Math.round((Date.now()-startedAt)/1000));
 const details=activeQuestions.map((q,i)=>({id:q.id,question:q.question||q.q,selected:answerLabel(q,answers[i]),correct:(q.type==='text'||q.type==='multi_text')?(Array.isArray(q.answer)?q.answer.join('、'):(q.answer||'')):answerLabel(q,correctIds(q)),isCorrect:isCorrect(q,answers[i])}));
 const now=new Date();const record={boneEarned:sessionReward+(perfectWrongMode?1:0),subject,unitId:activeQuestions[0]?.unitId||'default',unitName:activeQuestions[0]?.unitName||'教材未設定',mode,correct,total:activeQuestions.length,score,duration,hintUsedCount:sessionHintsUsed?1:0,details,date:now.toISOString(),dateKey:[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')};
 await add('history',record);const stats=await getAll('questionStats'),mastered=stats.filter(s=>s.mastered).length,wrong=stats.filter(s=>s.status==='wrong').length;
 root.innerHTML=`<section class="panel result-panel"><span class="eyebrow">STUDY RESULT</span><div class="bilingual-heading"><h1>学習結果</h1><span>STUDY RESULT</span></div><p class="muted">${subject}　${modeLabel(mode)}</p><div class="score-main"><strong>${score}</strong><span>点</span></div><div class="result-grid"><div class="stat"><strong>${correct}</strong>正解</div><div class="stat"><strong>${activeQuestions.length-correct}</strong>不正解</div><div class="stat"><strong>${activeQuestions.length}</strong>出題数</div></div><div class="result-grid"><div class="stat"><strong>${mastered}</strong>習得済み</div><div class="stat"><strong>${wrong}</strong>復習必要</div><div class="stat"><strong>${Math.floor(duration/60)}:${String(duration%60).padStart(2,'0')}</strong>学習時間</div></div><div class="gauss-advice"><div class="gauss-avatar" aria-hidden="true">🐾</div><div><b>テレサからのアドバイス</b><p>${gaussComment(score)}</p></div></div>${sessionBonusLabels.length?`<div class="milestone-notice">🎉 ${sessionBonusLabels.map(esc).join("／")}</div>`:""}<p class="saved">✓ 学習記録を保存しました</p><div class="actions"><button class="secondary" id="tohome">ホームへ戻る</button><button class="secondary" id="wrongAgain">間違えた問題を復習</button><button class="primary" id="again">もう一度挑戦</button></div></section>`;
 document.getElementById('tohome').onclick=home;document.getElementById('again').onclick=()=>begin('all');document.getElementById('wrongAgain').onclick=()=>begin('wrong');
}
function modeLabel(m){return ({all:'最初から',random:'ランダム',wrong:'間違えた問題だけ',check:'理解度確認'})[m]||m}

function reviewRank(stat){
 if(!stat)return 2;                 // 未挑戦
 if(stat.status==='wrong')return 0; // 繰り返し間違い・誤答あり
 if(!stat.mastered)return 1;        // 学習中
 return 3;                          // 習得済み
}
async function learningProgress(){
 const stats=await getAll('questionStats');
 const total=subjectQuestions().length;
 const mastered=stats.filter(x=>x.subject===subject&&x.mastered).length;
 const wrong=stats.filter(x=>x.subject===subject&&x.status==='wrong').length;
 const learning=stats.filter(x=>x.subject===subject&&x.status==='learning').length;
 return {total,mastered,wrong,learning,untouched:Math.max(0,total-new Set(stats.filter(x=>x.subject===subject).map(x=>x.questionId)).size)};
}
async function progressPage(){
 const stats=(await getAll('questionStats')).filter(x=>x.subject===subject);
 const qs=subjectQuestions();
 const rows=qs.map((q,i)=>{const st=stats.find(x=>x.id===statKey(q));const label=!st?'未挑戦':st.mastered?'習得済み':st.status==='wrong'?'間違いあり':'学習中';const cls=!st?'new':st.mastered?'mastered':st.status==='wrong'?'wrong':'learning';return `<div class="progress-row"><span>${i+1}. ${esc(q.question||q.q)}</span><b class="${cls}">${label}</b><small>解答 ${st?.attempts||0}回／誤答 ${st?.wrongCount||0}回</small></div>`}).join('');
 root.innerHTML=`<section class="panel history-panel scroll-page"><span class="eyebrow">MASTERY & REVIEW</span><div class="bilingual-heading"><h1>習得度・復習状況</h1><span>MASTERY &amp; REVIEW</span></div><p class="muted">${subject}の問題別状態です。習得済みは同じ問題に連続して2回正解した問題です。</p><div class="progress-list">${rows||'<p class="muted">この教科には教材がありません。</p>'}</div><div class="actions"><button class="primary" id="progressBack">ホームへ戻る</button></div></section>`;
 document.getElementById('progressBack').onclick=home;
}
async function history(){
 const rows=(await getAll('history')).sort((a,b)=>new Date(b.date)-new Date(a.date));
 root.innerHTML=`<section class="panel history-panel scroll-page"><span class="eyebrow">STUDY RECORD</span><div class="bilingual-heading"><h1>学習記録</h1><span>STUDY RECORD</span></div><p class="muted">学習した日時・教科・単元・正答率・学習時間を確認できます。</p><div class="history-list">${rows.length?rows.map(r=>`<div class="history-item"><span>${new Date(r.date).toLocaleString('ja-JP')}<small>${esc(r.subject)}／${esc(r.unitName||'教材未設定')}・${modeLabel(r.mode||'all')}・${Math.floor((r.duration||0)/60)}分${(r.duration||0)%60}秒</small></span><b>${r.score}%<small>${r.correct}/${r.total}問</small></b></div>`).join(''):'<p class="muted">まだ記録がありません。</p>'}</div><div class="actions"><button class="primary" id="homeback">ホームへ戻る</button></div></section>`;
 document.getElementById('homeback').onclick=home;
}
async function reportPage(){
 const rows=(await getAll('history')).sort((a,b)=>new Date(a.date)-new Date(b.date));
 const stats=await getAll('questionStats');
 const totalSessions=rows.length,totalQuestions=rows.reduce((n,r)=>n+(r.total||0),0);
 const totalCorrect=rows.reduce((n,r)=>n+(r.correct||0),0);
 const totalSeconds=rows.reduce((n,r)=>n+(r.duration||0),0);
 const avg=totalQuestions?Math.round(totalCorrect/totalQuestions*100):0;
 const subjects=['理科','社会','算数','国語'];
 const subjectRows=subjects.map(s=>{
  const rs=rows.filter(r=>r.subject===s),q=rs.reduce((n,r)=>n+(r.total||0),0),c=rs.reduce((n,r)=>n+(r.correct||0),0);
  const mastery=stats.filter(x=>x.subject===s&&x.mastered).length;
  return {s,q,c,rate:q?Math.round(c/q*100):0,mastery,seconds:rs.reduce((n,r)=>n+(r.duration||0),0)};
 });
 const maxTime=Math.max(1,...subjectRows.map(x=>x.seconds));
 const subjectHtml=subjectRows.map(x=>`<div class="report-row"><div class="report-row-head"><b>${x.s}</b><span>正答率 ${x.rate}%　・　習得 ${x.mastery}問　・　累計 ${Math.floor(x.seconds/60)}分</span></div><div class="report-bar"><i style="width:${x.rate}%"></i></div></div>`).join('');
 const recent=rows.slice(-10).reverse();
 const recentHtml=recent.length?recent.map(r=>`<div class="history-item"><span>${new Date(r.date).toLocaleDateString('ja-JP')}　${esc(r.subject)}<small>${esc(r.unitName||'教材未設定')}・${r.correct}/${r.total}問</small></span><b>${r.score}%</b></div>`).join(''):'<p class="muted">学習記録がまだありません。</p>';
 root.innerHTML=`<section class="panel report-panel scroll-page"><div class="bilingual-heading"><h1>成績・学習分析</h1><span>LEARNING REPORT</span></div><p class="muted">この端末に保存された学習記録から集計しています。</p><div class="report-summary"><div class="report-card"><strong>${totalSessions}</strong><span>学習回数</span></div><div class="report-card"><strong>${totalQuestions}</strong><span>解答数</span></div><div class="report-card"><strong>${avg}%</strong><span>総合正答率</span></div><div class="report-card"><strong>${Math.floor(totalSeconds/3600)}時間${Math.floor((totalSeconds%3600)/60)}分</strong><span>累計学習時間</span></div></div><h2>教科別の成績</h2><div class="report-subjects">${subjectHtml}</div><h2>最近の学習（最大10回）</h2><div class="history-list report-recent">${recentHtml}</div><div class="actions"><button class="primary" id="reportBack">ホームへ戻る</button></div></section>`;
 document.getElementById('reportBack').onclick=home;
}

const GOAL_PERIODS=[{id:'1-5',label:'第5回 総合'},{id:'6-10',label:'第10回 総合'},{id:'11-15',label:'第15回 総合'}];
function lessonPeriod(n){if(n>=1&&n<=5)return '1-5';if(n>=6&&n<=10)return '6-10';if(n>=11&&n<=15)return '11-15';return null}
async function goalsPage(){
 const saved=await getOne('settings','learningGoals')||{items:{}};
 const period=window.goalPeriod||'1-5';
 const g=saved.items[period]||{};
 const historyRows=await getAll('history');
 const units=catalog.subjects.flatMap(s=>(s.units||[]).map(u=>({...u,subject:s.name}))).filter(u=>lessonPeriod(Number(u.lessonNumber))===period);
 const unitIds=new Set(units.map(u=>u.id));
 const periodRows=historyRows.filter(r=>unitIds.has(r.unitId));
 const periodStats=(await getAll('questionStats')).filter(s=>units.some(u=>u.id===s.unitId&&u.subject===s.subject));
 const allQuestions=units.reduce((n,u)=>n+(u.questions?.length||0),0);
 const mastered=periodStats.filter(s=>s.mastered).length;
 const achievedRate=allQuestions?Math.round(mastered/allQuestions*100):0;
 const sessions=periodRows.length;
 const seconds=periodRows.reduce((n,r)=>n+(r.duration||0),0);
 root.innerHTML=`<section class="panel history-panel scroll-page"><div class="bilingual-heading"><h1>総合回ごとの学習目標</h1><span>LEARNING GOALS</span></div><label class="goal-select-label">対象期間<select id="goalPeriod">${GOAL_PERIODS.map(p=>`<option value="${p.id}" ${p.id===period?'selected':''}>${p.label}</option>`).join('')}</select></label><div class="goal-progress"><div><b>達成率</b><strong>${achievedRate}%</strong></div><div><b>学習回数</b><strong>${sessions}回</strong></div><div><b>学習時間</b><strong>${Math.floor(seconds/3600)}時間${Math.floor(seconds%3600/60)}分</strong></div></div><h2>目標を設定</h2><div class="goal-form"><label>達成率（%）<input type="number" min="1" max="100" id="goalRate" value="${g.rate??''}" placeholder="例：80"></label><label>学習回数（回）<input type="number" min="1" id="goalSessions" value="${g.sessions??''}" placeholder="例：10"></label><label>学習時間（分）<input type="number" min="1" id="goalMinutes" value="${g.minutes??''}" placeholder="例：300"></label></div><p class="muted">目標は期間ごとに保存されます。次の期間へ自動では引き継がれません。</p><div class="actions"><button class="secondary" id="goalBack">ホームへ戻る</button><button class="primary" id="saveGoals">目標を保存</button></div></section>`;
 document.getElementById('goalPeriod').onchange=e=>{window.goalPeriod=e.target.value;goalsPage()};
 document.getElementById('goalBack').onclick=home;
 document.getElementById('saveGoals').onclick=async()=>{
  const rate=document.getElementById('goalRate').value,sess=document.getElementById('goalSessions').value,mins=document.getElementById('goalMinutes').value;
  const valid=(v,min,max)=>v===''||(!isNaN(Number(v))&&Number(v)>=min&&(max===null||Number(v)<=max));
  if(!valid(rate,1,100)||!valid(sess,1,null)||!valid(mins,1,null)){alert('目標値を正しく入力してください。');return}
  saved.items[period]={rate:rate===''?null:Number(rate),sessions:sess===''?null:Number(sess),minutes:mins===''?null:Number(mins),updatedAt:new Date().toISOString()};
  await put('settings',{key:'learningGoals',items:saved.items});alert('学習目標を保存しました。');goalsPage();
 };
}

function japanDateParts(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 return {month:parts.find(x=>x.type==='month').value,day:parts.find(x=>x.type==='day').value};
}
function currentParentPin(){const p=japanDateParts();return `${p.month}${p.day}`;}
async function parentPinPrompt(){
 // Use an in-app PIN screen instead of the browser's native prompt().
 // Some browsers suppress repeated prompt() dialogs after the first use.
 root.innerHTML=`<section class="panel history-panel" style="max-width:460px;margin:8vh auto;text-align:center"><span class="eyebrow">PARENT AUTHENTICATION</span><div class="bilingual-heading"><h1>保護者PIN入力</h1><span>PARENT AUTHENTICATION</span></div><form id="parentPinForm"><input id="parentPinInput" class="text-answer" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="4桁のPIN" aria-label="保護者PIN" style="text-align:center;letter-spacing:.35em;max-width:220px;margin:12px auto"/><p id="parentPinError" role="alert" style="color:#b42318;min-height:1.5em"></p><div class="actions" style="justify-content:center"><button class="primary" type="submit">認証する</button><button class="secondary" type="button" id="cancelParentPin">キャンセル</button></div></form></section>`;
 const input=document.getElementById('parentPinInput');
 input.focus();
 document.getElementById('parentPinForm').onsubmit=async e=>{
  e.preventDefault();
  const entered=input.value.trim();
  if(!/^\d{4}$/.test(entered)){document.getElementById('parentPinError').textContent='4桁の数字を入力してください。';input.focus();return;}
  if(entered!==currentParentPin()){document.getElementById('parentPinError').textContent='PINが一致しません。もう一度確認してください。';input.value='';input.focus();return;}
  await parentPage();
 };
 document.getElementById('cancelParentPin').onclick=settingsPage;
}
async function parentPage(){
 root.innerHTML=`<section class="panel history-panel scroll-page"><span class="eyebrow">PARENT CONTROL</span><div class="bilingual-heading"><h1>保護者メニュー</h1><span>PARENT MENU</span></div><div class="parent-menu"><button class="mode" id="parentGoals">🎯　学習目標設定</button><button class="mode" id="parentBoneCount">🦴　骨本数の手動設定</button><button class="mode" id="parentSettings">⚙　アプリ設定</button><button class="mode" id="parentRecords">▤　成績・学習記録</button><button class="mode" id="parentData">📚　教材データ確認</button></div><div class="actions"><button class="primary" id="parentBack">ホームへ戻る</button></div></section>`;
 document.getElementById('parentGoals').onclick=goalsPage;
 document.getElementById('parentBoneCount').onclick=parentBoneCountPage;
 document.getElementById('parentSettings').onclick=settingsPage;
 document.getElementById('parentRecords').onclick=reportPage;
 document.getElementById('parentData').onclick=()=>alert('現在の教材はcontent/catalog.jsonに登録されています。教材管理画面は後続バージョンで追加します。');
 document.getElementById('parentBack').onclick=home;
}

async function parentBoneCountPage(){
 const ledger=await getBoneLedger();
 const currentBalance=Number(ledger.balance)||0;
 root.innerHTML=`<section class="panel history-panel scroll-page"><span class="eyebrow">BONE BALANCE</span><div class="bilingual-heading"><h1>骨本数の手動設定</h1><span>MANUAL BONE COUNT</span></div><p class="muted">骨データの引き継ぎや調整が必要な場合に、現在の累計骨本数を手動で設定できます。</p><div class="bone-total"><img class="bone-icon bone-icon-total" src="assets/bone-original.png" alt=""><span class="bone-multiply">×</span><strong id="manualBoneCurrent">${currentBalance}</strong></div><label class="setting-row" for="manualBoneInput"><span><b>設定する累計骨本数</b><small class="muted" style="display:block">0以上の整数を入力してください。</small></span><input id="manualBoneInput" type="number" min="0" step="1" inputmode="numeric" value="${currentBalance}" style="width:120px"></label><p class="muted">保存すると累計骨本数が入力値に置き換わります。週間ログインスタンプや過去の獲得履歴は変更しません。</p><div class="actions"><button class="primary" id="saveManualBone">この本数に設定</button><button class="secondary" id="manualBoneBack">保護者メニューへ戻る</button></div></section>`;
 document.getElementById('manualBoneBack').onclick=parentPage;
 document.getElementById('saveManualBone').onclick=async()=>{
  const input=document.getElementById('manualBoneInput');
  const value=Number(input.value);
  if(!Number.isSafeInteger(value)||value<0){alert('0以上の整数を入力してください。');input.focus();return;}
  const current=await getBoneLedger();
  const previous=Number(current.balance)||0;
  current.balance=value;
  current.entries=Array.isArray(current.entries)?current.entries:[];
  current.entries.push({type:'manual-adjustment',amount:value-previous,date:new Date().toISOString(),dateKey:localDateKey(),reason:`累計骨本数を${value}本に手動設定`});
  await put('settings',current);
  await refreshBoneBalance();
  alert(`累計骨本数を${value}本に設定しました。`);
  await parentBoneCountPage();
 };
}

async function backupPage(){
 root.innerHTML=`<section class="panel history-panel scroll-page"><span class="eyebrow">BACKUP & RESTORE</span><h1>学習データのバックアップ</h1><p class="muted">学習履歴・習得度・骨・設定・目標をJSONファイルに保存します。教材データは含みません。</p><div class="actions"><button class="primary" id="exportBackup">バックアップを書き出す</button><label class="secondary file-label">バックアップから復元<input type="file" id="importBackup" accept=".json,application/json" hidden></label><button class="secondary" id="backupBack">保護者メニューへ戻る</button></div><p class="muted">復元すると、この端末の学習記録・設定は選択したバックアップの内容に置き換わります。実行前に現在のデータもバックアップしてください。</p></section>`;
 document.getElementById('backupBack').onclick=parentPage;
 document.getElementById('exportBackup').onclick=async()=>{
  const data={app:'TeresaStudy',schemaVersion:1,exportedAt:new Date().toISOString(),stores:{}};
  for(const name of ['history','questionStats','settings','contentMeta'])data.stores[name]=await getAll(name);
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=`TeresaStudy_Backup_${localDateKey()}.json`;link.click();URL.revokeObjectURL(url);
 };
 document.getElementById('importBackup').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
   const data=JSON.parse(await file.text());
   if(data.app!=='TeresaStudy'||!data.stores||!Array.isArray(data.stores.history)||!Array.isArray(data.stores.questionStats)||!Array.isArray(data.stores.settings))throw new Error('バックアップ形式が正しくありません。');
   if(!confirm('現在の学習記録・設定をバックアップ内容で置き換えます。復元前のバックアップはありますか？'))return;
   for(const name of ['history','questionStats','settings','contentMeta']){
    const store=tx(name,'readwrite');await new Promise((resolve,reject)=>{const req=store.clear();req.onsuccess=resolve;req.onerror=()=>reject(req.error)});
    for(const row of data.stores[name]||[])await put(name,row);
   }
   alert('バックアップを復元しました。アプリを再読み込みします。');location.reload();
  }catch(err){alert(`復元できませんでした：${err.message}`)}
 };
}
async function settingsPage(){
 root.innerHTML=`<section class="panel"><span class="eyebrow">APP SETTINGS</span><div class="bilingual-heading"><h1>設定</h1><span>SETTINGS</span></div>
 <div class="setting-row"><span><b>アプリ名</b><small class="muted" style="display:block">テレサスタディ</small></span></div>
 <div class="setting-row"><span><b>教材データ</b><small class="muted" style="display:block">問題の内容は、教材を受け取り次第追加します。</small></span></div>
 <div class="actions"><button class="secondary" id="parentAccess">🔒　保護者メニュー</button><button class="primary" id="settingsBack">ホームへ戻る</button></div></section>`;
 document.getElementById('parentAccess').onclick=parentPinPrompt;
 document.getElementById('settingsBack').onclick=home;
}
async function init(){try{await openDB();const saved=await getOne('settings','appSettings');if(saved?.value)settings={...settings,...saved.value};const response=await fetch('./content/catalog.json');if(!response.ok)throw new Error('教材カタログを読み込めません');catalog=await response.json();home()}catch(e){root.innerHTML=`<section class="panel"><h1>起動できませんでした</h1><p>${esc(e.message)}</p><button class="primary" onclick="location.reload()">再読み込み</button></section>`}}
if('serviceWorker'in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(e=>console.error('SW registration failed',e)))}
init();
