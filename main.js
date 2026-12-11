const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_FILE = () => path.join(app.getPath('userData'), 'todos.json');
const BOUNDS_FILE = () => path.join(app.getPath('userData'), 'window.json');

function readBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(BOUNDS_FILE(), 'utf8'));
    if (b && b.width >= 280 && b.height >= 320) return b;
  } catch (e) {}
  return null;
}

function saveBounds() {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (edge.hidden) return;
  try { fs.writeFileSync(BOUNDS_FILE(), JSON.stringify(mainWin.getBounds()), 'utf8'); } catch (e) {}
}

let mainWin = null;
let popupWin = null;
let tickTimer = null;

const PEEK = 4;
const EDGE_TOL = 10;
let edge = { side: null, hidden: false, animating: false, hideTimer: null };
let userTop = false;
let suppressMoveUntil = 0;

function workArea(win) {
  const b = win.getBounds();
  return screen.getDisplayMatching(b).workArea;
}

function animateTo(target) {
  if (!mainWin || mainWin.isDestroyed()) return;
  const start = mainWin.getBounds();
  if (start.x === target.x && start.y === target.y) return;
  const duration = 170;
  const t0 = Date.now();
  edge.animating = true;
  suppressMoveUntil = Date.now() + duration + 700;
  const step = () => {
    if (!mainWin || mainWin.isDestroyed()) return;
    const k = Math.min(1, (Date.now() - t0) / duration);
    const e = 1 - Math.pow(1 - k, 3);
    const x = Math.round(start.x + (target.x - start.x) * e);
    const y = Math.round(start.y + (target.y - start.y) * e);
    mainWin.setBounds({ x, y, width: start.width, height: start.height });
    if (k < 1) setTimeout(step, 8);
    else edge.animating = false;
  };
  step();
}

function snappedBounds(side) {
  const b = mainWin.getBounds();
  const wa = workArea(mainWin);
  let x = Math.min(Math.max(b.x, wa.x), wa.x + wa.width - b.width);
  let y = Math.min(Math.max(b.y, wa.y), wa.y + wa.height - b.height);
  if (side === 'left') x = wa.x;
  if (side === 'right') x = wa.x + wa.width - b.width;
  if (side === 'top') y = wa.y;
  if (side === 'bottom') y = wa.y + wa.height - b.height;
  return { x, y, width: b.width, height: b.height };
}

function hiddenBounds(side) {
  const s = snappedBounds(side);
  if (side === 'left') return { ...s, x: s.x - s.width + PEEK };
  if (side === 'right') return { ...s, x: s.x + s.width - PEEK };
  if (side === 'top') return { ...s, y: s.y - s.height + PEEK };
  if (side === 'bottom') return { ...s, y: s.y + s.height - PEEK };
  return s;
}

function detectEdge() {
  const b = mainWin.getBounds();
  const wa = workArea(mainWin);
  if (b.x <= wa.x + EDGE_TOL) return 'left';
  if (b.x + b.width >= wa.x + wa.width - EDGE_TOL) return 'right';
  if (b.y <= wa.y + EDGE_TOL) return 'top';
  if (b.y + b.height >= wa.y + wa.height - EDGE_TOL) return 'bottom';
  return null;
}

function dbg(msg) {
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'edge.log'),
      new Date().toISOString().slice(11, 23) + ' ' + msg + '\n');
  } catch (e) {}
}

function scheduleHide(delay) {
  if (edge.hideTimer) return;
  const side = edge.side;
  if (!side) return;
  edge.hideTimer = setTimeout(() => {
    edge.hideTimer = null;
    if (!mainWin || mainWin.isDestroyed() || !edge.side) return;
    edge.hidden = true;
    dbg('hide side=' + edge.side);
    if (!userTop) mainWin.setAlwaysOnTop(true);
    animateTo(hiddenBounds(edge.side));
  }, delay);
}

function reveal() {
  if (edge.hideTimer) { clearTimeout(edge.hideTimer); edge.hideTimer = null; }
  if (!edge.side || !edge.hidden) return;
  edge.hidden = false;
  dbg('reveal side=' + edge.side);
  animateTo(snappedBounds(edge.side));
  mainWin.setAlwaysOnTop(userTop);
  mainWin.moveTop();
}

function stripRect() {
  const s = snappedBounds(edge.side);
  const wa = workArea(mainWin);
  if (edge.side === 'left') return { x: wa.x, y: s.y, w: PEEK, h: s.height };
  if (edge.side === 'right') return { x: wa.x + wa.width - PEEK, y: s.y, w: PEEK, h: s.height };
  if (edge.side === 'top') return { x: s.x, y: wa.y, w: s.width, h: PEEK };
  return { x: s.x, y: wa.y + wa.height - PEEK, w: s.width, h: PEEK };
}

function inRect(pt, r, pad) {
  return pt.x >= r.x - pad && pt.x <= r.x + r.w + pad &&
         pt.y >= r.y - pad && pt.y <= r.y + r.h + pad;
}

// 光标轮询：收起后碰到边缘条就滑出；滑出后光标在窗口或边缘条上就定住，离开才收起
function startEdgeWatcher() {
  setInterval(() => {
    if (!mainWin || mainWin.isDestroyed() || !edge.side || edge.animating) return;
    const pt = screen.getCursorScreenPoint();
    const strip = stripRect();
    const b = mainWin.getBounds();
    const overStrip = inRect(pt, strip, 10);
    const overWin = inRect(pt, { x: b.x, y: b.y, w: b.width, h: b.height }, 6);

    if (edge.hidden) {
      if (overStrip) reveal();
      return;
    }
    if (overWin || overStrip) {
      if (edge.hideTimer) { clearTimeout(edge.hideTimer); edge.hideTimer = null; }
      return;
    }
    scheduleHide(600);
  }, 100);
}

