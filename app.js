const DEFAULT_DECK = {"version": 2, "id": "sample-2026-12-03", "title": "今晚巩固｜I like / I have / I want", "description": "8道语音题卡。先自己回答，卡住再点提示。", "skills": ["I like...", "I have...", "I want..."], "cards": [{"id": "q1", "title": "喜欢小猫", "scene": "🐱", "sceneText": "你很喜欢小猫。", "question": "What do you like?", "answer": "I like cats.", "accepted": ["I like cats."], "hints": ["I like ...", "I like c..."], "focus": "like"}, {"id": "q2", "title": "我有一本书", "scene": "📘", "sceneText": "这本书已经是你的。", "question": "What do you have?", "answer": "I have a book.", "accepted": ["I have a book."], "hints": ["I have ...", "I have a ..."], "focus": "have"}, {"id": "q3", "title": "想要一个球", "scene": "⚽", "sceneText": "商店里的球你还没有，你很想要。", "question": "What do you want?", "answer": "I want a ball.", "accepted": ["I want a ball."], "hints": ["I want ...", "I want a ..."], "focus": "want"}, {"id": "q4", "title": "我有一个苹果", "scene": "🍎", "sceneText": "苹果已经在你手里。", "question": "What do you have?", "answer": "I have an apple.", "accepted": ["I have an apple."], "hints": ["I have ...", "I have an ..."], "focus": "have"}, {"id": "q5", "title": "喜欢小狗", "scene": "🐶", "sceneText": "你很喜欢小狗。", "question": "What do you like?", "answer": "I like dogs.", "accepted": ["I like dogs."], "hints": ["I like ...", "I like d..."], "focus": "like"}, {"id": "q6", "title": "想要小熊", "scene": "🧸", "sceneText": "玩具店里有一只小熊，你很想要。", "question": "What do you want?", "answer": "I want a teddy bear.", "accepted": ["I want a teddy bear."], "hints": ["I want ...", "I want a ..."], "focus": "want"}, {"id": "q7", "title": "礼貌回应", "scene": "🎁", "sceneText": "老师把东西递给你。", "question": "Here you are.", "answer": "Thank you.", "accepted": ["Thank you.", "Thanks."], "hints": ["Thank ...", "Thank y..."], "focus": "polite"}, {"id": "q8", "title": "最后挑战", "scene": "📖", "sceneText": "不看中文提示，听问题直接回答。", "question": "What do you have?", "answer": "I have a book.", "accepted": ["I have a book."], "hints": ["I have ...", "I have a ..."], "focus": "have"}]};

const $ = s => document.querySelector(s);
let deck = JSON.parse(localStorage.getItem("xj_v2_deck") || "null") || DEFAULT_DECK;
let idx = 0;
let hintCount = 0;
let revealed = false;
let results = JSON.parse(localStorage.getItem("xj_v24_results") || "{}");
let deferredInstall = null;

let recorder = null;
let recordStream = null;
let recordChunks = [];
let recordUrl = null;
let isRecording = false;
let recordings = new Map();
let activeAudio = null;

function view(id){
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  $("#" + id).classList.add("active");
  window.scrollTo(0,0);
}

function resultKey(card){
  return `${deck.id || "deck"}:${card.id}`;
}

function saveResults(){
  localStorage.setItem("xj_v24_results", JSON.stringify(results));
}

function initHome(){
  $("#deckTitle").textContent = deck.title || "今晚巩固";
  $("#deckDesc").textContent = deck.description || `${deck.cards?.length || 0} 道口语训练题`;
  $("#skillChips").innerHTML = (deck.skills || []).map(s => `<span>${s}</span>`).join("");
}

function steps(){
  $("#steps").innerHTML = deck.cards.map((c,i) => {
    const r = results[resultKey(c)];
    return `<div class="step ${i===idx ? "active" : ""} ${r?.status ? "done" : ""}">${r?.status ? "✓" : "○"} ${c.title}</div>`;
  }).join("");
}

function stopSpeech(){
  try{ speechSynthesis.cancel(); }catch(e){}
  try{
    if(activeAudio){
      activeAudio.pause();
      activeAudio.currentTime = 0;
    }
  }catch(e){}
  activeAudio = null;
}

