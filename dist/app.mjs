import { morseWave } from './audio.mjs';
const defaultMethod = (window.AudioContext || window.webkitAudioContext) ? 'web' : 'media';
import { groups, meanings, newWords, restoreWords, distribution, pick, record, pulses } from './words.mjs';
let wordMode = false;
let decoding = false;
let offset = 0;
let sent = [];

function letterState() {
  return decoding ? s.received : s;
}
function wordState() {
  return decoding ? s.words : s.sent;
}
let target;
let listens = 0;
const review = document.getElementById('review');
const limit = () => s.settings.listenLimit || 0;
const exhausted = () => limit() > 0 && listens >= limit();
let playback = 0;
import {letters,codes,fresh,draw,probabilities,answer,restore} from './core.mjs';
const $=id=>document.getElementById(id),key='morse-adaptive-v1',fmt=n=>n==null?'—':Math.round(n*100)+'%',ratio=a=>a.length?a.filter(e=>e.correct).length/a.length:null;
let s=fresh(),page='practice',current,entered,ctx,tone,blocked=false;
function notice(msg){$('status').textContent=msg}
try{const raw=localStorage.getItem(key);if(raw)s=loadState(raw)}catch{blocked=true;notice('保存データを読み込めません。設定から復元または初期化してください。')}
s.words ??= newWords();
s.received ??= fresh();
s.sent ??= newWords();
wordMode = s.wordMode === true;
decoding = s.decoding ?? wordMode;
function loadState(raw) {
  const data = JSON.parse(raw);
  const state = restore(raw);
  for (const id of ['showLetter','autoAdvance']) {
    if (typeof data.settings[id] === 'boolean') state.settings[id] = data.settings[id];
  }
  const cap = data.settings.listenLimit;
  if (Number.isInteger(cap) && cap >= 0 && cap <= 10) state.settings.listenLimit = cap;
  state.settings.reviewWords = data.settings.reviewWords !== false;
  const speed = data.settings.decodeSpeed;
  if (Number.isInteger(speed) && speed >= 5 && speed <= 40) state.settings.decodeSpeed = speed;
  state.words = restoreWords(data.words);
  if (['media','web'].includes(data.settings.method)) state.settings.method = data.settings.method;
  state.wordMode = data.wordMode === true;
  state.decoding = data.decoding ?? state.wordMode;
  if (typeof state.decoding !== 'boolean') throw Error();
  state.received = data.received ? restore(JSON.stringify(data.received)) : fresh();
  state.sent = restoreWords(data.sent);
  return state;
}
function save(){try{if(blocked)throw Error();localStorage.setItem(key,JSON.stringify(s));notice('')}catch{notice('この端末に保存できません。設定からJSONをエクスポートしてください。')}}
let pendingQuestion = false;
function finishPlayback(player) {
  if (tone !== player) return;
  const advance = pendingQuestion;
  silence();
  if (advance) void play(target, true, true);
}
function silence() {
  pendingQuestion = false;
  playback++;
  if (keyer) {
    keyer.osc.stop();
    keyer.osc.disconnect();
    keyer.gain.disconnect();
    keyer = null;
  }
  const active = tone;
  tone = null;
  setPlaying(false);
  active?.stop();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    silence();
    const previous = ctx;
    ctx = null;
    previous?.close().catch(() => {});
  }
});
function playMedia(text, request, receiving) {
  const audio = new Audio();
  const url = URL.createObjectURL(morseWave(text, playbackSettings(receiving)));
  const player = {
    stop() {
      audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    }
  };
  tone = player;
  audio.onended = () => finishPlayback(player);
  audio.onerror = () => failAudio(request);
  audio.src = url;
  return audio.play().then(() => {
    if (tone === player) setPlaying(receiving);
  });
}
function failAudio(request) {
  if (request !== playback) return;
  silence();
  notice('再生できませんでした。設定で再生方式を切り替えてください。');
}
const marks = str => [...str].map(c => c === '.' ? '•' : '━').join(' ');

