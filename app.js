const DEFAULT_DECK = {"version": 2, "id": "sample-2026-12-03", "title": "今晚巩固｜I like / I have / I want", "description": "8道语音题卡。先自己回答，卡住再点提示。", "skills": ["I like...", "I have...", "I want..."], "cards": [{"id": "q1", "title": "喜欢小猫", "scene": "🐱", "sceneText": "你很喜欢小猫。", "question": "What do you like?", "answer": "I like cats.", "accepted": ["I like cats."], "hints": ["I like ...", "I like c..."], "focus": "like"}, {"id": "q2", "title": "我有一本书", "scene": "📘", "sceneText": "这本书已经是你的。", "question": "What do you have?", "answer": "I have a book.", "accepted": ["I have a book."], "hints": ["I have ...", "I have a ..."], "focus": "have"}, {"id": "q3", "title": "想要一个球", "scene": "⚽", "sceneText": "商店里的球你还没有，你很想要。", "question": "What do you want?", "answer": "I want a ball.", "accepted": ["I want a ball."], "hints": ["I want ...", "I want a ..."], "focus": "want"}, {"id": "q4", "title": "我有一个苹果", "scene": "🍎", "sceneText": "苹果已经在你手里。", "question": "What do you have?", "answer": "I have an apple.", "accepted": ["I have an apple."], "hints": ["I have ...", "I have an ..."], "focus": "have"}, {"id": "q5", "title": "喜欢小狗", "scene": "🐶", "sceneText": "你很喜欢小狗。", "question": "What do you like?", "answer": "I like dogs.", "accepted": ["I like dogs."], "hints": ["I like ...", "I like d..."], "focus": "like"}, {"id": "q6", "title": "想要小熊", "scene": "🧸", "sceneText": "玩具店里有一只小熊，你很想要。", "question": "What do you want?", "answer": "I want a teddy bear.", "accepted": ["I want a teddy bear."], "hints": ["I want ...", "I want a ..."], "focus": "want"}, {"id": "q7", "title": "礼貌回应", "scene": "🎁", "sceneText": "老师把东西递给你。", "question": "Here you are.", "answer": "Thank you.", "accepted": ["Thank you.", "Thanks."], "hints": ["Thank ...", "Thank y..."], "focus": "polite"}, {"id": "q8", "title": "最后挑战", "scene": "📖", "sceneText": "不看中文提示，听问题直接回答。", "question": "What do you have?", "answer": "I have a book.", "accepted": ["I have a book."], "hints": ["I have ...", "I have a ..."], "focus": "have"}]};
const $=s=>document.querySelector(s);
let deck=JSON.parse(localStorage.getItem("xj_v2_deck")||"null")||DEFAULT_DECK;
let idx=0, listening=false, recognition=null, transcript="", hintCount=0, revealed=false;
let results=JSON.parse(localStorage.getItem("xj_v2_results")||"{}"), deferredInstall=null;

