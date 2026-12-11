let todos = [];
let topOn = false;
let historyOpen = false;

const listEl = document.getElementById('list');
const textEl = document.getElementById('text');
const timeEl = document.getElementById('time');
const repeatEl = document.getElementById('repeat');
const historyEl = document.getElementById('history');
const historyListEl = document.getElementById('historyList');
const historyCountEl = document.getElementById('historyCount');
const historyToggleEl = document.getElementById('historyToggle');

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function dayKey(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

function todayKey() {
  return dayKey(Date.now());
}

function fmtDue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return sameDay ? `${hh}:${mm}` : `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

function fmtDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  const now = new Date();
  if (y === now.getFullYear()) return `${m}月${d}日`;
  return `${y}/${m}/${d}`;
}

function repeatLabel(r) {
  return { none: '', daily: '每天', weekday: '工作日', weekly: '每周' }[r] || '';
}

function pill(cls, txt) {
  const p = document.createElement('span');
  p.className = 'pill' + (cls ? ' ' + cls : '');
  p.textContent = txt;
  return p;
}

function makeRow(t, opts) {
  const row = document.createElement('div');
  row.className = 'item' + (t.done ? ' done' : '') + (opts.expired ? ' expired' : '');

  const check = document.createElement('button');
  check.className = 'check' + (t.done ? ' checked' : '');
  check.setAttribute('aria-label', t.done ? '标记未完成' : '标记完成');
  check.addEventListener('click', () => toggle(t.id));

  const body = document.createElement('div');
  body.className = 'body';
  const text = document.createElement('div');
  text.className = 'text';
  text.textContent = t.text;
  text.title = t.text;
  body.appendChild(text);

  const meta = document.createElement('div');
  meta.className = 'meta';
  if (opts.expired) {
    meta.appendChild(pill('overdue', `${fmtDay(t.day)} 未完成`));
  } else if (t.day) {
    meta.appendChild(pill('', fmtDay(t.day)));
  }
  if (t.due) meta.appendChild(pill('due', fmtDue(t.due)));
  if (repeatLabel(t.repeat)) meta.appendChild(pill('', repeatLabel(t.repeat)));
  if (t.done && t.doneAt) meta.appendChild(pill('', `完成于 ${fmtDay(dayKey(t.doneAt))}`));

  const actions = document.createElement('div');
  actions.className = 'actions';

  if (!t.done && t.due) {
    const snooze = document.createElement('button');
    snooze.className = 'icon-btn';
    snooze.textContent = '+10';
    snooze.title = '推迟 10 分钟';
    snooze.setAttribute('aria-label', '推迟 10 分钟');
    snooze.addEventListener('click', () => snoozeTodo(t.id));
    actions.appendChild(snooze);
  }

  const del = document.createElement('button');
  del.className = 'icon-btn del';
  del.textContent = '×';
  del.title = '删除';
  del.setAttribute('aria-label', '删除');
  del.addEventListener('click', () => removeTodo(t.id));
  actions.appendChild(del);

  row.append(check, body, meta, actions);
  return row;
}

function render() {
  const today = todayKey();
  const active = todos.filter(t => !t.done);
  const history = todos.filter(t => t.done);

  const expired = active.filter(t => t.day && t.day < today);
  const current = active.filter(t => !(t.day && t.day < today));

  expired.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : b.createdAt - a.createdAt));
  current.sort((a, b) => {
    if (!!a.due !== !!b.due) return a.due ? -1 : 1;
    if (a.due && b.due) return new Date(a.due) - new Date(b.due);
    return b.createdAt - a.createdAt;
  });

  listEl.innerHTML = '';
  if (!active.length) {
    listEl.innerHTML = '<div class="empty">今天还没有待办，写一条试试</div>';
  } else {
    for (const t of current) listEl.appendChild(makeRow(t, {}));
    if (expired.length) {
      const sep = document.createElement('div');
      sep.className = 'section-label overdue';
      sep.textContent = `已过期 ${expired.length}`;
      listEl.appendChild(sep);
      for (const t of expired) listEl.appendChild(makeRow(t, { expired: true }));
    }
  }

  history.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  historyCountEl.textContent = String(history.length);
  // 没有历史记录时整条隐藏，省出列表空间
  historyEl.hidden = history.length === 0;
  historyListEl.innerHTML = '';
  for (const t of history) historyListEl.appendChild(makeRow(t, {}));
  historyListEl.hidden = !historyOpen || !history.length;
}

async function persist() {
  await window.api.saveTodos(todos);
  render();
}

function nextDue(timeStr, repeat) {
  const [hh, mm] = timeStr.split(':').map(Number);
  const now = new Date();
  const d = new Date(now);
  d.setHours(hh, mm, 0, 0);
  if (d <= now) {
    if (repeat === 'daily' || repeat === 'weekday') d.setDate(d.getDate() + 1);
    else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
    else return null;
  }
  if (repeat === 'weekday') {
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  }
  return d.toISOString();
}

function addTodo() {
  const text = textEl.value.trim();
  if (!text) return;
  const repeat = repeatEl.value;
  const timeStr = timeEl.value;
  let due = null;
  if (timeStr) {
    due = nextDue(timeStr, repeat);
    if (!due) {
      const d = new Date();
      const [hh, mm] = timeStr.split(':').map(Number);
      d.setDate(d.getDate() + 1);
      d.setHours(hh, mm, 0, 0);
      due = d.toISOString();
    }
  }
  todos.push({
    id: uid(), text, done: false, due, repeat,
    firedAt: 0, createdAt: Date.now(), day: todayKey(), doneAt: 0
  });
  textEl.value = '';
  persist();
}

function toggle(id) {
  const t = todos.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;
  t.doneAt = t.done ? Date.now() : 0;
  persist();
}

function removeTodo(id) {
  todos = todos.filter(x => x.id !== id);
  persist();
}

function snoozeTodo(id) {
  const t = todos.find(x => x.id === id);
  if (!t) return;
  t.due = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  t.firedAt = 0;
  persist();
}

async function load() {
  todos = await window.api.getTodos();
  // 兼容旧数据：补上 day 字段
  let changed = false;
  for (const t of todos) {
    if (!t.day) { t.day = dayKey(t.createdAt || Date.now()); changed = true; }
    if (t.done && !t.doneAt) { t.doneAt = t.createdAt || Date.now(); changed = true; }
  }
  if (changed) await window.api.saveTodos(todos);
  render();
}

document.getElementById('add').addEventListener('click', addTodo);
textEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTodo(); });
document.getElementById('btnMin').addEventListener('click', () => window.api.minimize());
document.getElementById('btnClose').addEventListener('click', () => window.api.close());
document.getElementById('btnTop').addEventListener('click', (e) => {
  topOn = !topOn;
  e.currentTarget.classList.toggle('on', topOn);
  window.api.toggleTop(topOn);
});

historyToggleEl.addEventListener('click', () => {
  historyOpen = !historyOpen;
  historyEl.classList.toggle('open', historyOpen);
  historyListEl.hidden = !historyOpen || !todos.some(t => t.done);
});

window.api.onChanged(load);
load();

// 跨过午夜自动把当天未完成的标成过期
setInterval(() => {
  if (!todos.length) return;
  render();
}, 60 * 1000);

// 贴边后：鼠标移入滑出，移出后自动收回
let leaveTimer = null;
document.addEventListener('mouseenter', () => {
  if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
  window.api.reveal();
});
document.addEventListener('mouseleave', () => {
  if (leaveTimer) clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => window.api.hoverOut(), 350);
});