function next() {
  const state = letterState();
  current = wordMode ? pick(wordState()) : draw(state, state.history.at(-1)?.letter);
  entered = '';
  offset = 0;
  sent = [];
  render();
}

function render() {
  const state = wordMode ? wordState() : letterState();
  const count = state.history.length;
  const showLetter = s.settings.showLetter !== false;
  const manual = s.settings.autoAdvance === false;
  $('manualKeys').hidden = !manual;
  $('commitMark').disabled = !entered;
  $('undoMark').disabled = !entered && !sent.length;
  $('symbol').textContent = showLetter || (!wordMode && !entered) ? current[offset] : '';
  $('card').classList.toggle('unguided', !showLetter && wordMode);
  if (!$('feedback').dataset.result) {
    $('feedback').textContent = manual ? '1文字ごとに確定' : wordMode ? '左から順番に入力' : '文字を見て、符号を入力';
  }
  $('promptWord').hidden = !wordMode;
  if (wordMode && !showLetter) {
    $('promptWord').textContent = current;
  } else if (wordMode) {
    const active = document.createElement('b');
    active.textContent = current[offset];
    $('promptWord').replaceChildren(current.slice(0, offset), active, current.slice(offset + 1));
  }
  $('code').textContent = marks(entered);
  $('seq').textContent = '#' + String(count + 1).padStart(4, '0');
  $('total').textContent = count.toLocaleString();
  $('accuracy').textContent = fmt(count ? (wordMode ? state.correct / count : state.accuracy) : null);
  $('recent').textContent = fmt(ratio(state.history.slice(-20)));
}

// Schedule the envelope on the audio clock, including across automatic grading.
let keyer;
function keyTone(mark, first) {
  if (tone) silence();
  try {
    if (!keyer) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
      if (ctx?.state === 'closed') ctx = null;
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = s.settings.freq;
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      keyer = {osc, gain, end: -Infinity};
    }
    const active = keyer;
    if (ctx.state !== 'running') ctx.resume().catch(() => {
      if (keyer === active) failAudio(playback);
    });
    const unit = 1.2 / s.settings.speed;
    const start = Math.max(ctx.currentTime + .008, active.end + (first ? 3 : 1) * unit);
    const end = start + (mark === '.' ? 1 : 3) * unit;
    const volume = active.gain.gain;
    volume.setValueAtTime(0, start);
    volume.linearRampToValueAtTime(.25, start + .004);
    volume.setValueAtTime(.25, end - .004);
    volume.linearRampToValueAtTime(0, end);
    active.end = end;
  } catch {
    void play(mark === '.' ? 'E' : 'T');
  }
}

function input(c) {
  if (s.settings.autoAdvance === false && entered.length >= 4) return;
  keyTone(c, entered.length === 0);
  gradeInput(c);
}

function gradeInput(c) {
  entered += c;
  if (s.settings.autoAdvance === false || entered.length < codes[current[offset]].length) return render();
  commitLetter();
}

function undoMark() {
  if (entered) entered = entered.slice(0, -1);
  else if (sent.length) {
    entered = sent.pop();
    offset--;
  }
  render();
}