function speak(text, rate=.9, audioUrl=""){
  stopSpeech();
  if(audioUrl){
    activeAudio = new Audio(audioUrl);
    activeAudio.play().catch(() => speak(text, rate, ""));
    return;
  }
  if(!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = rate;
  u.pitch = 1;
  u.volume = 1;
  speechSynthesis.speak(u);
}

function playQuestion(c){ speak(c.question, .92, c.questionAudio || ""); }
function playAnswer(c){ speak(c.answer, .84, c.answerAudio || ""); }

function cleanupCurrentRecording(){
  if(isRecording) stopRecording(false);
  if(recordStream){
    try{ recordStream.getTracks().forEach(t => t.stop()); }catch(e){}
  }
  recordStream = null;
  recorder = null;
  recordChunks = [];
  isRecording = false;
}

function currentRecordingUrl(){
  return recordings.get(resultKey(deck.cards[idx])) || null;
}

function setRecordingUI(){
  const url = currentRecordingUrl();
  $("#playMineBtn").disabled = !url;
  $("#redoMineBtn").classList.toggle("hidden", !url);
  $("#mineAudio").classList.add("hidden");
  $("#mineAudio").removeAttribute("src");
  $("#recordBtn").textContent = "🎤 录下我的回答";
  $("#recordBtn").classList.remove("recording");
  $("#recordStatus").className = "record-status";
  $("#recordStatus").textContent = url
    ? "已经录好一遍。可以先回听，再决定要不要重录。"
    : "先自己说。想听听自己说得怎么样，可以点“录下我的回答”。";
}

function render(){
  cleanupCurrentRecording();
  hintCount = 0;
  revealed = false;
  const c = deck.cards[idx];

  $("#counter").textContent = `第 ${idx+1} / ${deck.cards.length} 题`;
  $("#cardTitle").textContent = c.title;
  $("#bar").style.width = `${((idx+1)/deck.cards.length)*100}%`;
  $("#scene").textContent = c.scene || "💬";
  $("#sceneText").textContent = c.sceneText || "";
  $("#question").textContent = c.question;
  $("#answerText").textContent = c.answer;
  $("#prevBtn").disabled = idx === 0;
  $("#nextBtn").textContent = idx === deck.cards.length - 1 ? "完成训练" : "下一题";

  $("#hint").classList.add("hidden");
  $("#answerBox").classList.add("hidden");
  $("#scoreStatus").textContent = "完成这一题后，点一下最符合实际的结果。";
  document.querySelectorAll(".score").forEach(b => b.classList.remove("selected"));

  const old = results[resultKey(c)];
  if(old?.status){
    const btn = document.querySelector(`.score[data-score="${old.status}"]`);
    if(btn) btn.classList.add("selected");
    $("#scoreStatus").textContent = `已记录：${statusText(old.status)}`;
  }

  setRecordingUI();
  steps();
  view("lesson");
}

async function startRecording(){
  if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){
    $("#recordStatus").className = "record-status";
    $("#recordStatus").textContent = "当前浏览器不能使用网页录音。可以直接口头回答，不影响做题和记录。";
    return;
  }

  try{
    recordStream = await navigator.mediaDevices.getUserMedia({audio:true});
    const mimeCandidates = ["audio/webm;codecs=opus","audio/webm","audio/mp4"];
    let mime = "";
    for(const m of mimeCandidates){
      if(MediaRecorder.isTypeSupported?.(m)){ mime = m; break; }
    }

    recorder = mime ? new MediaRecorder(recordStream, {mimeType:mime}) : new MediaRecorder(recordStream);
    recordChunks = [];

    recorder.ondataavailable = e => {
      if(e.data && e.data.size > 0) recordChunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(recordChunks, {type: recorder.mimeType || "audio/webm"});
      const key = resultKey(deck.cards[idx]);
      const oldUrl = recordings.get(key);
      if(oldUrl) URL.revokeObjectURL(oldUrl);
      recordUrl = URL.createObjectURL(blob);
      recordings.set(key, recordUrl);

      try{ recordStream.getTracks().forEach(t => t.stop()); }catch(e){}
      recordStream = null;
      isRecording = false;

      $("#recordBtn").textContent = "🎤 录下我的回答";
      $("#recordBtn").classList.remove("recording");
      $("#playMineBtn").disabled = false;
      $("#redoMineBtn").classList.remove("hidden");
      $("#recordStatus").className = "record-status ready";
      $("#recordStatus").textContent = "录好了。现在可以回放听一遍。";
    };

    recorder.start();
    isRecording = true;
    $("#recordBtn").textContent = "■ 结束录音";
    $("#recordBtn").classList.add("recording");
    $("#recordStatus").className = "record-status live";
    $("#recordStatus").textContent = "正在录音……小酱说完以后再点一次。";
  }catch(e){
    $("#recordStatus").className = "record-status";
    $("#recordStatus").textContent = "没有成功打开麦克风。可以直接口头回答，这一题仍然可以正常完成。";
  }
}

