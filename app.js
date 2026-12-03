const DEFAULT_DECK = {"version": 2, "id": "sample-2026-12-03", "title": "今晚巩固｜I like / I have / I want", "description": "8道语音题卡。先自己回答，卡住再点提示。", "skills": ["I like...", "I have...", "I want..."], "cards": [{"id": "q1", "title": "喜欢小猫", "scene": "🐱", "sceneText": "你很喜欢小猫。", "question": "What do you like?", "answer": "I like cats.", "accepted": ["I like cats."], "hints": ["I like ...", "I like c..."], "focus": "like"}, {"id": "q2", "title": "我有一本书", "scene": "📘", "sceneText": "这本书已经是你的。", "question": "What do you have?", "answer": "I have a book.", "accepted": ["I have a book."], "hints": ["I have ...", "I have a ..."], "focus": "have"}, {"id": "q3", "title": "想要一个球", "scene": "⚽", "sceneText": "商店里的球你还没有，你很想要。", "question": "What do you want?", "answer": "I want a ball.", "accepted": ["I want a ball."], "hints": ["I want ...", "I want a ..."], "focus": "want"}, {"id": "q4", "title": "我有一个苹果", "scene": "🍎", "sceneText": "苹果已经在你手里。", "question": "What do you have?", "answer": "I have an apple.", "accepted": ["I have an apple."], "hints": ["I have ...", "I have an ..."], "focus": "have"}, {"id": "q5", "title": "喜欢小狗", "scene": "🐶", "sceneText": "你很喜欢小狗。", "question": "What do you like?", "answer": "I like dogs.", "accepted": ["I like dogs."], "hints": ["I like ...", "I like d..."], "focus": "like"}, {"id": "q6", "title": "想要小熊", "scene": "🧸", "sceneText": "玩具店里有一只小熊，你很想要。", "question": "What do you want?", "answer": "I want a teddy bear.", "accepted": ["I want a teddy bear."], "hints": ["I want ...", "I want a ..."], "focus": "want"}, {"id": "q7", "title": "礼貌回应", "scene": "🎁", "sceneText": "老师把东西递给你。", "question": "Here you are.", "answer": "Thank you.", "accepted": ["Thank you.", "Thanks."], "hints": ["Thank ...", "Thank y..."], "focus": "polite"}, {"id": "q8", "title": "最后挑战", "scene": "📖", "sceneText": "不看中文提示，听问题直接回答。", "question": "What do you have?", "answer": "I have a book.", "accepted": ["I have a book."], "hints": ["I have ...", "I have a ..."], "focus": "have"}]};

const $=s=>document.querySelector(s);
let deck=JSON.parse(localStorage.getItem("xj_v2_deck")||"null")||DEFAULT_DECK;
let idx=0, listening=false, recognition=null, recognitionActive=false, stoppingForJudge=false;
let transcript="", finalTranscript="", interimTranscript="", hintCount=0, revealed=false;
let gotAudio=false, gotSpeech=false, judgeTimer=null;
let results=JSON.parse(localStorage.getItem("xj_v2_results")||"{}"), deferredInstall=null;

let speechVoices=[];
let selectedVoiceName=localStorage.getItem("xj_voice_name")||"";
let activeAudio=null;