function commitLetter() {
  if (!entered) return;
  sent.push(entered);
  entered = '';
  offset++;
  if (offset < current.length) return render();
  const wrong = sent.findIndex((code, index) => code !== codes[current[index]]);
  const ok = wrong === -1;
  if (wordMode) {
    record(wordState(), current, ok ? current : '', undefined, sent.join(' '));
  } else {
    answer(letterState(), current, ok);
  }
  const result = $('feedback');
  result.textContent = ok ? '✓ 正解　' + current + '　' + (wordMode ? meanings.get(current) : marks(sent[0]))
    : '× ' + current + '　' + current[wrong] + ' の正解 ' + marks(codes[current[wrong]]) + '　入力 ' + marks(sent[wrong]);
  result.dataset.result = ok ? 'correct' : 'incorrect';
  save();
  if (wordMode && s.settings.reviewWords !== false) return showReview(current, sent, ok);
  next();
}
$('commitMark').onclick = commitLetter;
$('undoMark').onclick = undoMark;
for (const id of ['showLetter','autoAdvance']) {
  $(id).onchange = () => {
    s.settings[id] = $(id).checked;
    if (id === 'autoAdvance' && $(id).checked && current && entered.length >= codes[current[offset]].length) {
      entered = '';
    }
    save();
  };
}
$('dot').onclick=()=>input('.');$('dash').onclick=()=>input('-');
function showReview(word, input, ok) {
  $('guess').blur();
  $('reviewHeading').textContent = (ok ? '✓ 正解' : input.length ? '× 不正解' : '答え') +
    (decoding ? '　再生 ' + listens + '回' : '');
  $('solution').textContent = word;
  $('meaning').textContent = meanings.get(word);
  $('response').textContent = decoding ? 'あなたの回答　' + (input || '未回答') : '上段は正解、下段は入力した符号';
  const tiles = Array.from({length:Math.max(word.length, input.length)}, (_, i) => {
    const tile = document.createElement('div');
    const letter = word[i];
    const expected = codes[letter];
    const actual = input[i];
    const match = (decoding ? letter : expected) === actual;
    tile.classList.toggle('miss', !match);
    const title = document.createElement('b');
    title.textContent = letter || '—';
    const code = document.createElement('span');
    code.textContent = expected ? marks(expected) : '—';
    const answer = document.createElement('span');
    answer.textContent = match && decoding ? '✓' : (match ? '' : '× ') +
      (actual ? decoding ? actual : marks(actual) : '—');
    tile.append(title, code, answer);
    return tile;
  });
  $('breakdown').replaceChildren(...tiles);
  $('replayWord').textContent = '▶ 聞き直す';
  review.showModal();
  review.scrollTop = 0;
}
$('replayWord').onclick = () => {
  if (tone) silence();
  else void play(decoding ? target : current, decoding);
};
function continueWord() {
  if (!review.open) return;
  silence();
  review.close();
  if (decoding) {
    $('wordFeedback').textContent = '';
    newQuestion();
    $('guess').focus({preventScroll:true});
    void play(target, true, true);
  } else {
    $('feedback').textContent = '左から順番に入力';
    delete $('feedback').dataset.result;
    next();
  }
}
$('continueWord').onclick = continueWord;
review.oncancel = e => { e.preventDefault(); continueWord(); };