function stopRecording(save=true){
  if(!isRecording || !recorder) return;
  try{
    if(save){
      recorder.stop();
    }else{
      recorder.onstop = null;
      recorder.stop();
      try{ recordStream?.getTracks().forEach(t => t.stop()); }catch(e){}
      isRecording = false;
    }
  }catch(e){}
}

async function toggleRecording(){
  if(isRecording) stopRecording(true);
  else await startRecording();
}

function playMine(){
  const url = currentRecordingUrl();
  if(!url) return;
  stopSpeech();
  const a = $("#mineAudio");
  a.src = url;
  a.classList.remove("hidden");
  a.currentTime = 0;
  a.play().catch(()=>{});
}

function redoMine(){
  const key = resultKey(deck.cards[idx]);
  const oldUrl = recordings.get(key);
  if(oldUrl) URL.revokeObjectURL(oldUrl);
  recordings.delete(key);
  setRecordingUI();
  startRecording();
}

function showHint(){
  const c = deck.cards[idx];
  const hs = c.hints || [];
  hintCount = Math.min(hs.length, hintCount + 1);
  const text = hs[Math.max(0, hintCount - 1)] || "先听一遍问题，再想一想。";
  $("#hintLabel").textContent = `提示 ${Math.max(1,hintCount)} / ${Math.max(1,hs.length)}`;
  $("#hintText").textContent = text;
  $("#hint").classList.remove("hidden");
  if(/[A-Za-z]/.test(text)) speak(text, .84);
}

function showAnswer(){
  const c = deck.cards[idx];
  revealed = true;
  $("#answerBox").classList.remove("hidden");
  playAnswer(c);
}

function statusText(status){
  const map = {
    independent:"独立答对",
    prompted:"提示后答对",
    revealed:"看答案后会说",
    missed:"还不会"
  };
  return map[status] || "未记录";
}

function markScore(status){
  const c = deck.cards[idx];
  results[resultKey(c)] = {
    title:c.title,
    question:c.question,
    answer:c.answer,
    status,
    hints:hintCount,
    revealed,
    recorded:!!currentRecordingUrl(),
    updated:new Date().toISOString()
  };
  saveResults();

  document.querySelectorAll(".score").forEach(b => b.classList.toggle("selected", b.dataset.score === status));
  $("#scoreStatus").textContent = `已记录：${statusText(status)}`;
  steps();
}

function parent(){
  cleanupCurrentRecording();
  view("parent");
  const rows = deck.cards.map(c => {
    const r = results[resultKey(c)];
    const process = !r
      ? "—"
      : [
          r.hints ? `提示 ${r.hints} 次` : "",
          r.revealed ? "看过答案" : "",
          r.recorded ? "录过回答" : ""
        ].filter(Boolean).join("，") || "无提示";
    return `<tr>
      <td><b>${c.title}</b><div class="muted">${c.answer}</div></td>
      <td>${r?.status ? statusText(r.status) : "未记录"}</td>
      <td>${process}</td>
    </tr>`;
  }).join("");
  $("#rows").innerHTML = rows || '<tr><td colspan="3">还没有训练记录。</td></tr>';
}

function makeSummary(){
  const lines = [`小酱晚课巩固总结｜${deck.title || ""}`];
  deck.cards.forEach(c => {
    const r = results[resultKey(c)];
    if(!r){
      lines.push(`${c.title}：未练习`);
      return;
    }
    const extras = [];
    if(r.hints) extras.push(`提示 ${r.hints} 次`);
    if(r.revealed) extras.push("看过答案");
    if(r.recorded) extras.push("录音回听");
    lines.push(`${c.title}：${statusText(r.status)}${extras.length ? "｜" + extras.join("｜") : ""}`);
  });
  return lines.join("\n");
}