function view(id){document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));$('#'+id).classList.add('active');window.scrollTo(0,0)}
function clean(s){return (s||'').toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9' ]/g,' ').replace(/\s+/g,' ').trim()}
function tokens(s){return clean(s).split(' ').filter(Boolean)}
function speak(text,rate=.76){if(!('speechSynthesis' in window))return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=rate;speechSynthesis.speak(u)}
function resultKey(card){return `${deck.id||'deck'}:${card.id}`}
function saveResults(){localStorage.setItem('xj_v2_results',JSON.stringify(results))}
function initHome(){
  $('#deckTitle').textContent=deck.title||'今晚巩固';
  $('#deckDesc').textContent=deck.description||`${deck.cards?.length||0} 道训练题`;
  $('#skillChips').innerHTML=(deck.skills||[]).map(s=>`<span>${s}</span>`).join('');
}
function steps(){
  $('#steps').innerHTML=deck.cards.map((c,i)=>{const r=results[resultKey(c)];return `<div class="step ${i===idx?'active':''} ${r?'done':''}">${r?'✓':'○'} ${c.title}</div>`}).join('')
}
function resetCardUI(){
  transcript=''; hintCount=0; revealed=false; listening=false;
  $('#voiceBtn').textContent='🎤 开始回答'; $('#voiceBtn').classList.remove('good');
  ['heard','feedback','hint','answerBox'].forEach(id=>$('#'+id).classList.add('hidden'));
}
function render(autoSpeak=true){
  const c=deck.cards[idx]; resetCardUI();
  $('#counter').textContent=`第 ${idx+1} / ${deck.cards.length} 题`;
  $('#cardTitle').textContent=c.title;
  $('#bar').style.width=`${((idx+1)/deck.cards.length)*100}%`;
  $('#scene').textContent=c.scene||'💬';
  $('#sceneText').textContent=c.sceneText||'';
  $('#question').textContent=c.question;
  $('#answerText').textContent=c.answer;
  $('#prevBtn').disabled=idx===0;
  $('#nextBtn').textContent=idx===deck.cards.length-1?'完成训练':'下一题';
  steps(); view('lesson');
  if(autoSpeak)setTimeout(()=>speak(c.question,.78),250);
}
function levenshtein(a,b){const m=a.length,n=b.length,d=Array.from({length:m+1},()=>Array(n+1).fill(0));for(let i=0;i<=m;i++)d[i][0]=i;for(let j=0;j<=n;j++)d[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n]}
function similarity(a,b){a=clean(a);b=clean(b);if(!a&&!b)return 1;return 1-levenshtein(a,b)/Math.max(a.length,b.length,1)}
function articleOnlyMiss(got,expected){const g=tokens(got).filter(x=>!['a','an','the'].includes(x));const e=tokens(expected).filter(x=>!['a','an','the'].includes(x));return g.join(' ')==e.join(' ') && clean(got)!==clean(expected)}
function pluralOnlyMiss(got,expected){let g=tokens(got),e=tokens(expected);if(g.length!==e.length)return false;let dif=0;for(let i=0;i<g.length;i++){if(g[i]===e[i])continue;if(g[i]+'s'===e[i]||e[i]+'s'===g[i])dif++;else return false}return dif===1}
function frame(s){const t=tokens(s);return t.slice(0,2).join(' ')}
function objectWords(s){return tokens(s).filter(x=>!['i','like','have','want','a','an','the','thank','you','thanks'].includes(x))}
function evaluate(got,c){
  const accepted=(c.accepted&&c.accepted.length?c.accepted:[c.answer]);
  const exact=accepted.some(a=>clean(got)===clean(a));
  if(exact)return {level:'correct',title:'✓ 说对啦',msg:`很好，就是 ${c.answer}`};
  const best=accepted.map(a=>({a,score:similarity(got,a)})).sort((x,y)=>y.score-x.score)[0];
  if(!clean(got))return {level:'wrong',title:'没有听清',msg:'可以再说一次。说完以后再点“说完并判断”。'};
  if(articleOnlyMiss(got,best.a))return {level:'close',title:'很接近',msg:`句型和主要单词都对了。再注意小词 ${tokens(best.a).find(x=>['a','an','the'].includes(x))||'a/an'}。`};
  if(pluralOnlyMiss(got,best.a))return {level:'close',title:'很接近',msg:'主要意思对了，再注意单复数。听一遍标准答案再试一次。'};
  const ef=frame(best.a),gf=frame(got);
  const objE=objectWords(best.a),objG=objectWords(got);
  const sharesObj=objE.some(x=>objG.includes(x));
  if(ef&&gf&&ef!==gf&&sharesObj && ['i like','i have','i want'].includes(ef))return {level:'close',title:'物品说对了，句型要换一下',msg:`这一题要用 ${ef==='i like'?'I like...':ef==='i have'?'I have...':'I want...'}。再试一次。`};
  if(best.score>=.72)return {level:'close',title:'已经很接近了',msg:'有一小部分还不一样。可以再说一次，或者点提示。'};
  return {level:'wrong',title:'再想一想',msg:'这次和目标句差得有一点多。先点“给我一点提示”会更容易。'};
}
function record(c,ev){
  const key=resultKey(c), old=results[key]||{attempts:0};
  results[key]={title:c.title,question:c.question,answer:c.answer,transcript,attempts:(old.attempts||0)+1,outcome:ev.level,hints:Math.max(old.hints||0,hintCount),revealed:old.revealed||revealed,updated:new Date().toISOString()};
  saveResults(); steps();
}
function finishAndJudge(){
  const c=deck.cards[idx];
  try{recognition&&recognition.stop()}catch(e){}
  listening=false; $('#voiceBtn').textContent='🎤 再回答一次';
  const ev=evaluate(transcript,c); record(c,ev);
  $('#feedback').className=`feedback ${ev.level==='correct'?'good':ev.level==='close'?'close':'wrong'}`;
  $('#feedback').innerHTML=`<strong>${ev.title}</strong>${ev.msg}`;
  $('#feedback').classList.remove('hidden');
  if(ev.level==='correct')speak('Great job!',.82);
}
function startVoice(){
  if(listening){finishAndJudge();return}
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){$('#feedback').className='feedback wrong';$('#feedback').innerHTML='<strong>当前浏览器不支持语音识别</strong>建议换 Chrome 再试。';$('#feedback').classList.remove('hidden');return}
  transcript=''; listening=true;
  $('#feedback').classList.add('hidden');
  $('#heard').textContent='🎤 正在听……说完后点“说完并判断”';$('#heard').classList.remove('hidden');
  $('#voiceBtn').textContent='✅ 说完并判断';$('#voiceBtn').classList.add('good');
  try{
    recognition=new SR(); recognition.lang='en-US'; recognition.continuous=true; recognition.interimResults=true;
    let final='';
    recognition.onresult=e=>{let live='';for(let i=e.resultIndex;i<e.results.length;i++){const s=e.results[i][0].transcript;e.results[i].isFinal?final+=s+' ':live+=s+' '}transcript=(final+live).trim();$('#heard').textContent='我听到：'+(transcript||'……')};
    recognition.onerror=e=>{$('#heard').textContent='语音识别暂时没有听清，可以再试一次。'};
    recognition.onend=()=>{if(listening){try{recognition.start()}catch(e){}}};
    recognition.start();
  }catch(e){listening=false;$('#voiceBtn').textContent='🎤 开始回答'}
}
function showHint(){const c=deck.cards[idx],hs=c.hints||[];hintCount=Math.min(hs.length, hintCount+1);const text=hs[Math.max(0,hintCount-1)]||'先听一遍问题，再想想。';$('#hintLabel').textContent=`提示 ${Math.max(1,hintCount)} / ${Math.max(1,hs.length)}`;$('#hintText').textContent=text;$('#hint').classList.remove('hidden');if(/[A-Za-z]/.test(text))speak(text,.68)}
function showAnswer(){const c=deck.cards[idx];revealed=true;$('#answerBox').classList.remove('hidden');speak(c.answer,.66);const key=resultKey(c),old=results[key]||{attempts:0};results[key]={...old,title:c.title,question:c.question,answer:c.answer,revealed:true,hints:Math.max(old.hints||0,hintCount),updated:new Date().toISOString()};saveResults()}
function statusText(r){if(!r)return '未作答';if(r.revealed)return r.outcome==='correct'?'看答案后答对':'看过答案';return r.outcome==='correct'?'独立正确':r.outcome==='close'?'接近':'需继续练'}
function parent(){
  view('parent');
  const rows=deck.cards.map(c=>{const r=results[resultKey(c)];return `<tr><td><b>${c.title}</b><div class="muted">${c.answer}</div></td><td>${statusText(r)}</td><td>${r?.transcript||'—'}</td></tr>`}).join('');
  $('#rows').innerHTML=rows||'<tr><td colspan="3">还没有训练记录。</td></tr>';
}
function makeSummary(){
  const lines=[`小酱晚课巩固总结｜${deck.title||''}`];
  deck.cards.forEach(c=>{const r=results[resultKey(c)];lines.push(`${c.title}：${statusText(r)}${r?.transcript?`｜识别 ${r.transcript}`:''}${r?.attempts?`｜尝试 ${r.attempts} 次`:''}${r?.hints?`｜提示 ${r.hints} 次`:''}`)});
  return lines.join('\n')
}
function validateDeck(o){return o&&Array.isArray(o.cards)&&o.cards.length>0&&o.cards.every(c=>c.id&&c.title&&c.question&&c.answer)}
function convertOld(o){if(o?.evening?.tasks){return {version:2,id:'import-'+Date.now(),title:o.evening.title||'今晚巩固',description:'从旧课程格式自动转换',skills:[],cards:o.evening.tasks.map((t,i)=>({id:t.id||'q'+(i+1),title:t.title||`第${i+1}题`,scene:t.scene||(t.items?.[0]?.e)||'💬',sceneText:/[一-龥]/.test(t.prompt||'')?t.prompt:'',question:/[一-龥]/.test(t.prompt||'')?(t.question||'Please answer in English.'):(t.prompt||'Please answer.'),answer:t.target||(t.frame?`${t.frame} ${t.items?.[0]?.a||''} ${t.items?.[0]?.w||''}`.replace(/\s+/g,' ').trim()+'.':''),accepted:t.target?[t.target]:[],hints:t.hints||[],focus:t.skill||''})).filter(c=>c.answer)}}return null}