function refreshListen(active) {
  const locked = !active && exhausted();
  $('listen').disabled = locked;
  const remaining = limit() ? ' · 残り' + Math.max(0, limit() - listens) + '回' : '';
  $('listenLabel').textContent = locked ? '再生上限に到達' :
    (active ? '再生中 · 停止' : 'タップして再生') + remaining;
}
function setPlaying(active) {
  if (active && !review.open) listens++;
  if (review.open) $('replayWord').textContent = tone ? '■ 停止' : '▶ 聞き直す';
  $('sample').textContent = tone && page === 'settings' ? '再生中 · 停止' : '音を試す（SOS）';
  $('listen').dataset.playing = String(active);
  refreshListen(active && !review.open);
}
async function play(text = current, receiving = false, afterAnswer = false) {
  if (receiving && !review.open && exhausted()) return;
  silence();
  const request = playback;
  try {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch { /* Some embedded browsers expose a read-only session. */ }
    if ((s.settings.method ?? defaultMethod) === 'media') {
      await playMedia(text, request, receiving);
      return;
    }
    if (ctx?.state === 'closed') ctx = null;
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    const cold = ctx.state !== 'running' || ctx.currentTime < .1;
    let timeout;
    try {
      await Promise.race([ctx.resume(), new Promise((_, reject) => {
        timeout = setTimeout(() => reject(Error('Audio suspended')), 1800);
      })]);
    } finally {
      clearTimeout(timeout);
    }
    if (request !== playback) return;
    if (ctx.state !== 'running') throw Error('Audio interrupted');
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const unit = 1.2 / playbackSettings(receiving).speed;
    const player = {
      stop() {
        if (!osc.onended) return;
        const now = ctx.currentTime;
        if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
        else {
          const level = gain.gain.value;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(level, now);
        }
        gain.gain.linearRampToValueAtTime(0, now + .006);
        osc.stop(now + .01);
      }
    };
    tone = player;
    osc.frequency.value = s.settings.freq;
    osc.connect(gain);
    gain.connect(ctx.destination);
    // Prime the output before short marks and separate consecutive questions.
    const lead = afterAnswer ? Math.max(.18, 3 * unit) : cold ? .16 : .06;
    const base = ctx.currentTime + lead;
    gain.gain.value = 0;
    let end = base;
    for (const pulse of pulses(text)) {
      const start = base + pulse.start * unit;
      end = start + pulse.length * unit;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.25, start + .004);
      gain.gain.setValueAtTime(.25, end - .004);
      gain.gain.linearRampToValueAtTime(0, end);
    }
    osc.onended = () => {
      gain.disconnect();
      osc.disconnect();
      osc.onended = null;
      finishPlayback(player);
    };
    osc.start();
    osc.stop(end + .035);
    setPlaying(receiving);
  } catch {
    if (request !== playback) return;
    if ((s.settings.method ?? defaultMethod) === 'web') {
      silence();
      const retry = playback;
      try { await playMedia(text, retry, receiving); return; }
      catch { failAudio(retry); return; }
    }
    failAudio(request);
  }
}
$('play').onclick=()=>play();$('sample').onclick = () => tone ? silence() : play('SOS');
$('method').onchange = () => {
  silence();
  s.settings.method = $('method').value;
  save();
};
document.onkeydown = e => {
  if (review.open || page !== 'practice' || decoding || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'SELECT') return;
  if (e.key === '.' || e.key === '1') input('.');
  else if (e.key === '-' || e.key === '2') input('-');
  else if (e.key.toLowerCase() === 'p') play();
  else if (s.settings.autoAdvance === false && ['Enter','Backspace'].includes(e.key)) {
    if (e.key === 'Enter' && e.target.tagName === 'BUTTON' && !e.target.closest('#practice')) return;
    e.preventDefault();
    if (e.key === 'Enter') commitLetter();
    else undoMark();
  }
};
function graph(id, values, color) {
  const box = $(id);
  const count = values.length;
  if (!count) {
    box.textContent = '回答するとグラフが表示されます。';
    return;
  }
  const x = index => count === 1 ? 275 : 5 + 540 * index / (count - 1);
  const y = value => 94 - value * 86;
  const points = values.map((value, index) => `${x(index)},${y(value)}`).join(' ');
  const ticks = count === 1 ? [0] : [0, count - 1];
  if (count >= 5) ticks.splice(1, 0, Math.floor((count - 1) / 2));
  const labels = ticks.map(index =>
    `<span style="left:${x(index) / 550 * 100}%">${(index + 1).toLocaleString('ja-JP')}</span>`
  ).join('');
  box.innerHTML = `
    <strong>${fmt(values.at(-1))}</strong>
    <svg viewBox="0 0 550 100" preserveAspectRatio="none" role="img" aria-label="試行回数に対する割合の推移、全${count}回">
      <path d="M0 8H550 M0 51H550 M0 94H550" stroke="var(--edge)" fill="none"/>
      <polyline fill="none" vector-effect="non-scaling-stroke" stroke="${color}" stroke-width="2.5" points="${points}"/>
      <circle cx="${x(count - 1)}" cy="${y(values.at(-1))}" r="3" fill="${color}"/>
    </svg>
    <div class="attempts">${labels}</div><div class="axis-title">試行回数（回）</div>`;
}

