const App = (() => {
  const screenEl = document.getElementById('screen');
  const tabs = document.querySelectorAll('.tab');
  const fab = document.getElementById('fab');
  const overlay = document.getElementById('sheetOverlay');
  const sheetBody = document.getElementById('sheetBody');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const headerSwatches = document.getElementById('headerSwatches');
  const toastEl = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  const toastUndo = document.getElementById('toastUndo');
  const tabIndicator = document.getElementById('tabIndicator');
  const installBanner = document.getElementById('installBanner');
  const installBannerClose = document.getElementById('installBannerClose');

  const TAB_ORDER = ['today', 'dashboard', 'tasks', 'month', 'settings'];
  const HEB_DOW = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
  const HEB_MONTHS = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר'];
  const HEB_MONTHS_FULL = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  const DAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
  const ACCENTS = {
    amber: { a: '#c99a3f', as: '#e3b354', ai: '#211705' },
    blue: { a: '#5b7a92', as: '#7ea0ba', ai: '#0d151a' },
    olive: { a: '#6a8a56', as: '#89ac72', ai: '#0f1a0a' },
    rose: { a: '#9a6b62', as: '#bd8b81', ai: '#1c0f0c' }
  };

  let currentTab = 'today';
  let categoriesCache = [];
  let monthCursor = new Date();
  let selectedDay = null;
  let currentThemeId = 'dark';
  let currentAccentId = 'amber';
  let navDirection = 'fwd';

  function setScreen(html) {
    screenEl.classList.remove('enter-fwd', 'enter-back');
    void screenEl.offsetWidth;
    screenEl.innerHTML = html;
    screenEl.classList.add(navDirection === 'back' ? 'enter-back' : 'enter-fwd');
  }

  let toastTimer = null;
  function showToast(message, onUndo) {
    if (toastTimer) clearTimeout(toastTimer);
    toastMsg.textContent = message;
    toastUndo.style.display = onUndo ? 'block' : 'none';
    toastEl.classList.remove('hidden');
    const handler = async () => {
      hideToast();
      if (onUndo) await onUndo();
    };
    toastUndo.onclick = handler;
    toastTimer = setTimeout(hideToast, 5000);
  }
  function hideToast() {
    toastEl.classList.add('hidden');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  }
  async function deleteWithUndo(id, rerender) {
    const item = await DB.getItem(id);
    if (!item) return;
    await DB.deleteItem(id);
    rerender();
    showToast('הפריט נמחק', async () => {
      await DB.saveItem(item);
      rerender();
    });
  }

  function fmtDateHead(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return HEB_DOW[d.getDay()] + ' · ' + d.getDate() + ' ' + HEB_MONTHS[d.getMonth()];
  }
  function ymd(y, m, d) {
    return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function catById(id) {
    return categoriesCache.find(c => c.id === id) || { color: 'var(--muted)', name: '', tip: '' };
  }
  function escapeHtml(str) {
    return (str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  async function setTab(tab) {
    const oldIndex = TAB_ORDER.indexOf(currentTab);
    const newIndex = TAB_ORDER.indexOf(tab);
    navDirection = newIndex >= oldIndex ? 'fwd' : 'back';
    currentTab = tab;
    tabs.forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    tabIndicator.style.right = (newIndex * 20) + '%';
    fab.style.display = (tab === 'settings') ? 'none' : 'flex';
    if (tab === 'today') return renderToday();
    if (tab === 'dashboard') return renderDashboard();
    if (tab === 'tasks') return renderTasks();
    if (tab === 'month') return renderMonth();
    if (tab === 'settings') return renderSettings();
  }

  /* ---------------- TODAY ---------------- */
  async function renderToday() {
    const dateStr = DB.todayStr();
    const items = await DB.getItemsForDate(dateStr);
    const events = items.filter(i => i.type === 'event').sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    const tasks = items.filter(i => i.type === 'task');
    const doneFlags = await Promise.all(tasks.map(t => DB.isDone(t, dateStr)));
    const doneCount = doneFlags.filter(Boolean).length;

    let html = `<div class="today-head">
      <div class="date">${fmtDateHead(dateStr)}</div>
      <div class="clock mono" id="clockDisplay">--:--</div>
      <div class="unit-tag">רס״ר אוראל ביטון · סוללת אידו</div>
    </div>`;

    html += `<div class="section-h"><span class="t">אירועים היום</span></div>`;
    html += events.length === 0
      ? `<div class="empty-note">היום פנוי מאירועים קבועים.</div>`
      : `<div class="timeline">${events.map(ev => {
          const cat = catById(ev.categoryId);
          return `<div class="tl-item" style="--cat:${cat.color}" data-edit="${ev.id}">
            <div class="tl-time mono">${ev.time || '—'}</div>
            <div class="tl-body">
              <div class="tl-title">${escapeHtml(ev.title)}</div>
              <div class="tl-meta"><span class="chip">${escapeHtml(cat.name)}</span>${ev.location ? ' · ' + escapeHtml(ev.location) : ''}</div>
            </div>
            <button class="tl-del" data-del="${ev.id}" aria-label="מחיקה">✕</button>
          </div>`;
        }).join('')}</div>`;

    html += `<div class="section-h"><span class="t">צ׳קליסט היום</span><span class="n">${doneCount}/${tasks.length}</span></div>`;
    html += tasks.length === 0
      ? `<div class="empty-note">אין משימות פתוחות להיום. לחץ ״+״ כדי להוסיף אחת.</div>`
      : `<div class="timeline">${tasks.map((t, idx) => `<div class="check-item ${doneFlags[idx] ? 'done' : ''}" data-edit="${t.id}">
          <button class="task-check" data-toggle="${t.id}">✓</button>
          <div class="tl-body"><div class="tl-title">${escapeHtml(t.title)}</div></div>
        </div>`).join('')}</div>`;

    setScreen(html);
    startClock();
    wireCommon(dateStr, renderToday);
  }

  let clockTimer = null;
  function startClock() {
    if (clockTimer) clearInterval(clockTimer);
    function tick() {
      const el = document.getElementById('clockDisplay');
      if (!el) { clearInterval(clockTimer); return; }
      const now = new Date();
      el.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    }
    tick();
    clockTimer = setInterval(tick, 1000 * 15);
  }

  /* ---------------- DASHBOARD ---------------- */
  async function renderDashboard() {
    const dateStr = DB.todayStr();
    const items = await DB.getItemsForDate(dateStr);
    const events = items.filter(i => i.type === 'event');
    const tasks = items.filter(i => i.type === 'task');
    const doneFlags = await Promise.all(tasks.map(t => DB.isDone(t, dateStr)));
    const doneCount = doneFlags.filter(Boolean).length;
    const pendingCount = tasks.length - doneCount;

    const now = new Date();
    const upcoming = events.filter(e => e.time)
      .map(e => ({ e, mins: minutesUntil(dateStr, e.time, now) }))
      .filter(x => x.mins >= 0).sort((a, b) => a.mins - b.mins)[0];

    let html = `<div class="unit-tag" style="margin-bottom:14px">רס״ר אוראל ביטון · סוללת אידו</div>`;
    html += `<div class="kpi-row">
      <div class="kpi"><div class="v mono">${events.length}</div><div class="l">אירועים היום</div></div>
      <div class="kpi"><div class="v mono">${doneCount}/${tasks.length}</div><div class="l">משימות בוצעו</div></div>
      <div class="kpi"><div class="v mono">—</div><div class="l">תורן/ית היום</div></div>
      <div class="kpi"><div class="v mono">${pendingCount}</div><div class="l">ממתין לטיפול</div></div>
    </div>`;

    html += `<div class="section-h"><span class="t">דורש תשומת לב</span></div>`;
    let attnRows = '';
    if (upcoming) attnRows += `<div class="attn-row"><span class="dot2"></span>${escapeHtml(upcoming.e.title)} — עוד ${fmtMinutes(upcoming.mins)}</div>`;
    if (pendingCount > 0) attnRows += `<div class="attn-row"><span class="dot2" style="background:var(--accent)"></span>${pendingCount} משימות עדיין פתוחות היום</div>`;
    html += attnRows || `<div class="empty-note">הכל מטופל להיום.</div>`;

    setScreen(html);
  }
  function minutesUntil(dateStr, timeStr, now) {
    return Math.round((new Date(dateStr + 'T' + timeStr + ':00') - now) / 60000);
  }
  function fmtMinutes(mins) {
    if (mins < 60) return mins + ' דק׳';
    const h = Math.floor(mins / 60), m = mins % 60;
    return h + ' שעות' + (m ? ' ' + m + ' דק׳' : '');
  }

  /* ---------------- TASKS (drag) ---------------- */
  function taskChipHtml(t, done) {
    const cat = catById(t.categoryId);
    const recurBadge = t.recurrence ? `<span class="badge-recur">קבוע · ${t.recurrence.days.slice().sort().map(d => DAY_LETTERS[d]).join('׳ ')}׳</span>` : '';
    const prio = t.priority === 'urgent' ? `<span class="priority-flag">דחוף</span>` : '';
    const tip = cat.tip ? `<div class="tip-line">טיפ: ${escapeHtml(cat.tip)}</div>` : '';
    return `<div class="task-chip ${done ? 'done' : ''}" style="--cat:${cat.color}" data-chip="${t.id}">
      <span class="chip-handle" aria-label="גרור">⠿</span>
      <button class="task-check" data-toggle="${t.id}">✓</button>
      <div class="tl-body" data-edit="${t.id}">
        <div class="tl-title">${escapeHtml(t.title)}</div>
        ${(recurBadge || prio) ? `<div class="tl-meta">${recurBadge}${prio}</div>` : ''}
        ${tip}
      </div>
    </div>`;
  }

  async function renderTasks() {
    const dateStr = DB.todayStr();
    const all = await DB.getAllItems();
    const tasks = all.filter(it => it.type === 'task' && DB.itemMatchesDate(it, dateStr));
    const timed = tasks.filter(t => t.time).sort((a, b) => a.time.localeCompare(b.time));
    const anytime = tasks.filter(t => !t.time);

    const doneMap = {};
    for (const t of tasks) doneMap[t.id] = await DB.isDone(t, dateStr);

    const HOURS = [];
    for (let h = 6; h <= 22; h++) HOURS.push(String(h).padStart(2, '0') + ':00');
    const extra = [...new Set(timed.map(t => t.time))].filter(t => !HOURS.includes(t));
    const slotTimes = [...new Set([...HOURS, ...extra])].sort();

    let html = `<div class="section-h"><span class="t">משימות · ${fmtDateHead(dateStr)}</span><span class="n">גרור כדי לתזמן</span></div>`;
    html += slotTimes.map(hour => {
      const inSlot = timed.filter(t => t.time === hour);
      return `<div class="slot">
        <div class="slot-time mono">${hour}</div>
        <div class="slot-tasks" data-hour="${hour}">${inSlot.map(t => taskChipHtml(t, doneMap[t.id])).join('')}</div>
      </div>`;
    }).join('');

    html += `<div class="section-h"><span class="t">ללא שעה קבועה</span><span class="n">גרור לשעה כדי לתזמן</span></div>`;
    html += `<div class="anytime-box" data-anytime="1">${anytime.map(t => taskChipHtml(t, doneMap[t.id])).join('')}</div>`;
    if (tasks.length === 0) html += `<div class="empty-note" style="margin-top:10px">אין משימות פתוחות כרגע. לחץ ״+״ כדי להוסיף אחת.</div>`;

    setScreen(html);
    wireCommon(dateStr, renderTasks);
    screenEl.querySelectorAll('.chip-handle').forEach(handle => {
      handle.addEventListener('pointerdown', (e) => startDrag(e, handle.closest('.task-chip')));
    });
  }

  let dragState = null;
  function startDrag(e, chipEl) {
    e.preventDefault();
    const itemId = chipEl.dataset.chip;
    const rect = chipEl.getBoundingClientRect();
    const ghost = chipEl.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.style.position = 'fixed';
    ghost.style.left = rect.left + 'px';
    ghost.style.top = rect.top + 'px';
    ghost.style.width = rect.width + 'px';
    document.body.appendChild(ghost);
    chipEl.classList.add('dragging');
    dragState = { itemId, ghost, chipEl, startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top, lastX: e.clientX, lastY: e.clientY };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd, { once: true });
    dragState.rafId = requestAnimationFrame(autoScrollTick);
  }
  function autoScrollTick() {
    if (!dragState) return;
    const rect = screenEl.getBoundingClientRect();
    const edge = 56, maxSpeed = 16;
    let dy = 0;
    if (dragState.lastY < rect.top + edge) dy = -maxSpeed * ((rect.top + edge - dragState.lastY) / edge);
    else if (dragState.lastY > rect.bottom - edge) dy = maxSpeed * ((dragState.lastY - (rect.bottom - edge)) / edge);
    if (dy) screenEl.scrollTop += dy;
    dragState.rafId = requestAnimationFrame(autoScrollTick);
  }
  function elementUnderGhost(x, y) {
    dragState.ghost.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    dragState.ghost.style.display = '';
    return el ? el.closest('.slot-tasks, .anytime-box') : null;
  }
  function onDragMove(e) {
    if (!dragState) return;
    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;
    const dx = e.clientX - dragState.startX, dy = e.clientY - dragState.startY;
    dragState.ghost.style.left = (dragState.origLeft + dx) + 'px';
    dragState.ghost.style.top = (dragState.origTop + dy) + 'px';
    screenEl.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    const target = elementUnderGhost(e.clientX, e.clientY);
    if (target) target.classList.add('drag-over');
  }
  async function onDragEnd(e) {
    if (!dragState) return;
    window.removeEventListener('pointermove', onDragMove);
    cancelAnimationFrame(dragState.rafId);
    const target = elementUnderGhost(e.clientX, e.clientY);
    screenEl.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    dragState.ghost.remove();
    const itemId = dragState.itemId;
    dragState = null;
    if (target) {
      const item = await DB.getItem(itemId);
      if (!item) return;
      item.time = target.dataset.anytime ? null : target.dataset.hour;
      await DB.saveItem(item);
    }
    renderTasks();
  }

  /* ---------------- MONTH ---------------- */
  async function renderMonth() {
    if (!selectedDay) selectedDay = DB.todayStr();
    const year = monthCursor.getFullYear(), month = monthCursor.getMonth();
    const startWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    const all = await DB.getAllItems();

    let cells = '';
    for (let i = 0; i < startWeekday; i++) cells += `<div class="day muted">${daysInPrevMonth - startWeekday + 1 + i}</div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = ymd(year, month, d);
      const dayItems = all.filter(it => DB.itemMatchesDate(it, dateStr));
      const cats = [...new Set(dayItems.map(it => it.categoryId))].slice(0, 3);
      const isSel = dateStr === selectedDay;
      const isToday = dateStr === DB.todayStr();
      cells += `<button class="day ${isSel ? 'sel' : ''}" data-day="${dateStr}" style="${isToday ? 'font-weight:800;color:var(--accent);' : ''}">${d}${cats.length ? `<div class="dots">${cats.map(cid => `<i class="dot" style="background:${catById(cid).color}"></i>`).join('')}</div>` : ''}</button>`;
    }
    const totalCells = startWeekday + daysInMonth;
    const trailing = (7 - (totalCells % 7)) % 7;
    for (let i = 1; i <= trailing; i++) cells += `<div class="day muted">${i}</div>`;

    const dayItems = all.filter(it => DB.itemMatchesDate(it, selectedDay)).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

    let html = `<div class="month-head"><button data-nav="-1" aria-label="חודש קודם">‹</button><span>${HEB_MONTHS_FULL[month]} ${year}</span><button data-nav="1" aria-label="חודש הבא">›</button></div>`;
    html += `<div class="grid7"><span class="dow">א׳</span><span class="dow">ב׳</span><span class="dow">ג׳</span><span class="dow">ד׳</span><span class="dow">ה׳</span><span class="dow">ו׳</span><span class="dow">ש׳</span>${cells}</div>`;
    html += `<div class="legend">${categoriesCache.map(c => `<span><i style="background:${c.color}"></i>${escapeHtml(c.name)}</span>`).join('')}</div>`;
    html += `<div class="day-detail"><div class="h">${fmtDateHead(selectedDay)} · ${dayItems.length} פריטים</div>`;
    html += dayItems.length
      ? `<div class="timeline">${dayItems.map(it => `<div class="tl-item" style="--cat:${catById(it.categoryId).color}; padding:8px 10px;" data-edit="${it.id}"><div class="tl-time mono">${it.time || '—'}</div><div class="tl-body"><div class="tl-title" style="font-size:13px">${escapeHtml(it.title)}</div></div></div>`).join('')}</div>`
      : `<div class="empty-note">יום פנוי — אין אירועים או משימות רשומים.</div>`;
    html += `</div>`;

    setScreen(html);
    screenEl.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
      monthCursor = new Date(year, month + parseInt(b.dataset.nav, 10), 1);
      renderMonth();
    }));
    screenEl.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
      selectedDay = b.dataset.day;
      renderMonth();
    }));
    screenEl.querySelectorAll('[data-edit]').forEach(el => el.addEventListener('click', async () => {
      const item = await DB.getItem(el.dataset.edit);
      if (item) openItemSheet(item);
    }));
  }

  /* ---------------- SETTINGS ---------------- */
  async function renderSettings() {
    let html = `<div class="set-section">
      <div class="set-h">עיצוב</div>
      <div class="set-row"><span class="lbl">ערכת נושא</span><span class="chiprow">
        <span class="pill ${currentThemeId === 'dark' ? 'on' : ''}" data-theme-btn="dark">כהה</span>
        <span class="pill ${currentThemeId === 'light' ? 'on' : ''}" data-theme-btn="light">בהיר</span>
      </span></div>
      <div class="set-row"><span class="lbl">צבע מבצעי</span><span class="swatch-row" id="settingsSwatches">
        ${Object.keys(ACCENTS).map(id => `<button class="swatch ${currentAccentId === id ? 'active' : ''}" style="background:${ACCENTS[id].a}" data-accent="${id}"></button>`).join('')}
      </span></div>
    </div>
    <div class="set-section">
      <div class="set-h">קטגוריות</div>
      ${categoriesCache.map(c => `<div class="set-row"><span class="lbl"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c.color};margin-left:7px"></i>${escapeHtml(c.name)}</span><span class="val">${c.tip ? 'עם טיפ' : ''}</span></div>`).join('')}
    </div>
    <div class="set-section">
      <div class="set-h">נתונים</div>
      <div class="storage-note"><span>🔒</span><span>הנתונים שלך <b>נשמרים במכשיר</b> בלבד בשלב זה. סנכרון שיתוף וגיבוי ענן יתווספו בהמשך הבנייה.</span></div>
    </div>`;
    setScreen(html);

    screenEl.querySelectorAll('[data-theme-btn]').forEach(btn => btn.addEventListener('click', () => setTheme(btn.dataset.themeBtn)));
    screenEl.querySelectorAll('[data-accent]').forEach(btn => btn.addEventListener('click', () => setAccent(btn.dataset.accent)));
  }

  function applyAccentVars(id) {
    const acc = ACCENTS[id] || ACCENTS.amber;
    const r = document.documentElement.style;
    r.setProperty('--accent', acc.a); r.setProperty('--accent-strong', acc.as); r.setProperty('--accent-ink', acc.ai);
  }
  async function setTheme(t) {
    currentThemeId = t;
    document.documentElement.setAttribute('data-theme', t);
    await DB.setSetting('theme', t);
    syncThemeControls();
  }
  async function setAccent(id) {
    currentAccentId = id;
    applyAccentVars(id);
    await DB.setSetting('accentId', id);
    syncThemeControls();
  }
  function syncThemeControls() {
    themeToggleBtn.textContent = currentThemeId === 'dark' ? '🌙' : '☀️';
    themeToggleBtn.setAttribute('aria-label', currentThemeId === 'dark' ? 'מעבר לערכה בהירה' : 'מעבר לערכה כהה');
    headerSwatches.querySelectorAll('.swatch-sm').forEach(s => s.classList.toggle('active', s.dataset.accent === currentAccentId));
    if (currentTab === 'settings') renderSettings();
  }

  /* ---------------- shared: toggle done / edit / delete ---------------- */
  function wireCommon(dateStr, rerender) {
    screenEl.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const item = await DB.getItem(btn.dataset.toggle);
        await DB.toggleDone(item, dateStr);
        rerender();
      });
    });
    screenEl.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await deleteWithUndo(btn.dataset.del, rerender);
      });
    });
    screenEl.querySelectorAll('[data-edit]').forEach(el => {
      el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-toggle],[data-del]')) return;
        const item = await DB.getItem(el.dataset.edit);
        if (item) openItemSheet(item);
      });
    });
  }

  /* ---------------- ITEM SHEET (add + edit) ---------------- */
  function openItemSheet(existingItem) {
    const dateStr = existingItem ? existingItem.date : ((currentTab === 'month' && selectedDay) ? selectedDay : DB.todayStr());
    const chosenType = existingItem ? existingItem.type : (currentTab === 'tasks' ? 'task' : 'event');
    const chosenCat = existingItem ? existingItem.categoryId : (categoriesCache[0] && categoriesCache[0].id);
    const chosenPriority = existingItem ? (existingItem.priority || 'normal') : 'normal';
    const chosenRem = existingItem && existingItem.reminders && existingItem.reminders.length ? existingItem.reminders[0].offsetMinutes : 15;
    const recurOn = !!(existingItem && existingItem.recurrence);
    const recurDays = existingItem && existingItem.recurrence ? existingItem.recurrence.days : [];

    sheetBody.innerHTML = `
      <div class="sheet-title">${existingItem ? 'עריכת פריט' : 'פריט חדש'}</div>
      <div class="field-group"><div class="chiprow" id="typeChoice">
        <span class="pill ${chosenType === 'event' ? 'on' : ''}" data-type="event">אירוע</span>
        <span class="pill ${chosenType === 'task' ? 'on' : ''}" data-type="task">משימה</span>
      </div></div>
      <div class="field-group">
        <div class="field-label">סוג</div>
        <div class="chiprow" id="catChoice">${categoriesCache.map(c => `<span class="pill ${c.id === chosenCat ? 'on' : ''}" data-cat="${c.id}">${escapeHtml(c.name)}</span>`).join('')}</div>
      </div>
      <div class="field-group">
        <div class="field-label">כותרת</div>
        <input class="field" id="fTitle" placeholder="לדוגמה: תדריך בוקר — סוללה" value="${existingItem ? escapeHtml(existingItem.title) : ''}" />
      </div>
      <div class="row-split field-group">
        <div><div class="field-label">תאריך</div><input class="field mono" id="fDate" type="date" value="${dateStr}" /></div>
        <div><div class="field-label">שעה</div><input class="field mono" id="fTime" type="time" value="${existingItem && existingItem.time ? existingItem.time : ''}" /></div>
      </div>
      <div class="field-group">
        <div class="field-label">מיקום / מוצב (לא חובה)</div>
        <input class="field" id="fLocation" placeholder="לדוגמה: מוצב צפון" value="${existingItem && existingItem.location ? escapeHtml(existingItem.location) : ''}" />
      </div>
      <div class="field-group" id="prioWrap" style="display:${chosenType === 'task' ? 'block' : 'none'}">
        <div class="field-label">עדיפות</div>
        <div class="chiprow" id="prioChoice">
          <span class="pill ${chosenPriority === 'normal' ? 'on' : ''}" data-prio="normal">רגיל</span>
          <span class="pill ${chosenPriority === 'urgent' ? 'on' : ''}" data-prio="urgent">דחוף</span>
        </div>
      </div>
      <div class="field-group" id="recurWrap" style="display:${chosenType === 'task' ? 'block' : 'none'}">
        <div class="set-row" id="recurToggleRow" style="cursor:pointer">
          <div><div class="lbl" style="font-size:13px">משימה קבועה</div><div class="val" style="font-size:11px">חוזרת בימים שתבחר</div></div>
          <div class="switch ${recurOn ? 'on' : ''}" id="recurSwitch"><i></i></div>
        </div>
        <div class="chiprow" id="recurDays" style="margin-top:8px; ${recurOn ? '' : 'display:none'}">
          ${DAY_LETTERS.map((l, i) => `<span class="pill day ${recurDays.includes(i) ? 'on' : ''}" data-day="${i}">${l}</span>`).join('')}
        </div>
      </div>
      <div class="field-group">
        <div class="field-label">להזכיר לי</div>
        <div class="chiprow" id="remChoice">
          <span class="pill ${chosenRem === 0 ? 'on' : ''}" data-rem="0">בזמן</span>
          <span class="pill ${chosenRem === 15 ? 'on' : ''}" data-rem="15">15 דק׳ לפני</span>
          <span class="pill ${chosenRem === 60 ? 'on' : ''}" data-rem="60">שעה לפני</span>
          <span class="pill ${chosenRem === 1440 ? 'on' : ''}" data-rem="1440">יום לפני</span>
          <span class="pill ${chosenRem === -1 ? 'on' : ''}" data-rem="-1">בלי תזכורת</span>
        </div>
      </div>
      <button class="save-btn" id="saveItemBtn">${existingItem ? 'שמור שינויים' : 'שמור פריט'}</button>
      ${existingItem ? '<button class="cancel-btn" id="deleteItemBtn" style="color:var(--critical)">מחק פריט</button>' : ''}
      <button class="cancel-btn" id="cancelItemBtn">ביטול</button>
    `;
    overlay.classList.remove('hidden');

    const typeChoice = document.getElementById('typeChoice');
    typeChoice.querySelectorAll('.pill').forEach(p => p.addEventListener('click', () => {
      typeChoice.querySelectorAll('.pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
      const isTask = p.dataset.type === 'task';
      document.getElementById('prioWrap').style.display = isTask ? 'block' : 'none';
      document.getElementById('recurWrap').style.display = isTask ? 'block' : 'none';
    }));
    document.getElementById('catChoice').querySelectorAll('.pill').forEach(p => p.addEventListener('click', () => {
      document.getElementById('catChoice').querySelectorAll('.pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
    }));
    document.getElementById('prioChoice').querySelectorAll('.pill').forEach(p => p.addEventListener('click', () => {
      document.getElementById('prioChoice').querySelectorAll('.pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
    }));
    document.getElementById('remChoice').querySelectorAll('.pill').forEach(p => p.addEventListener('click', () => {
      document.getElementById('remChoice').querySelectorAll('.pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
    }));
    document.getElementById('recurToggleRow').addEventListener('click', () => {
      const sw = document.getElementById('recurSwitch');
      sw.classList.toggle('on');
      document.getElementById('recurDays').style.display = sw.classList.contains('on') ? 'flex' : 'none';
    });
    document.getElementById('recurDays').querySelectorAll('.pill.day').forEach(p => p.addEventListener('click', () => p.classList.toggle('on')));

    document.getElementById('cancelItemBtn').addEventListener('click', closeItemSheet);
    if (existingItem) {
      document.getElementById('deleteItemBtn').addEventListener('click', async () => {
        closeItemSheet();
        await deleteWithUndo(existingItem.id, () => setTab(currentTab));
      });
    }
    document.getElementById('saveItemBtn').addEventListener('click', async () => {
      const title = document.getElementById('fTitle').value.trim();
      if (!title) { document.getElementById('fTitle').focus(); return; }
      const type = typeChoice.querySelector('.pill.on').dataset.type;
      const categoryId = document.getElementById('catChoice').querySelector('.pill.on').dataset.cat;
      const priority = type === 'task' ? document.getElementById('prioChoice').querySelector('.pill.on').dataset.prio : 'normal';
      const remVal = parseInt(document.getElementById('remChoice').querySelector('.pill.on').dataset.rem, 10);
      const recurring = type === 'task' && document.getElementById('recurSwitch').classList.contains('on');
      const days = recurring ? [...document.getElementById('recurDays').querySelectorAll('.pill.day.on')].map(p => parseInt(p.dataset.day, 10)) : [];

      const item = {
        id: existingItem ? existingItem.id : undefined,
        type, title, categoryId,
        date: document.getElementById('fDate').value || dateStr,
        time: document.getElementById('fTime').value || null,
        location: document.getElementById('fLocation').value.trim() || null,
        notes: existingItem ? existingItem.notes : null,
        priority,
        shared: existingItem ? existingItem.shared : false,
        recurrence: (recurring && days.length) ? { days, until: null } : null,
        reminders: remVal === -1 ? [] : [{ offsetMinutes: remVal, channel: 'push' }],
        done: existingItem ? existingItem.done : false,
        createdBy: existingItem ? existingItem.createdBy : 'me',
        source: existingItem ? existingItem.source : 'manual'
      };
      await DB.saveItem(item);
      closeItemSheet();
      setTab(currentTab);
      const [yy, mm, dd] = item.date.split('-');
      showToast(`נשמר: ${title} · ${dd}.${mm}${item.time ? ' ' + item.time : ''}`);
    });
  }
  function closeItemSheet() {
    overlay.classList.add('hidden');
    sheetBody.innerHTML = '';
  }

  /* ---------------- install banner (iOS "add to home screen") ---------------- */
  function isIOS() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream;
  }
  function isStandalone() {
    return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  }
  async function initInstallBanner() {
    if (!isIOS() || isStandalone()) return;
    const dismissed = await DB.getSetting('installBannerDismissed', false);
    if (dismissed) return;
    installBanner.classList.remove('hidden');
    installBannerClose.addEventListener('click', async () => {
      installBanner.classList.add('hidden');
      await DB.setSetting('installBannerDismissed', true);
    });
  }

  /* ---------------- init ---------------- */
  async function init() {
    await DB.seedDefaults();
    categoriesCache = await DB.getCategories();

    currentThemeId = await DB.getSetting('theme', 'dark');
    document.documentElement.setAttribute('data-theme', currentThemeId);
    currentAccentId = await DB.getSetting('accentId', 'amber');
    applyAccentVars(currentAccentId);
    syncThemeControls();
    initInstallBanner();

    tabs.forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
    fab.addEventListener('click', () => openItemSheet(null));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeItemSheet(); });
    themeToggleBtn.addEventListener('click', () => setTheme(currentThemeId === 'dark' ? 'light' : 'dark'));
    headerSwatches.querySelectorAll('.swatch-sm').forEach(btn => btn.addEventListener('click', () => setAccent(btn.dataset.accent)));

    setTab('today');
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', App.init);