$('#startBtn').onclick=()=>{idx=0;render(true)};
$('#questionAudioBtn').onclick=()=>speak(deck.cards[idx].question,.78);
$('#answerAudioBtn').onclick=()=>speak(deck.cards[idx].answer,.66);
$('#voiceBtn').onclick=startVoice;
$('#hintBtn').onclick=showHint;
$('#answerBtn').onclick=showAnswer;
$('#prevBtn').onclick=()=>{if(idx>0){idx--;render(false)}};
$('#nextBtn').onclick=()=>{if(idx<deck.cards.length-1){idx++;render(true)}else parent()};
$('#parentBtn').onclick=parent;$('#homeBtn').onclick=()=>{initHome();view('home')};
$('#copyBtn').onclick=async()=>{const t=makeSummary();try{await navigator.clipboard.writeText(t);alert('课后总结已复制，回到 ChatGPT 粘贴即可。')}catch(e){prompt('请复制下面内容',t)}};
$('#clearResultsBtn').onclick=()=>{if(confirm('只清空当前这组题的训练记录吗？')){deck.cards.forEach(c=>delete results[resultKey(c)]);saveResults();parent()}};
$('#importBtn').onclick=()=>{try{let o=JSON.parse($('#importBox').value.trim());if(!validateDeck(o))o=convertOld(o);if(!validateDeck(o))throw new Error('format');deck=o;localStorage.setItem('xj_v2_deck',JSON.stringify(deck));idx=0;initHome();$('#importStatus').textContent=`已导入：${deck.title}（${deck.cards.length}题）。返回首页即可开始。`;$('#importStatus').classList.remove('hidden')}catch(e){$('#importStatus').textContent='导入失败。请确认粘贴的是完整的 Pad 巩固题 JSON。';$('#importStatus').classList.remove('hidden')}};
$('#restoreBtn').onclick=()=>{deck=DEFAULT_DECK;localStorage.removeItem('xj_v2_deck');initHome();$('#importStatus').textContent='已恢复示例题库。';$('#importStatus').classList.remove('hidden')};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('#installBtn').classList.remove('hidden')});
$('#installBtn').onclick=async()=>{if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('#installBtn').classList.add('hidden')}};
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('service-worker.js?v=2'));
initHome();