function plotProgress(history, size, accuracyId, retentionId) {
  const streaks = new Map();
  let mastered = 0;
  let rolling = 0;
  const accuracy = [];
  const retention = [];
  history.forEach(({word, letter, correct}, index) => {
    const item = word ?? letter;
    const before = streaks.get(item) || 0;
    const after = correct ? before + 1 : 0;
    streaks.set(item, after);
    mastered += Number(after >= 3) - Number(before >= 3);
    rolling += Number(correct) - Number(history[index - 20]?.correct || false);
    accuracy.push(rolling / Math.min(index + 1, 20));
    retention.push(mastered / size);
  });
  graph(accuracyId, accuracy, 'var(--mint)');
  graph(retentionId, retention, 'var(--amber)');
}

function stats(){const s=letterState();const h=s.history,p=probabilities(s,h.at(-1)?.letter);$('summary').innerHTML=[['累積回答',s.total],['累積正答率',fmt(h.length?s.accuracy:null)],['直近20問',fmt(ratio(h.slice(-20)))],['直近100問',fmt(ratio(h.slice(-100)))]].map(([k,v])=>'<div><label>'+k+'</label><strong>'+v+'</strong></div>').join('');
  plotProgress(h, letters.length, 'chart', 'retention');
  const ranked=letters.filter(l=>s.letters[l].incorrect).sort((a,b)=>{const x=s.letters[a],y=s.letters[b];return x.correct/(x.correct+x.incorrect)-y.correct/(y.correct+y.incorrect)||y.incorrect-x.incorrect});$('rank').textContent=ranked.slice(0,5).map((l,i)=>{const a=s.letters[l];return (i+1)+'. '+l+'（正答率 '+fmt(a.correct/(a.correct+a.incorrect))+'）'}).join('　')||'不正解の記録はまだありません。';$('rows').innerHTML=letters.map((l,i)=>{const a=s.letters[l],n=a.correct+a.incorrect;return '<tr><td><b>'+l+'</b></td><td>'+(100*p[i]).toFixed(2)+'%<br><i style="width:'+Math.round(95*p[i]/Math.max(...p))+'%"></i></td><td>'+fmt(n?a.correct/n:null)+'</td><td>'+n+'</td><td>'+a.streak+'</td></tr>'}).join('')}
$('listenLimit').onchange = () => {
  s.settings.listenLimit = Number($('listenLimit').value);
  refreshListen(false);
  save();
};
$('reviewWords').onchange = () => { s.settings.reviewWords = $('reviewWords').checked; save(); };
function prefs(){const c=s.settings;
  $('listenLimit').value = String(limit());
  $('reviewWords').checked = c.reviewWords !== false;
  for (const id of ['showLetter','autoAdvance']) $(id).checked = c[id] !== false;
  $('method').value=c.method ?? defaultMethod;document.documentElement.dataset.theme=c.theme==='auto'?(matchMedia('(prefers-color-scheme:light)').matches?'light':'dark'):c.theme;$('theme').value=c.theme;$('speed').value=c.speed;$('freq').value=c.freq;$('sv').textContent=c.speed+' WPM';$('fv').textContent=c.freq+' Hz'}
for(const id of ['speed','freq','theme'])$(id).oninput=e=>{if(id==='speed')delete s.settings.decodeSpeed;s.settings[id]=id==='theme'?e.target.value:Number(e.target.value);prefs();save()};matchMedia('(prefers-color-scheme:light)').addEventListener('change',prefs);
// On iOS the keyboard can pan the visual viewport without resizing the layout.
const viewport = window.visualViewport;
const receiver = $('words');
let fullHeight = window.innerHeight;
let frameId = 0;

function fitReceiver() {
  const height = viewport?.height ?? window.innerHeight;
  const focused = document.activeElement === $('guess');
  const available = Math.max(fullHeight, window.innerHeight);
  const keyboard = available - height > 90 && (viewport?.scale ?? 1) <= 1.05;
  const compact = !receiver.hidden && focused && keyboard;
  receiver.classList.toggle('typing', compact);
  if (compact) {
    receiver.style.setProperty('--visible-top', (viewport?.offsetTop ?? 0) + 'px');
    receiver.style.setProperty('--visible-height', height + 'px');
    receiver.classList.toggle('short', height < 300);
  } else if (!focused) {
    fullHeight = window.innerHeight;
  }
}