function readTodos() {
  try {
    const raw = fs.readFileSync(DATA_FILE(), 'utf8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function writeTodos(list) {
  try {
    const file = DATA_FILE();
    if (fs.existsSync(file)) {
      // 每次写入前留一份上一版，避免误覆盖丢数据
      fs.copyFileSync(file, file + '.bak');
    }
    fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    dbg('writeTodos failed: ' + e.message);
  }
}

function createMainWindow() {
  const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
  const saved = readBounds();
  mainWin = new BrowserWindow({
    width: saved ? saved.width : 303,
    height: saved ? saved.height : 470,
    x: saved ? saved.x : sw - 343,
    y: saved ? saved.y : sh - 520,
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    skipTaskbar: false,
    alwaysOnTop: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWin.loadFile('index.html');
  mainWin.on('closed', () => { mainWin = null; });

  mainWin.setResizable(true);
  mainWin.setMaximizable(false);
  mainWin.setFullScreenable(false);
  mainWin.setMinimumSize(280, 320);
  mainWin.webContents.on('did-finish-load', () => {
    mainWin.webContents.setVisualZoomLevelLimits(1, 1);
  });

  let moveTimer = null;
  mainWin.on('move', () => {
    if (edge.animating) return;
    if (Date.now() < suppressMoveUntil) return;
    if (moveTimer) clearTimeout(moveTimer);
    moveTimer = setTimeout(() => {
      if (!mainWin || mainWin.isDestroyed()) return;
      saveBounds();
      const side = detectEdge();
      if (!side) {
        edge.side = null;
        edge.hidden = false;
        if (edge.hideTimer) { clearTimeout(edge.hideTimer); edge.hideTimer = null; }
        return;
      }
      edge.side = side;
      animateTo(snappedBounds(side));
      scheduleHide(900);
    }, 120);
  });

  let resizeTimer = null;
  mainWin.on('resize', () => {
    if (edge.animating) return;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!mainWin || mainWin.isDestroyed()) return;
      saveBounds();
      if (edge.side && !edge.hidden) animateTo(snappedBounds(edge.side));
    }, 150);
  });

  if (process.env.GLASS_NOTES_SHOT) {
    mainWin.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await mainWin.webContents.capturePage();
          fs.writeFileSync(process.env.GLASS_NOTES_SHOT, img.toPNG());
        } catch (e) {
          fs.writeFileSync(process.env.GLASS_NOTES_SHOT + '.err', String(e));
        }
        app.quit();
      }, 2500);
    });
  }
}

function showPopup(todo) {
  if (popupWin && !popupWin.isDestroyed()) popupWin.destroy();
  const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
  const w = 320, h = 150;
  popupWin = new BrowserWindow({
    width: w,
    height: h,
    x: sw - w - 24,
    y: sh - h - 24,
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  popupWin.loadFile('popup.html', { query: { id: todo.id } });
  popupWin.setAlwaysOnTop(true, 'screen-saver');

  if (process.env.GLASS_NOTES_POPUP_SHOT) {
    popupWin.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await popupWin.webContents.capturePage();
          fs.writeFileSync(process.env.GLASS_NOTES_POPUP_SHOT, img.toPNG());
        } catch (e) {
          fs.writeFileSync(process.env.GLASS_NOTES_POPUP_SHOT + '.err', String(e));
        }
        app.quit();
      }, 1500);
    });
  }
  if (process.platform === 'win32') {
    try { popupWin.flashFrame(true); } catch (e) {}
  }
}

function checkDue() {
  const list = readTodos();
  const now = Date.now();
  let fired = null;
  for (const t of list) {
    if (t.done || !t.due) continue;
    if (!t.firedAt || t.firedAt < t.due) {
      if (new Date(t.due).getTime() <= now) {
        t.firedAt = now;
        fired = t;
        break;
      }
    }
  }
  if (fired) {
    writeTodos(list);
    showPopup(fired);
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('todos:changed');
  }
}

ipcMain.handle('todos:get', () => readTodos());
ipcMain.handle('todos:save', (e, list) => { writeTodos(list); return true; });
ipcMain.handle('todo:get', (e, id) => readTodos().find(t => t.id === id) || null);

ipcMain.on('popup:action', (e, { id, action }) => {
  const list = readTodos();
  const t = list.find(x => x.id === id);
  if (t) {
    if (action === 'done') t.done = true;
    if (action === 'snooze') {
      t.due = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      t.firedAt = 0;
    }
    if (action === 'dismiss') t.firedAt = Date.now();
    writeTodos(list);
  }
  if (popupWin && !popupWin.isDestroyed()) popupWin.destroy();
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('todos:changed');
});

ipcMain.on('win:minimize', () => mainWin && mainWin.minimize());
ipcMain.on('win:close', () => mainWin && mainWin.close());
ipcMain.on('win:toggle-top', (e, on) => {
  userTop = !!on;
  if (mainWin) mainWin.setAlwaysOnTop(userTop);
});
ipcMain.on('win:reveal', () => reveal());
ipcMain.on('win:hover-out', () => { if (edge.side && !edge.hidden) scheduleHide(500); });

app.whenReady().then(() => {
  createMainWindow();
  tickTimer = setInterval(checkDue, 5000);
  setTimeout(checkDue, 1500);
  startEdgeWatcher();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  if (tickTimer) clearInterval(tickTimer);
});