function view(id){document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));$('#'+id).classList.add('active');window.scrollTo(0,0)}
function clean(s){return (s||'').toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9' ]/g,' ').replace(/\s+/g,' ').trim()}
function tokens(s){return clean(s).split(' ').filter(Boolean)}

function voiceScore(v){
  const n=(v.name||'').toLowerCase(), l=(v.lang||'').toLowerCase();
  if(!l.startsWith('en'))return -999;
  let s=0;
  if(l==='en-us')s+=35; else if(l.startsWith('en-us'))s+=32; else if(l.startsWith('en-gb'))s+=24; else s+=14;
  if(/natural|premium|enhanced|neural/.test(n))s+=120;
  if(/google/.test(n))s+=85;
  if(/microsoft/.test(n))s+=70;
  if(/aria|jenny|ava|sonia|samantha|serena|allison|susan|karen|moira|victoria/.test(n))s+=55;
  if(/female|woman/.test(n))s+=15;
  if(v.default)s+=8;
  return s;
}
function bestEnglishVoice(){
  const english=speechVoices.filter(v=>(v.lang||'').toLowerCase().startsWith('en'));
  if(!english.length)return null;
  if(selectedVoiceName){
    const saved=english.find(v=>v.name===selectedVoiceName);
    if(saved)return saved;
  }
  return [...english].sort((a,b)=>voiceScore(b)-voiceScore(a))[0]||english[0];
}
function loadVoices(){
  if(!('speechSynthesis' in window))return;
  speechVoices=window.speechSynthesis.getVoices()||[];
  const sel=$('#voiceSelect');
  if(sel){
    const english=speechVoices.filter(v=>(v.lang||'').toLowerCase().startsWith('en'));
    sel.innerHTML='';
    if(!english.length){
      sel.innerHTML='<option>当前设备暂未返回英文声音</option>';
      sel.disabled=true;
    }else{
      sel.disabled=false;
      const best=bestEnglishVoice();
      english.sort((a,b)=>voiceScore(b)-voiceScore(a)).forEach(v=>{
        const o=document.createElement('option');
        o.value=v.name;
        o.textContent=`${v.name} (${v.lang})${v===best?' · 推荐':''}`;
        sel.appendChild(o);
      });
      if(best)sel.value=best.name;
    }
  }
  updateVoiceStatus();
}
function updateVoiceStatus(){
  const el=$('#voiceStatus'); if(!el)return;
  const v=bestEnglishVoice();
  el.textContent=v?`当前使用：${v.name}（${v.lang}）`:'当前设备没有返回可选英文声音，将使用系统默认声音。';
}
function stopAudio(){
  try{window.speechSynthesis?.cancel()}catch(e){}
  try{if(activeAudio){activeAudio.pause();activeAudio.currentTime=0}}catch(e){}
  activeAudio=null;
}
function speak(text,rate=.9,audioUrl=""){
  stopAudio();
  if(audioUrl){
    activeAudio=new Audio(audioUrl);
    activeAudio.play().catch(()=>speak(text,rate,""));
    return;
  }
  if(!('speechSynthesis' in window))return;
  const u=new SpeechSynthesisUtterance(text);
  const v=bestEnglishVoice();
  if(v){u.voice=v;u.lang=v.lang||'en-US'}else u.lang='en-US';
  u.rate=rate;
  u.pitch=1.0;
  u.volume=1;
  window.speechSynthesis.speak(u);
}
function playQuestion(c){speak(c.question,.9,c.questionAudio||"")}
function playAnswer(c){speak(c.answer,.82,c.answerAudio||"")}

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
function resetRecognitionState(){
  try{if(recognitionActive&&recognition)recognition.abort()}catch(e){}
  clearTimeout(judgeTimer);
  recognition=null; recognitionActive=false; listening=false; stoppingForJudge=false;
  transcript=''; finalTranscript=''; interimTranscript=''; gotAudio=false; gotSpeech=false;
}
function resetCardUI(){
  resetRecognitionState(); hintCount=0; revealed=false;
  $('#voiceBtn').disabled=false;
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
  if(autoSpeak)setTimeout(()=>playQuestion(c),350);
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
  if(!clean(got)){
    let msg='可以再说一次。';
    if(!gotAudio)msg='麦克风权限已经单独测试通过，但语音识别服务没有确认音频事件。重点看上方“麦克风与识别状态”。';
    else if(!gotSpeech)msg='麦克风测试正常，但语音识别服务没有返回英文内容。重点看上方错误代码。';
    return {level:'wrong',title:'没有识别到回答',msg};
  }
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
function showHeard(text,cls=''){
  const h=$('#heard');
  h.className='heard'+(cls?' '+cls:'');
  h.textContent=text;
  h.classList.remove('hidden');
}

function judgeNow(){
  if(!stoppingForJudge)return;
  stoppingForJudge=false;
  clearTimeout(judgeTimer);
  listening=false; recognitionActive=false;
  $('#voiceBtn').disabled=false;
  $('#voiceBtn').textContent='🎤 再回答一次';
  $('#voiceBtn').classList.remove('good');
  transcript=(finalTranscript+' '+interimTranscript).replace(/\s+/g,' ').trim();
  const c=deck.cards[idx], ev=evaluate(transcript,c);
  if(transcript)showHeard('我听到：'+transcript,'speech');
  record(c,ev);
  $('#feedback').className=`feedback ${ev.level==='correct'?'good':ev.level==='close'?'close':'wrong'}`;
  $('#feedback').innerHTML=`<strong>${ev.title}</strong>${ev.msg}`;
  $('#feedback').classList.remove('hidden');
  if(ev.level==='correct')speak('Great job!',.92);
}
function stopAndJudge(){
  if(stoppingForJudge)return;
  stoppingForJudge=true;
  $('#voiceBtn').disabled=true;
  showHeard('正在整理刚才的回答，请稍等一下……','processing');

  if(recognition && recognitionActive){
    try{
      recognition.stop();
      judgeTimer=setTimeout(judgeNow,1800);
    }catch(e){
      setTimeout(judgeNow,180);
    }
  }else{
    setTimeout(judgeNow,180);
  }
}
function friendlyRecognitionError(code){
  const map={
    'not-allowed':'没有麦克风权限。请在浏览器网站权限里允许麦克风。',
    'service-not-allowed':'浏览器没有允许语音识别服务。',
    'audio-capture':'没有检测到可用麦克风。',
    'network':'语音识别网络服务连接失败，可以检查网络或换 Chrome。',
    'no-speech':'暂时没有检测到清楚的英文语音。',
    'aborted':'语音识别已停止。'
  };
  return map[code]||`语音识别出现问题：${code}`;
}

async function checkMicPermissionAndStream(){
  const diag=$('#micDiag');
  if(diag)diag.classList.remove('hidden');
  const perm=$('#micPermLine');
  const streamLine=$('#micStreamLine');
  const speechLine=$('#speechLine');
  const eventLine=$('#eventLine');

  if(perm){perm.textContent='权限：检测中…';perm.className='';}
  if(streamLine){streamLine.textContent='麦克风：检测中…';streamLine.className='';}
  if(speechLine){speechLine.textContent='语音识别：尚未启动';speechLine.className='';}
  if(eventLine)eventLine.textContent='正在向浏览器申请麦克风';

  try{
    if(navigator.permissions?.query){
      try{
        const p=await navigator.permissions.query({name:'microphone'});
        if(perm){
          perm.textContent=`权限：${p.state==='granted'?'已允许':p.state==='prompt'?'等待询问':'已拒绝'}`;
          perm.className=p.state==='granted'?'diag-ok':p.state==='denied'?'diag-bad':'diag-warn';
        }
      }catch(e){
        if(perm)perm.textContent='权限：浏览器未提供权限查询，但仍会直接测试麦克风';
      }
    }else{
      if(perm)perm.textContent='权限：浏览器未提供权限查询，但仍会直接测试麦克风';
    }

    if(!navigator.mediaDevices?.getUserMedia){
      if(streamLine){
        streamLine.textContent='麦克风：浏览器不支持 getUserMedia';
        streamLine.className='diag-bad';
      }
      return {ok:false};
    }

    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    const track=stream.getAudioTracks()[0];

    if(track && track.readyState==='live'){
      if(streamLine){
        streamLine.textContent='麦克风：已成功打开';
        streamLine.className='diag-ok';
      }
      if(eventLine)eventLine.textContent='麦克风测试通过，准备启动英文语音识别';
    }else{
      if(streamLine){
        streamLine.textContent='麦克风：没有可用音轨';
        streamLine.className='diag-bad';
      }
      stream.getTracks().forEach(t=>t.stop());
      return {ok:false};
    }

    stream.getTracks().forEach(t=>t.stop());
    await new Promise(resolve=>setTimeout(resolve,200));
    return {ok:true};
  }catch(e){
    if(streamLine){
      streamLine.textContent=`麦克风：打开失败（${e.name||'error'}）`;
      streamLine.className='diag-bad';
    }
    if(eventLine)eventLine.textContent=e.message||'无法打开麦克风';
    return {ok:false};
  }
}

function setSpeechDiag(text,kind=''){
  const el=$('#speechLine');
  if(el){
    el.textContent='语音识别：'+text;
    el.className=kind?`diag-${kind}`:'';
  }
}
function setEventDiag(text){
  const el=$('#eventLine');
  if(el)el.textContent=text;
}

async function startVoice(){
  if(listening){
    stopAndJudge();
    return;
  }

  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const diag=$('#micDiag');
  if(diag)diag.classList.remove('hidden');

  if(!SR){
    setSpeechDiag('当前浏览器不支持 SpeechRecognition','bad');
    setEventDiag('麦克风权限可能正常，但这个浏览器没有网页语音识别接口。');
    $('#feedback').className='feedback wrong';
    $('#feedback').innerHTML='<strong>当前浏览器没有提供网页语音识别接口</strong>建议先用最新版 Chrome 测试。';
    $('#feedback').classList.remove('hidden');
    return;
  }

  const mic=await checkMicPermissionAndStream();
  if(!mic.ok){
    $('#feedback').className='feedback wrong';
    $('#feedback').innerHTML='<strong>麦克风测试没有通过</strong>请根据上方状态提示检查权限。';
    $('#feedback').classList.remove('hidden');
    return;
  }

  stopAudio();
  transcript='';
  finalTranscript='';
  interimTranscript='';
  gotAudio=false;
  gotSpeech=false;
  listening=true;
  stoppingForJudge=false;

  $('#feedback').classList.add('hidden');
  $('#voiceBtn').disabled=false;
  $('#voiceBtn').textContent='✅ 说完并判断';
  $('#voiceBtn').classList.add('good');

  showHeard('麦克风正常，正在启动英文语音识别……','listening');
  setSpeechDiag('启动中…','warn');
  setEventDiag('请等页面显示“现在可以开始说英语”后再开口');

  try{
    recognition=new SR();
    recognition.lang='en-US';
    recognition.continuous=false;
    recognition.interimResults=true;
    recognition.maxAlternatives=3;

    recognition.onstart=()=>{
      recognitionActive=true;
      setSpeechDiag('已启动','ok');
      setEventDiag('现在可以开始说英语');
      showHeard('现在可以开始说英语。说完后点“说完并判断”。','listening');
    };

    recognition.onaudiostart=()=>{
      gotAudio=true;
      setEventDiag('识别服务已开始接收音频');
    };

    recognition.onsoundstart=()=>{
      setEventDiag('检测到声音');
    };

    recognition.onspeechstart=()=>{
      gotSpeech=true;
      setEventDiag('检测到语音');
      showHeard('听到你开始说话了……','speech');
    };

    recognition.onresult=e=>{
      let live='';
      for(let i=e.resultIndex;i<e.results.length;i++){
        const text=e.results[i][0].transcript;
        if(e.results[i].isFinal){
          finalTranscript+=text+' ';
        }else{
          live+=text+' ';
        }
      }
      interimTranscript=live.trim();
      transcript=(finalTranscript+' '+interimTranscript).replace(/\s+/g,' ').trim();

      if(transcript){
        setSpeechDiag('已返回文字','ok');
        setEventDiag('已经收到识别文字，可以点“说完并判断”');
        showHeard('我听到：'+transcript,'speech');
      }
    };

    recognition.onerror=e=>{
      setSpeechDiag(`错误：${e.error}`,'bad');
      setEventDiag(friendlyRecognitionError(e.error));
      if(e.error!=='aborted'){
        showHeard(friendlyRecognitionError(e.error),'processing');
      }
    };

    recognition.onend=()=>{
      recognitionActive=false;

      if(stoppingForJudge){
        clearTimeout(judgeTimer);
        judgeTimer=setTimeout(judgeNow,350);
        return;
      }

      if(listening){
        if(transcript){
          setEventDiag('识别已自动结束，已保留识别文字');
          showHeard(`我听到：${transcript}。现在点“说完并判断”。`,'speech');
        }else{
          setSpeechDiag('已结束，但没有返回文字','warn');
          setEventDiag('麦克风测试正常，但浏览器语音识别没有返回英文文字');
          showHeard('麦克风正常，但语音识别没有返回文字。','processing');
        }
      }
    };

    recognition.start();
  }catch(e){
    listening=false;
    recognitionActive=false;
    $('#voiceBtn').textContent='🎤 开始回答';
    $('#voiceBtn').classList.remove('good');
    setSpeechDiag('启动失败','bad');
    setEventDiag(e.message||String(e));
    showHeard('语音识别启动失败。麦克风权限本身已经通过。','processing');
  }
}
function showHint(){const c=deck.cards[idx],hs=c.hints||[];hintCount=Math.min(hs.length, hintCount+1);const text=hs[Math.max(0,hintCount-1)]||'先听一遍问题，再想想。';$('#hintLabel').textContent=`提示 ${Math.max(1,hintCount)} / ${Math.max(1,hs.length)}`;$('#hintText').textContent=text;$('#hint').classList.remove('hidden');if(/[A-Za-z]/.test(text))speak(text,.82)}
function showAnswer(){const c=deck.cards[idx];revealed=true;$('#answerBox').classList.remove('hidden');playAnswer(c);const key=resultKey(c),old=results[key]||{attempts:0};results[key]={...old,title:c.title,question:c.question,answer:c.answer,revealed:true,hints:Math.max(old.hints||0,hintCount),updated:new Date().toISOString()};saveResults()}
function statusText(r){if(!r)return '未作答';if(r.revealed)return r.outcome==='correct'?'看答案后答对':'看过答案';return r.outcome==='correct'?'独立正确':r.outcome==='close'?'接近':'需继续练'}
function parent(){
  view('parent'); loadVoices();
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


// ===== v2.3 浏览器本地 Whisper 语音识别 =====
let whisperPipe=null;
let whisperLoading=null;
let whisperRecorder=null;
let whisperChunks=[];
let whisperStream=null;
let whisperRecording=false;
let whisperStartedAt=0;

function setDiagLine(id,text,kind=''){
  const el=$(id);
  if(!el)return;
  el.textContent=text;
  el.className=kind?`diag-${kind}`:'';
}

async function loadWhisperModel(){
  if(whisperPipe)return whisperPipe;
  if(whisperLoading)return whisperLoading;

  setSpeechDiag('准备本地 Whisper 模型…','warn');
  setEventDiag('第一次使用需要下载英文识别模型，后续会使用浏览器缓存。');
  showHeard('第一次使用正在准备本地英文识别模型，请稍等……','processing');

  whisperLoading=(async()=>{
    const mod=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2');
    const { pipeline, env }=mod;
    env.allowLocalModels=false;
    env.useBrowserCache=true;

    const options={
      dtype:'q8',
      progress_callback:(p)=>{
        if(p && p.status==='progress' && typeof p.progress==='number'){
          const pct=Math.max(0,Math.min(100,Math.round(p.progress)));
          setEventDiag(`正在下载/载入本地英文识别模型：${pct}%`);
          showHeard(`正在准备本地识别模型：${pct}%`,'processing');
        }else if(p && p.status){
          setEventDiag(`本地识别模型：${p.status}`);
        }
      }
    };

    if(navigator.gpu){
      options.device='webgpu';
    }

    try{
      whisperPipe=await pipeline(
        'automatic-speech-recognition',
        'onnx-community/whisper-tiny.en',
        options
      );
    }catch(err){
      // 部分设备 WebGPU 不稳定，自动退回 WASM
      if(options.device==='webgpu'){
        delete options.device;
        setEventDiag('WebGPU 初始化失败，正在切换到兼容模式…');
        whisperPipe=await pipeline(
          'automatic-speech-recognition',
          'onnx-community/whisper-tiny.en',
          options
        );
      }else{
        throw err;
      }
    }

    setSpeechDiag('本地 Whisper 已就绪','ok');
    setEventDiag('模型已就绪，可以开始回答');
    return whisperPipe;
  })().catch(err=>{
    whisperLoading=null;
    setSpeechDiag('本地模型加载失败','bad');
    setEventDiag(err?.message||String(err));
    showHeard('本地英文识别模型加载失败。请检查网络后再试一次。','processing');
    throw err;
  });

  return whisperLoading;
}

async function decodeForWhisper(blob){
  const arr=await blob.arrayBuffer();

  // 先由浏览器解码录音格式
  const ctx=new (window.AudioContext||window.webkitAudioContext)();
  const decoded=await ctx.decodeAudioData(arr.slice(0));
  const src=decoded.getChannelData(0);

  // Whisper 需要 16 kHz。若设备采样率不同，用线性插值重采样。
  const fromRate=decoded.sampleRate;
  const toRate=16000;
  let out;
  if(fromRate===toRate){
    out=new Float32Array(src);
  }else{
    const newLen=Math.max(1,Math.round(src.length*toRate/fromRate));
    out=new Float32Array(newLen);
    const ratio=fromRate/toRate;
    for(let i=0;i<newLen;i++){
      const pos=i*ratio;
      const left=Math.floor(pos);
      const right=Math.min(src.length-1,left+1);
      const frac=pos-left;
      out[i]=src[left]*(1-frac)+src[right]*frac;
    }
  }
  try{await ctx.close()}catch(e){}
  return out;
}

function audioLevel(samples){
  if(!samples?.length)return 0;
  let sum=0;
  const step=Math.max(1,Math.floor(samples.length/12000));
  let n=0;
  for(let i=0;i<samples.length;i+=step){
    const v=samples[i];
    sum+=v*v;
    n++;
  }
  return Math.sqrt(sum/Math.max(1,n));
}

async function beginWhisperRecording(){
  const diag=$('#micDiag');
  if(diag)diag.classList.remove('hidden');

  setDiagLine('#micPermLine','权限：检查中…');
  setDiagLine('#micStreamLine','麦克风：准备中…');
  setSpeechDiag('本地 Whisper 准备中…','warn');

  try{
    await loadWhisperModel();
  }catch(e){
    $('#feedback').className='feedback wrong';
    $('#feedback').innerHTML='<strong>本地识别模型没有准备成功</strong>请检查网络后重新点“开始回答”。';
    $('#feedback').classList.remove('hidden');
    return;
  }

  try{
    whisperStream=await navigator.mediaDevices.getUserMedia({
      audio:{
        echoCancellation:true,
        noiseSuppression:true,
        autoGainControl:true
      }
    });
    setDiagLine('#micPermLine','权限：已允许','ok');
    setDiagLine('#micStreamLine','麦克风：正在录音','ok');
  }catch(e){
    setDiagLine('#micPermLine','权限：无法使用','bad');
    setDiagLine('#micStreamLine',`麦克风：打开失败（${e.name||'error'}）`,'bad');
    setEventDiag(e.message||'无法打开麦克风');
    return;
  }

  const mimeCandidates=[
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4'
  ];
  let mime='';
  for(const m of mimeCandidates){
    if(window.MediaRecorder?.isTypeSupported?.(m)){mime=m;break}
  }

  try{
    whisperRecorder=mime?new MediaRecorder(whisperStream,{mimeType:mime}):new MediaRecorder(whisperStream);
  }catch(e){
    whisperRecorder=new MediaRecorder(whisperStream);
  }

  whisperChunks=[];
  whisperRecorder.ondataavailable=e=>{
    if(e.data && e.data.size>0)whisperChunks.push(e.data);
  };
  whisperRecorder.onstop=processWhisperRecording;

  whisperRecorder.start(250);
  whisperRecording=true;
  whisperStartedAt=Date.now();
  transcript='';
  finalTranscript='';
  interimTranscript='';
  $('#feedback').classList.add('hidden');
  $('#voiceBtn').textContent='✅ 说完并判断';
  $('#voiceBtn').classList.add('good');
  setSpeechDiag('本地 Whisper 录音中','ok');
  setEventDiag('现在可以开始说英语');
  showHeard('正在录音。说完后点“说完并判断”。','listening');
}

async function processWhisperRecording(){
  const duration=(Date.now()-whisperStartedAt)/1000;
  try{
    const blob=new Blob(whisperChunks,{type:whisperRecorder?.mimeType||'audio/webm'});
    whisperStream?.getTracks?.().forEach(t=>t.stop());
    whisperStream=null;
    whisperRecording=false;
    $('#voiceBtn').disabled=true;
    $('#voiceBtn').textContent='⏳ 正在识别…';
    setDiagLine('#micStreamLine','麦克风：录音完成','ok');
    setSpeechDiag('Whisper 正在本机识别…','warn');
    setEventDiag(`已录制 ${duration.toFixed(1)} 秒，正在转成文字`);
    showHeard('正在本机识别刚才的回答……','processing');

    if(duration<0.35){
      throw new Error('录音时间太短，请重新说一次。');
    }

    const samples=await decodeForWhisper(blob);
    const level=audioLevel(samples);
    if(level<0.002){
      throw new Error('录音声音太小，没有检测到清楚的人声。');
    }

    const pipe=await loadWhisperModel();
    const result=await pipe(samples,{
      language:'en',
      task:'transcribe',
      chunk_length_s:20,
      stride_length_s:2
    });

    transcript=(result?.text||'').trim().replace(/^[\s.,!?]+|[\s.,!?]+$/g,'');
    setSpeechDiag('Whisper 已返回文字','ok');
    setEventDiag(transcript?'识别完成，可以查看评分':'识别完成，但没有得到文字');

    const c=deck.cards[idx];
    const ev=evaluate(transcript,c);
    if(transcript){
      showHeard('我听到：'+transcript,'speech');
    }else{
      showHeard('本地识别没有得到清楚的英文文字。','processing');
    }
    record(c,ev);
    $('#feedback').className=`feedback ${ev.level==='correct'?'good':ev.level==='close'?'close':'wrong'}`;
    $('#feedback').innerHTML=`<strong>${ev.title}</strong>${ev.msg}`;
    $('#feedback').classList.remove('hidden');
    if(ev.level==='correct')speak('Great job!',.92);
  }catch(e){
    setSpeechDiag('识别失败','bad');
    setEventDiag(e?.message||String(e));
    $('#feedback').className='feedback wrong';
    $('#feedback').innerHTML=`<strong>这次没有识别成功</strong>${e?.message||'请重新回答一次。'}`;
    $('#feedback').classList.remove('hidden');
  }finally{
    whisperRecording=false;
    $('#voiceBtn').disabled=false;
    $('#voiceBtn').textContent='🎤 再回答一次';
    $('#voiceBtn').classList.remove('good');
    try{whisperStream?.getTracks?.().forEach(t=>t.stop())}catch(e){}
    whisperStream=null;
  }
}

function stopWhisperRecording(){
  if(!whisperRecording || !whisperRecorder)return;
  $('#voiceBtn').disabled=true;
  $('#voiceBtn').textContent='⏳ 正在处理…';
  setEventDiag('正在结束录音');
  try{
    whisperRecorder.stop();
  }catch(e){
    whisperRecording=false;
    $('#voiceBtn').disabled=false;
    $('#voiceBtn').textContent='🎤 再回答一次';
  }
}

async function whisperToggle(){
  if(whisperRecording){
    stopWhisperRecording();
  }else{
    await beginWhisperRecording();
  }
}

$('#startBtn').onclick=()=>{idx=0;render(true)};
$('#questionAudioBtn').onclick=()=>playQuestion(deck.cards[idx]);
$('#answerAudioBtn').onclick=()=>playAnswer(deck.cards[idx]);
$('#voiceBtn').onclick=whisperToggle;
$('#hintBtn').onclick=showHint;
$('#answerBtn').onclick=showAnswer;
$('#prevBtn').onclick=()=>{if(idx>0){idx--;render(false)}};
$('#nextBtn').onclick=()=>{if(idx<deck.cards.length-1){idx++;render(true)}else parent()};
$('#parentBtn').onclick=parent;$('#homeBtn').onclick=()=>{initHome();view('home')};

$('#voiceSelect').onchange=e=>{
  selectedVoiceName=e.target.value;
  localStorage.setItem('xj_voice_name',selectedVoiceName);
  updateVoiceStatus();
  speak('What do you have?',.9);
};
$('#previewVoiceBtn').onclick=()=>speak('Good evening, Xiao Jiang. What do you have?',.9);
$('#resetVoiceBtn').onclick=()=>{
  selectedVoiceName='';
  localStorage.removeItem('xj_voice_name');
  loadVoices();
  speak('Hello, Xiao Jiang.',.9);
};

$('#copyBtn').onclick=async()=>{const t=makeSummary();try{await navigator.clipboard.writeText(t);alert('课后总结已复制，回到 ChatGPT 粘贴即可。')}catch(e){prompt('请复制下面内容',t)}};
$('#clearResultsBtn').onclick=()=>{if(confirm('只清空当前这组题的训练记录吗？')){deck.cards.forEach(c=>delete results[resultKey(c)]);saveResults();parent()}};
$('#importBtn').onclick=()=>{try{let o=JSON.parse($('#importBox').value.trim());if(!validateDeck(o))o=convertOld(o);if(!validateDeck(o))throw new Error('format');deck=o;localStorage.setItem('xj_v2_deck',JSON.stringify(deck));idx=0;initHome();$('#importStatus').textContent=`已导入：${deck.title}（${deck.cards.length}题）。返回首页即可开始。`;$('#importStatus').classList.remove('hidden')}catch(e){$('#importStatus').textContent='导入失败。请确认粘贴的是完整的 Pad 巩固题 JSON。';$('#importStatus').classList.remove('hidden')}};
$('#restoreBtn').onclick=()=>{deck=DEFAULT_DECK;localStorage.removeItem('xj_v2_deck');initHome();$('#importStatus').textContent='已恢复示例题库。';$('#importStatus').classList.remove('hidden')};

window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('#installBtn').classList.remove('hidden')});
$('#installBtn').onclick=async()=>{if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('#installBtn').classList.add('hidden')}};

if('speechSynthesis' in window){
  loadVoices();
  if(window.speechSynthesis.onvoiceschanged!==undefined){
    window.speechSynthesis.onvoiceschanged=loadVoices;
  }
}
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('service-worker.js?v=23'));
initHome();