function scheduleFit() {
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(fitReceiver);
}
viewport?.addEventListener('resize', scheduleFit);
viewport?.addEventListener('scroll', scheduleFit);
window.addEventListener('resize', scheduleFit);
window.addEventListener('orientationchange', () => {
  fullHeight = 0;
  scheduleFit();
});
$('guess').addEventListener('focus', scheduleFit);
$('guess').addEventListener('blur', scheduleFit);
$('dismissKeys').onclick = () => $('guess').blur();
for (const id of ['slower', 'faster', 'listen', 'toggleWordHint', 'giveUp', 'submitWord']) {
  $(id).addEventListener('mousedown', event => {
    if (document.activeElement === $('guess')) event.preventDefault();
  });
}

function show(name) {
  page = name;
  silence();
  for (const button of document.querySelectorAll('[data-page]')) {
    const active = button.dataset.page === page;
    $(button.dataset.page).hidden = !active;
    button.setAttribute('aria-current', active ? 'page' : 'false');
  }
  $('direction').hidden = $('modes').hidden = name === 'settings';
  $('practice').hidden = name !== 'practice' || decoding;
  $('words').hidden = name !== 'practice' || !decoding;
  if (receiver.hidden) receiver.classList.remove('typing');
  $('receive').setAttribute('aria-pressed', String(decoding));
  $('send').setAttribute('aria-pressed', String(!decoding));
  $('lettersMode').setAttribute('aria-pressed', String(!wordMode));
  $('wordsMode').setAttribute('aria-pressed', String(wordMode));
  $('letterStats').hidden = wordMode;
  $('wordStats').hidden = !wordMode;
  $('receiveTitle').textContent = wordMode ? '単語受信' : '文字受信';
  $('sendTitle').textContent = wordMode ? '単語送信' : '文字送信';
  $('alphabet').hidden = wordMode;
  $(decoding ? 'receiveTitle' : 'sendTitle').after($('category'));
  $('category').hidden = !wordMode;
  $('category').value = wordState().category;
  $('toggleWordHint').hidden = !decoding;
  $('guess').placeholder = wordMode ? '単語を入力' : '英字1文字で自動採点';
  $('guess').setAttribute('aria-label', $('guess').placeholder);
  if (name === 'stats') wordMode ? wordStats() : stats();
  if (name === 'practice' && decoding) {
    if (!target) newQuestion();
    updateMeters();
  }
  if (name === 'practice' && !decoding) current ? render() : next();
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page));
$('exp').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='morse-adaptive-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
$('imp').onclick=()=>$('file').click();$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const data=loadState(await f.text());if(!confirm('現在の学習データを読み込んだJSONで置き換えますか？'))return;s=data;blocked=false;resetView()}catch{notice('JSONを読み込めません。Morse Adaptiveのエクスポートファイルを選んでください。')}};
$('reset').onclick=()=>{if(confirm('全回答履歴と設定を初期化しますか？ この操作は取り消せません。')){s=fresh();s.words=newWords();s.received=fresh();s.sent=newWords();blocked=false;resetView()}};

function resetView() {
  wordMode = !!s.wordMode;
  decoding = !!s.decoding;
  current = null;
  target = null;
  $('wordFeedback').textContent = '';
  $('feedback').textContent = '文字を見て、符号を入力';
  $('category').value = s.words.category;
  save();
  prefs();
  show(page);
}

function playbackSettings(receiving) {
  const settings = s.settings;
  return receiving ? {...settings, speed: settings.decodeSpeed ?? settings.speed} : settings;
}

