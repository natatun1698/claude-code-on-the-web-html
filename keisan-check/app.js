'use strict';
// 計算レベルチェック 4日間（家庭学習専用）
// 記録は端末の localStorage のみに保存する。
const KEY = 'keisan-check-v1';
const TARGET_MS = 7.5 * 60 * 1000; // 本の目安は8問10分 → ①〜⑥の6問で7分30秒
const app = document.getElementById('app');

// ---------- 保存 ----------
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { attempts: [] }; } catch { return { attempts: [] }; } };
let db = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const attemptsOf = (day) => db.attempts.filter(a => a.day === day);
const lastDone = (day) => attemptsOf(day).filter(a => a.finishedAt).pop();
const lastOpen = (day) => { const a = attemptsOf(day).pop(); return a && !a.finishedAt ? a : null; };

// ---------- 表示用ユーティリティ ----------
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FR = /F\((?:(\d+)\|)?([^/)]+)\/([^)]+)\)/g;
const fracHtml = (w, a, b) => {
  const fr = `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
  return w ? `<span class="mixed">${w}${fr}</span>` : fr;
};
const plain = (q) => q.replace(FR, (_, w, a, b) => (w ? w + 'と' : '') + `${a}/${b.includes('×') ? '(' + b + ')' : b}`)
  .replace(/\[\d\]/g, '□').replace(/<br>/g, ' ');
const fmt = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const sec = (ms) => `${Math.round(ms / 1000)}秒`;
const ansText = (b) => b.t === 'frac' ? (b.a[0] ? `${b.a[0]}と${b.a[1]}/${b.a[2]}` : `${b.a[1]}/${b.a[2]}`)
  : b.t === 'sign' ? (b.a === '+' ? '＋' : '－') : String(b.a);
const inText = (b, v) => {
  if (b.t === 'frac') { const [w, x, y] = v || []; if (!w && !x && !y) return '（空らん）'; return (w ? w : '') + (x || y ? (w ? 'と' : '') + `${x || '?'}/${y || '?'}` : ''); }
  if (b.t === 'sign') return v ? (v === '+' ? '＋' : '－') : '（空らん）';
  return v === '' || v == null ? '（空らん）' : v;
};

// ---------- 採点 ----------
const half = (t) => String(t || '').trim().replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/。/g, '.').replace(/[,，、]/g, '');
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function judge(b, v) {
  if (b.t === 'sign') return v === b.a;
  if (b.t === 'num') { const s = half(v); return s !== '' && /^\d*\.?\d+$|^\d+\.?$/.test(s) && Math.abs(Number(s) - b.a) < 1e-9; }
  const [w, x, y] = (v || []).map(half);
  if (!/^\d*$/.test(w) || !/^\d*$/.test(x) || !/^\d*$/.test(y)) return false;
  const W = Number(w || 0), X = Number(x || 0), Y = Number(y || 0);
  if (!x && !y) return W === b.a[0] && b.a[1] === 0;
  if (!x || !Y) return false;
  const val = W + X / Y, want = b.a[0] + b.a[1] / b.a[2];
  return Math.abs(val - want) < 1e-9 && gcd(X, Y) === 1; // 約分まで求める
}

function why(item, vals) {
  const empty = (b, v) => b.t === 'frac' ? !(v || []).some(x => x) : !v;
  if (item.b.every((b, i) => empty(b, vals[i]))) return '空らん';
  const unred = item.b.some((b, i) => {
    if (b.t !== 'frac' || judge(b, vals[i])) return false;
    const [w, x, y] = (vals[i] || []).map(half).map(Number);
    return y > 0 && Math.abs(w + x / y - (b.a[0] + b.a[1] / b.a[2])) < 1e-9;
  });
  return unred ? '約分わすれ' : '答えちがい';
}
const isTheme = (p, no) => (p.th || [4, 5, 6]).includes(no);

// ---------- タイマー（一時停止中は止まる） ----------
const clock = { acc: 0, runAt: null };
const now = () => clock.acc + (clock.runAt ? Date.now() - clock.runAt : 0);
const run = () => { if (!clock.runAt) clock.runAt = Date.now(); };
const stop = () => { if (clock.runAt) { clock.acc += Date.now() - clock.runAt; clock.runAt = null; } };
let tick = null;

// ---------- 画面: ホーム ----------
function home() {
  clearInterval(tick); stop();
  const cards = DAYS.map(d => {
    const done = lastDone(d.day), open = lastOpen(d.day);
    const score = done ? done.pages.reduce((s, p) => s + p.items.filter(i => i.correct).length, 0) : 0;
    const st = done ? `<span class="st done">済 ${score}/18問</span>` : open ? '<span class="st">とちゅう</span>' : '<span class="st">まだ</span>';
    return `<button class="day" data-day="${d.day}"><b>Day ${d.day}</b>
      <small>${d.pages.map(p => `第${p.kai}回 ${p.theme}`).join('<br>')}</small>${st}</button>`;
  }).join('');
  app.innerHTML = `<h1>🐧 計算レベルチェック</h1>
    <p class="sub">予習シリーズ計算5年上・各回01ページの①〜⑥。1日3ページ、1ページ7分30秒が目安です（本の「8問10分」を6問に合わせた時間）。</p>
    <div class="days">${cards}</div>
    <div class="card row spread"><div><b>おうちの人へ</b><br><span class="note">日ごとの結果とかかった時間をまとめて見られます。</span></div>
    <button class="btn sec" id="rev">振り返り・分析</button></div>`;
  app.querySelectorAll('.day').forEach(el => el.onclick = () => dayIntro(Number(el.dataset.day)));
  document.getElementById('rev').onclick = review;
}

// ---------- 画面: Day の開始 ----------
let cur = null; // { att, pi, ii, pageStart, itemStart, vals }
function dayIntro(day) {
  const d = DAYS[day - 1], open = lastOpen(day), done = lastDone(day);
  app.innerHTML = `<h1>Day ${day}</h1>
    <div class="card">${d.pages.map((p, i) => `<p><b>${i + 1}ページ目</b>　第${p.kai}回「${p.theme}」6問</p>`).join('')}
    <p class="note">1問ずつ出ます。答えたら「次へ」。わからないときは空らんのまま「次へ」でOK。<br>ページの途中で休むときは「一時停止」を押してね（時間が止まります）。</p></div>
    <div class="row">
      ${open ? '<button class="btn" id="cont">続きから</button><button class="btn sec" id="start">最初からやり直す</button>' : `<button class="btn" id="start">${done ? 'もう一度やる' : 'スタート'}</button>`}
      <button class="btn sec" id="back">もどる</button></div>
    ${done ? '<p class="note">※もう一度やっても、前の記録は消えずに残ります。</p>' : ''}`;
  document.getElementById('back').onclick = home;
  document.getElementById('start').onclick = () => {
    if (open) db.attempts.splice(db.attempts.indexOf(open), 1);
    const att = { id: Date.now(), day, startedAt: new Date().toISOString(), finishedAt: null, pages: [] };
    db.attempts.push(att); save(); beginPage(att);
  };
  if (open) document.getElementById('cont').onclick = () => beginPage(open);
}

function beginPage(att) {
  // 途中のページは最初からやり直す（完了したページの記録は残る）
  const pi = att.pages.filter(p => p.done).length;
  att.pages = att.pages.filter(p => p.done);
  const p = DAYS[att.day - 1].pages[pi];
  app.innerHTML = `<h1>Day ${att.day}　${pi + 1}ページ目 / 3</h1>
    <div class="card"><h2>第${p.kai}回「${p.theme}」</h2><p>6問・目標 <b>7分30秒</b></p>
    ${p.note ? `<p class="note">${p.note}</p>` : ''}</div>
    <div class="row"><button class="btn" id="go">スタート（時間をはかります）</button><button class="btn sec" id="back">ホームへ</button></div>`;
  document.getElementById('back').onclick = home;
  document.getElementById('go').onclick = () => {
    att.pages.push({ kai: p.kai, theme: p.theme, ms: 0, done: false, items: [] }); save();
    clock.acc = 0; clock.runAt = null; run();
    cur = { att, pi, ii: 0, pageStart: now(), itemStart: now() };
    question();
    clearInterval(tick); tick = setInterval(updTimer, 500);
  };
}

// ---------- 画面: 問題 ----------
function blankHtml(b, idx) {
  const lab = b.label ? `<span class="lab">${b.label}</span>` : '';
  if (b.t === 'sign') return `<span class="blank sign" data-i="${idx}">${lab}<button data-v="+">＋</button><button data-v="-">－</button></span>`;
  if (b.t === 'frac') return `<span class="blank fin" data-i="${idx}"><input class="w" inputmode="numeric" aria-label="整数"><span class="stack"><input inputmode="numeric" aria-label="分子"><hr><input inputmode="numeric" aria-label="分母"></span></span>`;
  return `<span class="blank" data-i="${idx}">${lab}<input inputmode="decimal" aria-label="答え"></span>`;
}
function qHtml(item) {
  const seen = new Set();
  let h = item.q.replace(FR, (_, w, a, b) => fracHtml(w, a, b));
  h = h.replace(/\[(\d)\]/g, (_, i) => {
    i = Number(i);
    if (seen.has(i)) return `<span class="mirror" data-m="${i}">　</span>`;
    seen.add(i); return blankHtml(item.b[i], i);
  });
  return h + (item.hint ? `<span class="hint">（${item.hint}）</span>` : '');
}
function qView(item) {
  return item.q.replace(FR, (_, w, a, b) => fracHtml(w, a, b)).replace(/\[\d\]/g, '□') + (item.hint ? `<br><span class="note">（${item.hint}）</span>` : '');
}
function question() {
  const { att, pi, ii } = cur;
  const p = DAYS[att.day - 1].pages[pi], item = p.items[ii];
  app.innerHTML = `<div class="topbar"><span>Day ${att.day}・第${p.kai}回</span><span class="timer" id="tm">0:00</span></div>
    <div class="bar"><i id="bar"></i></div>
    <div class="card"><div class="row spread"><span class="qno">${'①②③④⑤⑥'[ii]}（${ii + 1} / 6）</span>
    <span class="note">□にあてはまる数を求めなさい。${p.note || ''}</span></div>
    <div class="q">${qHtml(item)}</div>
    ${item.b.some(b => b.t === 'frac') ? '<p class="note">分数の答えは、約分して帯分数で書こう（整数の部分がないときは、左の□は空らんのまま）。</p>' : ''}
    <div class="row spread"><button class="btn sec" id="pause">一時停止</button><button class="btn" id="next">${ii === 5 ? 'このページを終わる' : '次へ'}</button></div></div>`;
  const ins = [...app.querySelectorAll('.q input')];
  ins.forEach((el, k) => el.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    if (ins[k + 1]) ins[k + 1].focus(); else next();
  }));
  app.querySelectorAll('.sign').forEach(g => g.querySelectorAll('button').forEach(bt => bt.onclick = () => {
    g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === bt)); g.dataset.v = bt.dataset.v;
  }));
  const first = app.querySelector('.blank[data-i="0"] input');
  if (first) first.addEventListener('input', () => app.querySelectorAll('[data-m="0"]').forEach(m => m.textContent = first.value || '　'));
  if (ins[0]) ins[0].focus();
  document.getElementById('next').onclick = next;
  document.getElementById('pause').onclick = pause;
  cur.itemStart = now(); updTimer();
}
function collect(item) {
  return item.b.map((b, i) => {
    const el = app.querySelector(`.blank[data-i="${i}"]`);
    if (b.t === 'sign') return el.dataset.v || '';
    if (b.t === 'frac') return [...el.querySelectorAll('input')].map(x => x.value.trim());
    return el.querySelector('input').value.trim();
  });
}
function next() {
  if (!clock.runAt || now() - cur.itemStart < 700) return; // 一時停止中・二度押しは無視
  const { att, pi, ii } = cur;
  const p = DAYS[att.day - 1].pages[pi], item = p.items[ii];
  const vals = collect(item), t = now();
  const page = att.pages[att.pages.length - 1];
  page.items.push({ no: ii + 1, ms: t - cur.itemStart, input: vals, correct: item.b.every((b, i) => judge(b, vals[i])) });
  const last = page.items[page.items.length - 1]; if (!last.correct) last.why = why(item, vals);
  if (ii < 5) { cur.ii++; save(); question(); return; }
  page.ms = t - cur.pageStart; page.done = true;
  stop(); clearInterval(tick);
  if (pi === 2) { att.finishedAt = new Date().toISOString(); save(); dayResult(att); return; }
  save(); pageBreak(att, page);
}
function pause() {
  if (!clock.runAt || document.querySelector('.pause')) return;
  stop();
  if (document.activeElement) document.activeElement.blur();
  app.style.visibility = 'hidden'; // 止めている間は問題を見せない
  const ov = document.createElement('div'); ov.className = 'pause';
  ov.innerHTML = '<div>⏸ 一時停止中</div><button class="btn">再開する</button>';
  document.body.appendChild(ov);
  ov.querySelector('button').onclick = () => { ov.remove(); app.style.visibility = ''; run(); const f = app.querySelector('.q input'); if (f) f.focus(); };
}
function updTimer() {
  if (!cur) return;
  const el = document.getElementById('tm'), bar = document.getElementById('bar');
  if (!el) return;
  const ms = now() - cur.pageStart;
  el.textContent = fmt(ms); el.classList.toggle('over', ms > TARGET_MS);
  bar.style.width = Math.min(100, ms / TARGET_MS * 100) + '%'; bar.classList.toggle('over', ms > TARGET_MS);
}

// ---------- ページの区切り（答えはDayの最後にまとめて見る） ----------
function pageBreak(att, page) {
  app.innerHTML = `<h1>${att.pages.length}ページ目おわり！</h1>
    <div class="card"><p>かかった時間 <span class="big">${fmt(page.ms)}</span>（目安 7:30）</p>
    <p class="note">答え合わせは今日の3ページが終わってからまとめてやります。少し休んでから次へ進もう。</p></div>
    <div class="row"><button class="btn" id="go">次のページへ</button><button class="btn sec" id="home">ホームへ（あとで続きから）</button></div>`;
  document.getElementById('go').onclick = () => beginPage(att);
  document.getElementById('home').onclick = home;
}

// ---------- 画面: Day の結果 ----------
function split(p, pg) { // [復習の正解, テーマの正解, 復習の問題数, テーマの問題数]
  const r = [0, 0, 0, 0];
  pg.items.forEach(it => { const t = isTheme(p, it.no) ? 1 : 0; r[t + 2]++; if (it.correct) r[t]++; });
  return r;
}
function pageTable(att) {
  const d = DAYS[att.day - 1];
  return att.pages.map((pg, pi) => {
    const p = d.pages[pi], sc = pg.items.filter(i => i.correct).length;
    const rows = pg.items.map((it, k) => {
      const item = p.items[k];
      return `<tr><td>${'①②③④⑤⑥'[k]}</td><td>${qView(item)}</td>
        <td class="${it.correct ? 'ok' : 'ng'}">${it.correct ? '○' : '×'}${it.why ? `<br><small>${it.why}</small>` : ''}</td>
        <td>${esc(item.b.map((b, i) => inText(b, it.input[i])).join('／'))}</td>
        <td>${item.b.map(ansText).join('／')}</td>
        <td><span class="tbar ${it.ms > 100000 ? 'slow' : ''}" style="width:${Math.min(120, it.ms / 1500)}px"></span> ${sec(it.ms)}</td></tr>`;
    }).join('');
    return `<div class="card"><div class="row spread"><h2>第${p.kai}回「${p.theme}」</h2>
      <span class="note">復習 ${split(p, pg)[0]}/${split(p, pg)[2]}・新テーマ ${split(p, pg)[1]}/${split(p, pg)[3]}</span>　<span><b class="${sc === 6 ? 'ok' : ''}">${sc} / 6問</b>　<span class="pill ${pg.ms > TARGET_MS ? 'ng' : ''}">${fmt(pg.ms)}</span></span></div>
      <table class="res"><tr><th></th><th>問題</th><th></th><th>答えたもの</th><th>正しい答え</th><th>時間</th></tr>${rows}</table></div>`;
  }).join('');
}
function dayResult(att) {
  const sc = att.pages.reduce((s, p) => s + p.items.filter(i => i.correct).length, 0);
  const ms = att.pages.reduce((s, p) => s + p.ms, 0);
  app.innerHTML = `<h1>Day ${att.day} おつかれさま！</h1>
    <div class="card row spread"><div>正解 <span class="big">${sc}</span> / 18問</div><div>合計時間 <span class="big">${fmt(ms)}</span></div></div>
    <p class="note">×だった問題は、本を見ながらもう一度ノートで解き直そう。</p>
    ${pageTable(att)}
    <div class="row"><button class="btn" id="home">ホームへ</button></div>`;
  document.getElementById('home').onclick = home;
  scrollTo(0, 0);
}

// ---------- 画面: 振り返り（保護者用） ----------
function analysisText() {
  const L = ['# 計算レベルチェック 記録（予習シリーズ計算5年上・各回01ページ①〜⑥、目安1ページ7分30秒＝本の8問10分を6問に換算）', ''];
  DAYS.forEach(d => {
    const all = attemptsOf(d.day).filter(a => a.finishedAt || a.pages.some(p => p.done));
    if (!all.length) { L.push(`## Day ${d.day}: 未実施`, ''); return; }
    all.forEach((att, n) => {
      L.push(`## Day ${d.day}（${n + 1}回目, ${new Date(att.startedAt).toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' })}開始${att.finishedAt ? '' : '・途中まで'}）`);
      att.pages.filter(pg => pg.done).forEach((pg, pi) => {
        const p = d.pages[pi], sp = split(p, pg);
        L.push(`### 第${p.kai}回 ${p.theme}: ${pg.items.filter(i => i.correct).length}/6問（復習${sp[0]}/${sp[2]}・新テーマ${sp[1]}/${sp[3]}）, ${fmt(pg.ms)}`);
        pg.items.forEach((it, k) => {
          const item = p.items[k];
          L.push(`- ${'①②③④⑤⑥'[k]} ${plain(item.q)} | ${isTheme(p, it.no) ? '新テーマ' : '復習'} | ${it.correct ? '正解' : '不正解（' + (it.why || '答えちがい') + '）'} | 答え: ${item.b.map((b, i) => inText(b, it.input[i])).join('／')} | 正答: ${item.b.map(ansText).join('／')} | ${sec(it.ms)}`);
        });
      });
      L.push('');
    });
  });
  return L.join('\n');
}
function review() {
  const sum = DAYS.map(d => {
    const a = lastDone(d.day);
    if (!a) return `<tr><td>Day ${d.day}</td><td colspan="4" class="note">まだ</td></tr>`;
    return a.pages.map((pg, pi) => `<tr><td>${pi ? '' : 'Day ' + d.day}</td><td>第${pg.kai}回 ${pg.theme}</td>
      <td class="${pg.items.every(i => i.correct) ? 'ok' : ''}">${pg.items.filter(i => i.correct).length}/6</td>
      <td class="${pg.ms > TARGET_MS ? 'ng' : ''}">${fmt(pg.ms)}</td>
      <td>${pg.items.map(i => `<span class="${i.correct ? 'ok' : 'ng'}">${i.correct ? '○' : '×'}</span>`).join('')}</td></tr>`).join('');
  }).join('');
  const details = DAYS.map(d => lastDone(d.day)).filter(Boolean)
    .map(a => `<h2>Day ${a.day} の内訳</h2>${pageTable(a)}`).join('');
  app.innerHTML = `<h1>振り返り・分析</h1>
    <p class="sub">各Dayの最新の記録を表示しています（やり直した記録もコピー用テキストには全部入ります）。</p>
    <div class="card"><table class="res"><tr><th>日</th><th>回・テーマ</th><th>正解</th><th>時間</th><th>①〜⑥</th></tr>${sum}</table></div>
    <div class="card"><h2>Claude に分析してもらう</h2>
    <p class="note">下のテキストをコピーして Claude に貼り付け、「分析して」と送ってください。</p>
    <textarea id="txt" readonly>${esc(analysisText())}</textarea>
    <div class="row"><button class="btn" id="copy">コピー</button><button class="btn sec" id="dl">記録ファイルを保存</button>
    <label class="btn sec" style="padding:14px 20px">記録ファイルを読みこむ<input type="file" id="imp" accept=".json" hidden></label></div></div>
    ${details}
    <div class="row spread"><button class="btn" id="home">ホームへ</button><button class="btn warn" id="reset">記録をすべて消す</button></div>`;
  document.getElementById('home').onclick = home;
  document.getElementById('copy').onclick = async (e) => {
    const t = document.getElementById('txt');
    try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); }
    e.target.textContent = 'コピーしました';
  };
  document.getElementById('dl').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }));
    a.download = `keisan-check-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  document.getElementById('imp').onchange = async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(d.attempts)) throw 0;
      if (confirm('今の記録を、読みこんだファイルの記録に置きかえますか？')) { db = d; save(); review(); }
    } catch { alert('記録ファイルを読みこめませんでした。'); }
  };
  document.getElementById('reset').onclick = () => {
    if (confirm('4日間の記録をすべて消します。よろしいですか？（元に戻せません）')) { db = { attempts: [] }; save(); home(); }
  };
}

document.addEventListener('visibilitychange', () => { if (document.hidden && document.getElementById('next')) pause(); });

home();