function validateDeck(o){
  return o && Array.isArray(o.cards) && o.cards.length > 0 &&
    o.cards.every(c => c.id && c.title && c.question && c.answer);
}

function convertOld(o){
  if(!o?.evening?.tasks) return null;
  return {
    version:2,
    id:"import-" + Date.now(),
    title:o.evening.title || "今晚巩固",
    description:"从旧课程格式自动转换",
    skills:[],
    cards:o.evening.tasks.map((t,i) => ({
      id:t.id || "q" + (i+1),
      title:t.title || `第${i+1}题`,
      scene:t.scene || (t.items?.[0]?.e) || "💬",
      sceneText:/[一-龥]/.test(t.prompt || "") ? t.prompt : "",
      question:/[一-龥]/.test(t.prompt || "") ? (t.question || "Please answer in English.") : (t.prompt || "Please answer."),
      answer:t.target || (t.frame ? `${t.frame} ${t.items?.[0]?.a || ""} ${t.items?.[0]?.w || ""}`.replace(/\s+/g," ").trim() + "." : ""),
      accepted:t.target ? [t.target] : [],
      hints:t.hints || [],
      focus:t.skill || ""
    })).filter(c => c.answer)
  };
}

$("#startBtn").onclick = () => { idx = 0; render(); };
$("#questionAudioBtn").onclick = () => playQuestion(deck.cards[idx]);
$("#answerAudioBtn").onclick = () => playAnswer(deck.cards[idx]);
$("#recordBtn").onclick = toggleRecording;
$("#playMineBtn").onclick = playMine;
$("#redoMineBtn").onclick = redoMine;
$("#hintBtn").onclick = showHint;
$("#answerBtn").onclick = showAnswer;
document.querySelectorAll(".score").forEach(btn => btn.onclick = () => markScore(btn.dataset.score));

$("#prevBtn").onclick = () => {
  if(idx > 0){ idx--; render(); }
};
$("#nextBtn").onclick = () => {
  if(idx < deck.cards.length - 1){ idx++; render(); }
  else parent();
};

$("#parentBtn").onclick = parent;
$("#homeBtn").onclick = () => { initHome(); view("home"); };

$("#copyBtn").onclick = async () => {
  const t = makeSummary();
  try{
    await navigator.clipboard.writeText(t);
    alert("课后总结已复制，回到 ChatGPT 粘贴即可。");
  }catch(e){
    prompt("请复制下面内容", t);
  }
};

$("#clearResultsBtn").onclick = () => {
  if(confirm("只清空当前这组题的训练记录吗？")){
    deck.cards.forEach(c => delete results[resultKey(c)]);
    saveResults();
    parent();
  }
};

$("#importBtn").onclick = () => {
  try{
    let o = JSON.parse($("#importBox").value.trim());
    if(!validateDeck(o)) o = convertOld(o);
    if(!validateDeck(o)) throw new Error("format");
    deck = o;
    localStorage.setItem("xj_v2_deck", JSON.stringify(deck));
    idx = 0;
    initHome();
    $("#importStatus").textContent = `已导入：${deck.title}（${deck.cards.length}题）。返回首页即可开始。`;
    $("#importStatus").classList.remove("hidden");
  }catch(e){
    $("#importStatus").textContent = "导入失败。请确认粘贴的是完整的 Pad 巩固题 JSON。";
    $("#importStatus").classList.remove("hidden");
  }
};

$("#restoreBtn").onclick = () => {
  deck = DEFAULT_DECK;
  localStorage.removeItem("xj_v2_deck");
  initHome();
  $("#importStatus").textContent = "已恢复示例题库。";
  $("#importStatus").classList.remove("hidden");
};

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstall = e;
  $("#installBtn").classList.remove("hidden");
});

$("#installBtn").onclick = async () => {
  if(deferredInstall){
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    $("#installBtn").classList.add("hidden");
  }
};

window.addEventListener("beforeunload", () => {
  recordings.forEach(url => {
    try{ URL.revokeObjectURL(url); }catch(e){}
  });
});

if("serviceWorker" in navigator){
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js?v=24"));
}

initHome();