function showSpeed() {
  const {speed} = playbackSettings(true);
  $('rate').textContent = speed + ' WPM';
  $('slower').disabled = speed <= 5;
  $('faster').disabled = speed >= 40;
}
for (const [id, delta] of [['slower', -1], ['faster', 1]]) {
  $(id).onclick = () => {
    s.settings.decodeSpeed = Math.min(40, Math.max(5, playbackSettings(true).speed + delta));
    showSpeed();
    save();
    if (tone && !pendingQuestion && !limit()) play(target, true);
  };
}

function updateMeters() {
  const state = wordMode ? wordState() : letterState();
  const history = state.history;
  const correct = wordMode ? state.correct : state.accuracy * history.length;
  $('wordTotal').textContent = history.length.toLocaleString();
  $('wordRate').textContent = fmt(history.length ? correct / history.length : null);
  $('wordRecent').textContent = fmt(ratio(history.slice(-20)));
  showSpeed();
  $('audioInfo').textContent = s.settings.freq + ' Hz';
  $('wordSeq').textContent = '#' + String(history.length + 1).padStart(4, '0');
}

function resetWordHint() {
  $('wordHint').hidden = true;
  $('wordHint').replaceChildren();
  $('toggleWordHint').setAttribute('aria-expanded', 'false');
  $('toggleWordHint').textContent = 'ヒント';
}
$('toggleWordHint').onclick = () => {
  if (!decoding || !target) return;
  if (!$('wordHint').hidden) return resetWordHint();
  const groups = [...target].map(letter => {
    const group = document.createElement('span');
    group.textContent = marks(codes[letter]);
    return group;
  });
  $('wordHint').replaceChildren(...groups);
  $('wordHint').hidden = false;
  $('toggleWordHint').setAttribute('aria-expanded', 'true');
  $('toggleWordHint').textContent = '隠す';
};

function newQuestion() {
  listens = 0;
  refreshListen(false);
  resetWordHint();
  const state = letterState();
  target = wordMode ? pick(wordState()) : draw(state, state.history.at(-1)?.letter);
  $('guess').setCustomValidity('');
  $('guess').value = '';
  updateMeters();
}

function gradeWord(skip) {
  if (review.open) return;
  if (pendingQuestion) {
    $('guess').value = '';
    return;
  }
  const typed = skip ? '' : $('guess').value.trim().toUpperCase();
  if (!skip && (!/^[A-Z]+$/.test(typed) || (!wordMode && typed.length !== 1))) {
    $('guess').focus();
    $('guess').setCustomValidity(wordMode ? '英字で入力してください' : '英字1文字で入力してください');
    $('guess').reportValidity();
    return;
  }
  // A fast single-letter answer must not cut off the final mark.
  if (wordMode || skip) silence();
  else pendingQuestion = Boolean(tone);
  const ok = target === typed;
  if (wordMode) record(wordState(), target, typed);
  else answer(letterState(), target, ok);
  const result = $('wordFeedback');
  result.dataset.result = ok ? 'correct' : 'incorrect';
  const label = ok ? '✓ 正解' : skip ? '答え' : '× 不正解';
  result.textContent = label + '　' + target + '  ' + (wordMode ? meanings.get(target) : marks(codes[target]))
    + (typed && !ok ? '\n入力　' + typed : '');
  save();
  if (wordMode && s.settings.reviewWords !== false) {
    updateMeters();
    return showReview(target, typed, ok);
  }
  newQuestion();
  $('guess').focus({preventScroll: true});
  if (!pendingQuestion) void play(target, true, true);
}

function wordStats() {
  const history = wordState().history;
  const metrics = [
    ['累積回答', history.length], ['累積正答率', fmt(ratio(history))],
    ['直近20問', fmt(ratio(history.slice(-20)))], ['直近100問', fmt(ratio(history.slice(-100)))]
  ];
  $('wordSummary').innerHTML = metrics.map(([label, value]) =>
    '<div><label>' + label + '</label><strong>' + value + '</strong></div>').join('');
  plotProgress(history, meanings.size, 'wordChart', 'wordRetention');
  renderList();
}

function renderList() {
  const query = $('search').value.toUpperCase().trim();
  const list = distribution(wordState()).sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = list[0][1];
  $('scope').textContent = wordState().category + ' · ' + list.length + '語　次回の出題確率順';
  const rows = document.createDocumentFragment();
  for (const [word, chance] of list) {
    const meaning = meanings.get(word);
    if (!word.includes(query) && !meaning.toUpperCase().includes(query)) continue;
    const entry = wordState().records[word];
    const count = entry ? entry.correct + entry.incorrect : 0;
    const row = document.createElement('tr');
    const title = row.insertCell();
    title.textContent = word;
    const gloss = document.createElement('span');
    gloss.textContent = meaning;
    title.append(gloss);
    const probability = row.insertCell();
    probability.textContent = (chance * 100).toFixed(3) + '%';
    const bar = document.createElement('i');
    bar.style.width = 95 * chance / max + '%';
    probability.append(document.createElement('br'), bar);
    row.insertCell().textContent = fmt(count ? entry.correct / count : null);
    row.insertCell().textContent = count;
    row.insertCell().textContent = entry?.streak || 0;
    rows.append(row);
  }
  $('wordRows').replaceChildren(rows);
}

for (const [category, entries] of Object.entries(groups)) {
  $('category').add(new Option(category + ' · ' + entries.length, category));
}
$('category').value = wordState().category;
$('category').onchange = () => {
  wordState().category = $('category').value;
  save();
  if (decoding) { newQuestion(); play(target, true); }
  else next();
};
$('search').oninput = renderList;
function checkLetterInput(event) {
  $('guess').setCustomValidity('');
  if (page !== 'practice' || !decoding || wordMode || !target || event.isComposing) return;
  if (/^[A-Za-z]$/.test($('guess').value.trim())) gradeWord(false);
}
$('guess').oninput = checkLetterInput;
$('guess').addEventListener('compositionend', checkLetterInput);
$('decode').onsubmit = event => {
  event.preventDefault();
  gradeWord(false);
};
$('giveUp').onclick = () => {
  $('guess').setCustomValidity('');
  gradeWord(true);
};
$('listen').onclick = () => tone ? silence() : play(target, true);
$('receive').onclick = () => changeMode(true, wordMode);
$('send').onclick = () => changeMode(false, wordMode);
$('lettersMode').onclick = () => changeMode(decoding, false);
$('wordsMode').onclick = () => changeMode(decoding, true);
function changeMode(receive, words) {
  if (receive === decoding && words === wordMode) return;
  s.decoding = decoding = receive;
  s.wordMode = wordMode = words;
  current = target = null;
  resetWordHint();
  delete $('feedback').dataset.result;
  $('feedback').textContent = words ? '強調された文字を順番に入力' : '文字を見て、符号を入力';
  $('wordFeedback').textContent = '';
  save();
  show(page);
  if (page === 'practice' && decoding) play(target, true);
}
const wave = document.querySelector('.wave');
for (const [i, height] of [8,15,24,12,34,49,24,12,20,37,19,29,16,8,14].entries()) {
  const bar = document.createElement('i');
  bar.style.height = height + 'px';
  bar.style.animationDelay = -i * .13 + 's';
  wave.append(bar);
}
prefs();
show('practice');

// Keep the complete practice set locally. Learning data stays in localStorage.
const offline = document.createElement('p');
$('settings').append(offline);
offline.textContent = 'オフライン用データを準備中…';
async function prepareOffline() {
  const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'});
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(Error('Install timeout')), 30000))
  ]);
  const ready = await caches.match(new URL('./', location.href));
  if (!ready) throw Error('Cache missing');
  offline.textContent = 'オフライン練習の準備完了';
}
prepareOffline().catch(() => {
  offline.textContent = 'オフライン用の保存ができません。通信中に再読み込みしてください。';
});
