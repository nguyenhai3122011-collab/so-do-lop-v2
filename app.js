/*
 * Sơ đồ lớp — ứng dụng tĩnh, không cần backend. Chạy trên GitHub Pages.
 * Dữ liệu khởi tạo từ ./latest.json. Schema mở rộng tương thích ngược:
 *   cũ: { title, rows, cols, aisleCols, seats, format, exportedAt }
 *   mới (tùy chọn, có default): deskSize, cellTypes, pinned, avoidPairs
 * File cũ không có field mới vẫn đọc được; file mới vẫn chứa field cũ.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'so-do-lop-github-v2';
  const BACKUP_KEY = 'so-do-lop-backup-v1';
  const EXPORT_OPTIONS_KEY = 'so-do-lop-export-options-v1';
  const MAX_HISTORY = 60;
  const CELL_TYPES = ['desk', 'blocked', 'teacher', 'board', 'door', 'walkway'];
  const CELL_LABELS = { desk: 'Bàn học sinh', blocked: 'Ghế trống cố định', teacher: 'Bàn giáo viên', board: 'Bảng', door: 'Cửa', walkway: 'Lối đi / Khu vực' };
  const DEFAULT_DATA = { title: '10A8', rows: 6, cols: 9, aisleCols: [4], seats: [], deskSize: 92, cellTypes: [], pinned: [], avoidPairs: [] };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const els = {
    className: $('#className'), rowsInput: $('#rowsInput'), colsInput: $('#colsInput'), aisleInput: $('#aisleInput'),
    deskSizeInput: $('#deskSizeInput'), deskSizeLabel: $('#deskSizeLabel'), cellTypeSelect: $('#cellTypeSelect'),
    studentCount: $('#studentCount'), emptyCount: $('#emptyCount'), occupancyCount: $('#occupancyCount'),
    layoutDescription: $('#layoutDescription'), duplicateWarn: $('#duplicateWarn'),
    workspaceTitle: $('#workspaceTitle'), diagramTitle: $('#diagramTitle'), diagramStudents: $('#diagramStudents'),
    diagramMetaSep: $('#diagramMetaSep'), diagramDate: $('#diagramDate'), schoolYear: $('#schoolYear'),
    grid: $('#seatGrid'), gridViewport: $('#gridViewport'), diagramPrint: $('#diagramPrint'),
    rosterList: $('#rosterList'), rosterCount: $('#rosterCount'), rosterEmpty: $('#rosterEmpty'),
    searchInput: $('#searchInput'), clearSearchBtn: $('#clearSearchBtn'), rosterFilter: $('#rosterFilter'),
    zoomRange: $('#zoomRange'), fullscreenBtn: $('#fullscreenBtn'), fullscreenIcon: $('#fullscreenIcon'),
    selectionBar: $('#selectionBar'), selectionText: $('#selectionText'),
    themeToggle: $('#themeToggle'), themeToggleIcon: $('#themeToggleIcon'), themeMenu: $('#themeMenu'),
    undoBtn: $('#undoBtn'), redoBtn: $('#redoBtn'), jsonFile: $('#jsonFile'), csvFile: $('#csvFile'), toast: $('#toast'),
    editModal: $('#editModal'), editForm: $('#editForm'), editName: $('#editName'), editPosition: $('#editPosition'),
    editDuplicateWarn: $('#editDuplicateWarn'), deleteSeatBtn: $('#deleteSeatBtn'),
    confirmModal: $('#confirmModal'), confirmTitle: $('#confirmTitle'), confirmMessage: $('#confirmMessage'),
    confirmAcceptBtn: $('#confirmAcceptBtn'), confirmCancelBtn: $('#confirmCancelBtn'),
    loadErrorModal: $('#loadErrorModal'), closeLoadErrorBtn: $('#closeLoadErrorBtn'), createNewFromErrorBtn: $('#createNewFromErrorBtn'),
    exportModal: $('#exportModal'), exportForm: $('#exportForm'), exportKindText: $('#exportKindText'), exportAcceptBtn: $('#exportAcceptBtn'),
    closeExportBtn: $('#closeExportBtn'), cancelExportBtn: $('#cancelExportBtn'),
    optSeatNumbers: $('#optSeatNumbers'), optAisleLabel: $('#optAisleLabel'), optTeacherLabel: $('#optTeacherLabel'),
    optDoorLabel: $('#optDoorLabel'), optFooter: $('#optFooter'),
    detailDrawer: $('#detailDrawer'), detailPosition: $('#detailPosition'), detailName: $('#detailName'),
    detailSeatNo: $('#detailSeatNo'), detailPos: $('#detailPos'), detailType: $('#detailType'), detailStatus: $('#detailStatus'),
    detailDuplicate: $('#detailDuplicate'),
    randomModal: $('#randomModal'), randomMode: $('#randomMode'), randomPlans: $('#randomPlans'), randomTries: $('#randomTries'),
    avoidPairsInput: $('#avoidPairsInput'), keepPinnedCheck: $('#keepPinnedCheck'), plansArea: $('#plansArea'),
    importModal: $('#importModal'), importReport: $('#importReport'), applyImportBtn: $('#applyImportBtn'),
    pickJsonBtn: $('#pickJsonBtn'),
    shareModal: $('#shareModal'), shareUrl: $('#shareUrl'), qrImg: $('#qrImg'), copyShareBtn: $('#copyShareBtn'),
    historyModal: $('#historyModal'), historyList: $('#historyList'), historyFullList: $('#historyFullList'),
    historyUndoBtn: $('#historyUndoBtn'), historyRedoBtn: $('#historyRedoBtn'),
    viewOnlyBadge: $('#viewOnlyBadge'), installBanner: $('#installBanner'), installBtn: $('#installBtn'), dismissInstallBtn: $('#dismissInstallBtn'),
    workspace: $('.workspace-area')
  };

  /* ---------- Utils ---------- */
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  const safeTitle = (v) => cleanName(v).slice(0, 50) || 'Lớp mới';
  const formatWorkspaceTitle = (t) => { const s = safeTitle(t); return /^lớp\b/i.test(s) ? s : `Lớp ${s}`; };
  const formatDiagramTitle = (t) => { const s = safeTitle(t); return /^lớp\b/i.test(s) ? `SƠ ĐỒ ${s.toLocaleUpperCase('vi')}` : `SƠ ĐỒ LỚP ${s.toLocaleUpperCase('vi')}`; };
  const foldVietnamese = (v) => String(v ?? '').toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const shuffleInPlace = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  let data = normaliseData(DEFAULT_DATA);
  let ui = { zoom: 92, theme: 'light', selected: null, search: '', filter: 'all' };
  let sourceFingerprint = null;
  let activeSeedFile = 'latest.json';
  let undoStack = []; // [{label, snapshot, time}]
  let redoStack = [];
  let draggedIndex = null;
  let editingIndex = null;
  let detailIndex = null;
  let titleBeforeEdit = data.title;
  let toastTimer = null;
  let saveTimer = null;
  let confirmResolver = null;
  let pendingExport = null;
  let isExporting = false;
  let lastFocusBeforeModal = null;
  let suppressSeatClick = false;
  let viewOnly = false;
  let pendingImport = null; // {kind, payload|rows, errors, summary}
  let deferredInstall = null;


  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }
  function guardEdit() { if (viewOnly) { showToast('Chế độ chỉ xem: không thể chỉnh sửa.'); return true; } return false; }

  /* ---------- Data: normalise + migrate (backward compatible) ---------- */
  function normaliseData(payload) {
    const raw = payload && typeof payload === 'object' ? payload : {};
    const rows = clamp(Number.parseInt(raw.rows, 10) || 6, 1, 20);
    const cols = clamp(Number.parseInt(raw.cols, 10) || 9, 1, 20);
    const total = rows * cols;
    let aisleCols;
    if (Array.isArray(raw.aisleCols)) aisleCols = raw.aisleCols.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < cols);
    else aisleCols = cols >= 3 && cols % 2 === 1 ? [Math.floor(cols / 2)] : [];
    aisleCols = [...new Set(aisleCols)].sort((a, b) => a - b);
    if (aisleCols.length >= cols) aisleCols = aisleCols.slice(0, Math.max(0, cols - 1));
    const seats = Array.isArray(raw.seats) ? raw.seats.slice(0, total).map(cleanName) : [];
    while (seats.length < total) seats.push('');
    aisleCols.forEach((col) => { for (let r = 0; r < rows; r++) seats[r * cols + col] = ''; });
    // cellTypes: mặc định 'desk'; ô lối đi luôn coi như aisle (bỏ qua cellType)
    const cellTypes = Array(total).fill('desk');
    if (Array.isArray(raw.cellTypes)) raw.cellTypes.slice(0, total).forEach((v, i) => { if (CELL_TYPES.includes(v)) cellTypes[i] = v; });
    // Ô đặc biệt không chứa tên
    for (let i = 0; i < total; i++) if (cellTypes[i] !== 'desk') seats[i] = '';
    const deskSize = clamp(Number(raw.deskSize) || 92, 64, 132);
    const pinned = Array.isArray(raw.pinned) ? [...new Set(raw.pinned.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < total))] : [];
    const avoidPairs = Array.isArray(raw.avoidPairs) ? raw.avoidPairs.filter((p) => Array.isArray(p) && p.length >= 2 && cleanName(p[0]) && cleanName(p[1])).map((p) => [cleanName(p[0]), cleanName(p[1])]) : [];
    return { title: safeTitle(raw.title || '10A8'), rows, cols, aisleCols, seats, deskSize, cellTypes, pinned, avoidPairs };
  }
  function createEmptyLayout() { return { title: 'Lớp mới', rows: 6, cols: 9, aisleCols: [4], seats: Array(54).fill(''), deskSize: 92, cellTypes: Array(54).fill('desk'), pinned: [], avoidPairs: [] }; }
  function fingerprint(value) {
    const s = JSON.stringify(normaliseData(value));
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return `${h >>> 0}:${s.length}`;
  }
  const isAisle = (index, subject = data) => subject.aisleCols.includes(index % subject.cols);
  const cellTypeOf = (index, subject = data) => subject.cellTypes?.[index] || 'desk';
  const isUsable = (index, subject = data) => !isAisle(index, subject) && cellTypeOf(index, subject) === 'desk';
  const usableIndexes = (subject = data) => Array.from({ length: subject.rows * subject.cols }, (_, i) => i).filter((i) => isUsable(i, subject));
  const studentIndexes = (subject = data) => usableIndexes(subject).filter((i) => Boolean(cleanName(subject.seats[i])));
  const getPosition = (index, subject = data) => `H${Math.floor(index / subject.cols) + 1} · C${(index % subject.cols) + 1}`;
  const seatOrdinal = (index, subject = data) => { const p = usableIndexes(subject).indexOf(index); return p >= 0 ? p + 1 : index + 1; };
  const displaySeatNumber = (index, subject = data) => String(seatOrdinal(index, subject)).padStart(2, '0');
  function duplicateMap(subject = data) {
    const map = new Map();
    studentIndexes(subject).forEach((i) => { const key = foldVietnamese(subject.seats[i]); if (!map.has(key)) map.set(key, []); map.get(key).push(i); });
    return map;
  }
  function findDuplicates(subject = data) { return [...duplicateMap(subject).values()].filter((v) => v.length > 1); }

  /* ---------- Storage (autosave + backup) ---------- */
  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, savedAt: Date.now(), sourceFingerprint, data, ui: { zoom: ui.zoom, theme: ui.theme } })); } catch (e) { /* bỏ qua */ }
  }
  const saveLocalDebounced = debounce(saveLocal, 300);
  function readLocal() {
    try { const s = JSON.parse(localStorage.getItem(STORAGE_KEY)); return s && s.data && Array.isArray(s.data.seats) ? s : null; } catch (e) { return null; }
  }
  function saveBackup(reason) {
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify({ savedAt: Date.now(), reason: reason || 'backup', data: clone(data) })); } catch (e) { /* bỏ qua */ }
  }
  function readBackup() {
    try { const s = JSON.parse(localStorage.getItem(BACKUP_KEY)); return s && s.data ? s : null; } catch (e) { return null; }
  }

  /* ---------- History có nhãn ---------- */
  function snapshot() { return JSON.stringify(data); }
  function pushHistory(label) {
    undoStack.push({ label: label || 'Thay đổi', snapshot: snapshot(), time: Date.now() });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    updateHistoryButtons(); renderHistory();
  }
  function transact(label, mutate) {
    if (guardEdit()) return false;
    const before = snapshot();
    mutate();
    data = normaliseData(data);
    if (snapshot() === before) return false;
    undoStack.push({ label: label || 'Thay đổi', snapshot: before, time: Date.now() });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    ui.selected = null;
    render(); saveLocalDebounced(); updateHistoryButtons(); renderHistory();
    if (label) showToast(label);
    return true;
  }
  function undo() {
    if (guardEdit() || !undoStack.length) return;
    const entry = undoStack.pop();
    redoStack.push({ label: entry.label, snapshot: snapshot(), time: Date.now() });
    data = normaliseData(JSON.parse(entry.snapshot));
    ui.selected = null; render(); saveLocalDebounced(); updateHistoryButtons(); renderHistory();
    showToast(`Đã hoàn tác: ${entry.label}`);
  }
  function redo() {
    if (guardEdit() || !redoStack.length) return;
    const entry = redoStack.pop();
    undoStack.push({ label: entry.label, snapshot: snapshot(), time: Date.now() });
    data = normaliseData(JSON.parse(entry.snapshot));
    ui.selected = null; render(); saveLocalDebounced(); updateHistoryButtons(); renderHistory();
    showToast(`Đã làm lại: ${entry.label}`);
  }
  function jumpToHistory(index) {
    if (guardEdit() || index < 0 || index >= undoStack.length) return;
    // Đẩy trạng thái hiện tại vào redo, khôi phục snapshot tại index, cắt history tới index
    redoStack.push({ label: 'Trạng thái hiện tại', snapshot: snapshot(), time: Date.now() });
    const target = undoStack[index];
    data = normaliseData(JSON.parse(target.snapshot));
    undoStack = undoStack.slice(0, index);
    ui.selected = null; render(); saveLocalDebounced(); updateHistoryButtons(); renderHistory();
    showToast(`Đã quay lại: ${target.label}`);
  }
  function updateHistoryButtons() {
    els.undoBtn.disabled = undoStack.length === 0;
    els.redoBtn.disabled = redoStack.length === 0;
    const last = undoStack[undoStack.length - 1];
    els.undoBtn.title = last ? `Hoàn tác: ${last.label} (Ctrl/Cmd + Z)` : 'Hoàn tác (Ctrl/Cmd + Z)';
  }
  function renderHistory() {
    const renderInto = (ul, entries, clickable) => {
      ul.innerHTML = '';
      if (!entries.length) { const li = document.createElement('li'); li.className = 'empty-hint'; li.textContent = 'Chưa có thay đổi nào trong phiên này.'; ul.appendChild(li); return; }
      [...entries].reverse().slice(0, clickable ? 30 : 5).forEach((entry) => {
        const realIndex = entries.indexOf(entry);
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button'; btn.textContent = entry.label;
        if (clickable) btn.addEventListener('click', () => jumpToHistory(realIndex));
        const time = document.createElement('time');
        time.textContent = new Date(entry.time).toLocaleTimeString('vi', { hour: '2-digit', minute: '2-digit' });
        li.append(btn, time); ul.appendChild(li);
      });
    };
    if (els.historyList) renderInto(els.historyList, undoStack, false);
    if (els.historyFullList) renderInto(els.historyFullList, undoStack, true);
  }

  /* ---------- Export options (giữ từ bản cũ) ---------- */
  function defaultExportOptions() { return { seatNumbers: false, aisleLabel: '', teacherLabel: 'BÀN GIÁO VIÊN', doorLabel: 'CỬA RA VÀO', showFooter: true }; }
  function loadExportOptions() {
    try { const s = JSON.parse(localStorage.getItem(EXPORT_OPTIONS_KEY)); return s && typeof s === 'object' ? { ...defaultExportOptions(), ...s } : defaultExportOptions(); } catch (e) { return defaultExportOptions(); }
  }
  function saveExportOptions() { try { localStorage.setItem(EXPORT_OPTIONS_KEY, JSON.stringify(exportOptions)); } catch (e) { /* bỏ qua */ } }
  let exportOptions = loadExportOptions();
  function setAisleLabels(root, label) {
    const text = String(label || '').trim();
    root.querySelectorAll('.aisle').forEach((aisle) => {
      aisle.textContent = '';
      if (text) { const span = document.createElement('span'); span.className = 'aisle-label'; span.textContent = text; aisle.appendChild(span); }
    });
  }
  function setFrontLabel(box, label) {
    if (!box) return;
    const text = String(label || '').trim();
    const labelEl = box.querySelector('.front-label');
    if (text) { if (labelEl) labelEl.textContent = text; box.style.display = ''; } else box.style.display = 'none';
  }
  function applyFrontSection(root, teacherLabel, doorLabel) {
    const t = String(teacherLabel || '').trim(), d = String(doorLabel || '').trim();
    setFrontLabel(root.querySelector('.teacher-desk'), t);
    setFrontLabel(root.querySelector('.door'), d);
    const frontRow = root.querySelector('.front-of-room');
    if (frontRow) frontRow.style.display = t || d ? '' : 'none';
    const ruler = root.querySelector('.grid-ruler');
    if (ruler) {
      const rt = ruler.querySelector('[data-ruler-teacher]'), rd = ruler.querySelector('[data-ruler-door]');
      if (rt) { rt.textContent = t === 'BÀN GIÁO VIÊN' ? 'Bàn giáo viên' : t; rt.style.visibility = t ? '' : 'hidden'; }
      if (rd) { rd.textContent = d === 'CỬA RA VÀO' ? 'Cửa ra vào' : d; rd.style.visibility = d ? '' : 'hidden'; }
      ruler.style.display = t || d ? '' : 'none';
    }
  }
  function applyLiveOptions() {
    setAisleLabels(els.grid, exportOptions.aisleLabel);
    applyFrontSection(els.diagramPrint, exportOptions.teacherLabel, exportOptions.doorLabel);
    const footer = els.diagramPrint.querySelector('.diagram-footer');
    if (footer) footer.style.display = exportOptions.showFooter ? '' : 'none';
  }

  /* ---------- Theme / Zoom ---------- */
  function applyTheme(theme, save = false) {
    ui.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = ui.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ui.theme === 'dark' ? '#101728' : '#315efb');
    els.themeToggleIcon.innerHTML = ui.theme === 'dark'
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
      : '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3 6.7 6.7 0 0 0 21 12.8Z"/>';
    els.themeToggle.title = ui.theme === 'dark' ? 'Giao diện tối' : 'Giao diện sáng';
    els.themeToggle.setAttribute('aria-label', els.themeToggle.title);
    $$('[data-theme-choice]').forEach((b) => { const active = b.dataset.themeChoice === ui.theme; b.classList.toggle('active', active); b.setAttribute('aria-checked', String(active)); });
    if (save) saveLocal(); // lưu ngay: tránh mất theme nếu người dùng reload ngay sau khi đổi
  }
  function closeThemeMenu() { els.themeMenu.hidden = true; els.themeToggle.setAttribute('aria-expanded', 'false'); }
  function applyZoomStyles() {
    const isFullscreen = els.workspace.classList.contains('fullscreen-board');
    const compact = !isFullscreen && window.matchMedia('(max-width: 560px)').matches;
    const seatMin = isFullscreen ? Math.max(92, ui.zoom) : (compact ? Math.max(58, Math.round(ui.zoom * 0.72)) : ui.zoom);
    const seatHeight = compact ? Math.max(70, Math.min(105, Math.round(ui.zoom * 0.78))) : Math.max(84, Math.min(128, Math.round(ui.zoom * 0.96)));
    const seatFont = compact ? Math.max(9, Math.min(13, Math.round(ui.zoom * 0.12))) : Math.max(9, Math.min(14, Math.round(ui.zoom * 0.132)));
    const root = document.documentElement.style;
    root.setProperty('--seat-size', `${ui.zoom}px`);
    root.setProperty('--seat-height', `${seatHeight}px`);
    root.setProperty('--seat-font', `${seatFont}px`);
    els.grid.style.setProperty('--seat-min', `${seatMin}px`);
    els.grid.style.minWidth = `${data.cols * seatMin + Math.max(0, data.cols - 1) + 2}px`;
  }

  /* ---------- Render ---------- */
  function updateTextOnly() {
    const count = studentIndexes().length;
    const capacity = usableIndexes().length;
    const empty = capacity - count;
    const occupancy = capacity ? Math.round((count / capacity) * 100) : 0;
    els.studentCount.textContent = count;
    els.emptyCount.textContent = empty;
    els.occupancyCount.textContent = `${occupancy}%`;
    els.layoutDescription.textContent = `${data.rows} hàng · ${data.cols - data.aisleCols.length} dãy bàn · ${data.aisleCols.length} lối đi`;
    els.workspaceTitle.textContent = formatWorkspaceTitle(data.title);
    els.diagramTitle.textContent = formatDiagramTitle(data.title);
    els.diagramStudents.textContent = `${count} học sinh`;
    document.title = `Sơ đồ lớp · ${data.title}`;
    const date = new Date(); const dateText = '';
    els.diagramDate.textContent = dateText; els.diagramDate.hidden = !dateText;
    if (els.diagramMetaSep) els.diagramMetaSep.hidden = !dateText;
    const year = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
    els.schoolYear.textContent = `${year} — ${year + 1}`;
    const dups = findDuplicates();
    if (els.duplicateWarn) {
      if (dups.length) { els.duplicateWarn.hidden = false; els.duplicateWarn.textContent = `⚠ Phát hiện ${dups.length} tên trùng. Kiểm tra danh sách (lọc: Tên trùng).`; }
      else els.duplicateWarn.hidden = true;
    }
  }

  function createSeatElement(index) {
    if (isAisle(index)) {
      const aisle = document.createElement('div');
      aisle.className = 'aisle'; aisle.dataset.index = String(index);
      aisle.setAttribute('aria-label', `Lối đi cột ${index % data.cols + 1}`);
      const aisleText = String(exportOptions.aisleLabel || '').trim();
      if (aisleText) { const span = document.createElement('span'); span.className = 'aisle-label'; span.textContent = aisleText; aisle.appendChild(span); }
      return aisle;
    }
    const type = cellTypeOf(index);
    const name = cleanName(data.seats[index]);
    const seatNum = displaySeatNumber(index);
    const seat = document.createElement('div');
    seat.className = `seat${name ? '' : ' empty'}${ui.selected === index ? ' selected' : ''}${type !== 'desk' ? ` cell-${type}` : ''}${data.pinned.includes(index) ? ' pinned' : ''}`;
    seat.dataset.index = String(index);
    seat.draggable = !viewOnly && type === 'desk';
    seat.tabIndex = 0;
    seat.setAttribute('role', 'gridcell');
    seat.setAttribute('aria-label', type !== 'desk' ? `${CELL_LABELS[type]}, chỗ ${seatNum}` : (name ? `Chỗ ${seatNum}, ${name}` : `Chỗ ${seatNum} đang trống`));
    seat.title = type !== 'desk' ? `${CELL_LABELS[type]} — ${getPosition(index)}` : (name ? `${name} — ${getPosition(index)}\nNhấp đúp để sửa` : `Chỗ trống — ${getPosition(index)}\nNhấp đúp để thêm tên`);
    const number = document.createElement('span'); number.className = 'seat-number'; number.textContent = seatNum; seat.appendChild(number);
    if (data.pinned.includes(index)) { const pin = document.createElement('span'); pin.className = 'seat-pin'; pin.textContent = '📌'; pin.title = 'Đã ghim cố định'; seat.appendChild(pin); }
    const content = document.createElement('span'); content.className = 'seat-name';
    content.textContent = type !== 'desk' ? CELL_LABELS[type] : (name || 'TRỐNG');
    seat.appendChild(content);
    const edit = document.createElement('button');
    edit.className = 'seat-edit'; edit.type = 'button'; edit.setAttribute('aria-label', `Sửa chỗ ${seatNum}`);
    edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    seat.appendChild(edit);
    return seat;
  }

  function renderGrid() {
    els.grid.style.setProperty('--grid-cols', data.cols);
    els.grid.style.setProperty('--grid-rows', data.rows);
    els.grid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < data.rows * data.cols; i++) fragment.appendChild(createSeatElement(i));
    els.grid.appendChild(fragment);
    markDuplicates();
  }
  function markDuplicates() {
    const dups = findDuplicates();
    const dupSet = new Set(dups.flat());
    els.grid.querySelectorAll('.seat').forEach((el) => el.classList.toggle('duplicate', dupSet.has(Number(el.dataset.index))));
  }
  // Cập nhật một ô đơn lẻ (performance: không render lại toàn bộ lưới)
  function updateSeatElement(index) {
    const old = els.grid.querySelector(`[data-index="${index}"]`);
    if (!old) { renderGrid(); return; }
    const fresh = createSeatElement(index);
    old.replaceWith(fresh);
    markDuplicates();
  }

  const renderRosterDebounced = debounce(() => renderRoster(), 120);
  function renderRoster() {
    const rawQuery = ui.search.trim().toLocaleLowerCase('vi');
    const foldedQuery = foldVietnamese(rawQuery);
    const hasDiacritics = rawQuery !== foldedQuery;
    const students = studentIndexes().map((index) => ({ index, name: data.seats[index] }));
    const dupSet = new Set(findDuplicates().flat());
    let filtered = rawQuery
      ? students.filter((s) => (hasDiacritics ? s.name.toLocaleLowerCase('vi').includes(rawQuery) : foldVietnamese(s.name).includes(foldedQuery)))
      : students;
    if (ui.filter === 'pinned') filtered = filtered.filter((s) => data.pinned.includes(s.index));
    else if (ui.filter === 'duplicate') filtered = filtered.filter((s) => dupSet.has(s.index));
    else if (ui.filter === 'empty') filtered = usableIndexes().filter((i) => !cleanName(data.seats[i])).map((i) => ({ index: i, name: '' }));
    els.rosterCount.textContent = students.length;
    els.rosterList.innerHTML = '';
    els.rosterEmpty.textContent = rawQuery || ui.filter !== 'all' ? 'Không tìm thấy học sinh phù hợp.' : 'Chưa có học sinh nào trong sơ đồ.';
    els.rosterEmpty.hidden = filtered.length !== 0;
    els.clearSearchBtn.hidden = !ui.search;
    const fragment = document.createDocumentFragment();
    filtered.forEach(({ index, name }) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `roster-item${ui.selected === index ? ' active' : ''}`;
      item.innerHTML = `<span class="roster-seat">${displaySeatNumber(index)}</span><span style="min-width:0"><span class="roster-name"></span><span class="roster-position">${getPosition(index)}</span></span>`;
      item.querySelector('.roster-name').textContent = name || 'Chỗ trống';
      if (dupSet.has(index)) { const b = document.createElement('span'); b.className = 'roster-badge'; b.textContent = 'Trùng tên'; item.appendChild(b); }
      if (data.pinned.includes(index)) { const b = document.createElement('span'); b.className = 'roster-badge'; b.textContent = '📌'; item.appendChild(b); }
      item.addEventListener('click', () => {
        if (ui.selected === index) { setSelection(null); return; }
        setSelection(index);
        const seat = els.grid.querySelector(`[data-index="${index}"]`);
        seat?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        openDetail(index);
      });
      fragment.appendChild(item);
    });
    els.rosterList.appendChild(fragment);
  }

  function renderSelection() {
    if (ui.selected === null || isAisle(ui.selected)) { els.selectionBar.hidden = true; return; }
    const name = cleanName(data.seats[ui.selected]);
    els.selectionText.textContent = name ? `Đã chọn: ${name}. Chọn chỗ đích để đổi.` : `Đã chọn chỗ trống. Chọn chỗ có học sinh để chuyển.`;
    els.selectionBar.hidden = false;
  }
  function render() {
    applyZoomStyles();
    els.className.value = data.title;
    els.rowsInput.value = data.rows;
    els.colsInput.value = data.cols;
    els.aisleInput.value = data.aisleCols.map((c) => c + 1).join(', ');
    if (els.deskSizeInput) { els.deskSizeInput.value = data.deskSize; els.deskSizeLabel.textContent = `${data.deskSize}px`; }
    els.zoomRange.value = ui.zoom;
    updateTextOnly();
    renderGrid();
    applyLiveOptions();
    renderRoster();
    renderSelection();
    updateHistoryButtons();
    renderHistory();
  }
  function setSelection(nextIndex) {
    ui.selected = nextIndex;
    // Chỉ cập nhật class selected, không rebuild lưới (giữ focus + nhanh hơn)
    els.grid.querySelectorAll('.seat.selected').forEach((el) => el.classList.remove('selected'));
    if (nextIndex !== null) els.grid.querySelector(`[data-index="${nextIndex}"]`)?.classList.add('selected');
    renderRoster(); renderSelection();
    if (nextIndex !== null && els.cellTypeSelect) els.cellTypeSelect.value = cellTypeOf(nextIndex);
  }
  function handleSeatSelection(index) {
    if (guardEdit()) { openDetail(index); return; }
    if (cellTypeOf(index) !== 'desk') { openDetail(index); return; }
    if (ui.selected === null) { setSelection(index); openDetail(index); return; }
    // Click lại chính ghế đang chọn → mở lại chi tiết (không bỏ chọn)
    if (ui.selected === index) { openDetail(index); return; }
    const from = ui.selected;
    if (!cleanName(data.seats[from]) && !cleanName(data.seats[index])) { setSelection(null); return; }
    const swapped = transact('Đã chuyển chỗ ngồi.', () => { [data.seats[from], data.seats[index]] = [data.seats[index], data.seats[from]]; });
    if (!swapped) setSelection(null);
  }

  /* ---------- Modal helpers (focus trap + restore) ---------- */
  function rememberFocus() { lastFocusBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null; closeThemeMenu(); }
  function restoreFocus() {
    const target = lastFocusBeforeModal; lastFocusBeforeModal = null;
    if (target && document.contains(target)) { try { target.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ } }
  }
  function trapTab(modal, event) {
    if (event.key !== 'Tab') return;
    const focusables = [...modal.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  /* ---------- Student detail drawer ---------- */
  function openDetail(index) {
    if (index === null || isAisle(index)) return;
    rememberFocus();
    detailIndex = index;
    const name = cleanName(data.seats[index]);
    const type = cellTypeOf(index);
    els.detailPosition.textContent = `CHỖ ${displaySeatNumber(index)} · ${getPosition(index)}`;
    els.detailName.textContent = type !== 'desk' ? CELL_LABELS[type] : (name || 'Chỗ trống — chưa có học sinh');
    els.detailSeatNo.textContent = displaySeatNumber(index);
    els.detailPos.textContent = getPosition(index);
    els.detailType.textContent = CELL_LABELS[type] || type;
    els.detailStatus.textContent = type !== 'desk' ? 'Không chứa học sinh' : (name ? (data.pinned.includes(index) ? 'Có học sinh · Đã ghim' : 'Có học sinh') : 'Chỗ trống');
    const isDup = name && findDuplicates().some((g) => g.includes(index));
    els.detailDuplicate.hidden = !isDup;
    if (isDup) els.detailDuplicate.textContent = `⚠ Tên “${name}” đang trùng với học sinh khác.`;
    els.detailDrawer.hidden = false;
    setTimeout(() => $('#closeDetailBtn')?.focus(), 30);
  }
  function closeDetail(restore = true) { els.detailDrawer.hidden = true; detailIndex = null; if (restore) restoreFocus(); }

  /* ---------- Edit student ---------- */
  function openEdit(index) {
    if (guardEdit() || index === null || isAisle(index) || cellTypeOf(index) !== 'desk') return;
    rememberFocus();
    editingIndex = index;
    setSelection(null);
    els.editPosition.textContent = `CHỖ ${displaySeatNumber(index)} · ${getPosition(index)}`;
    els.editName.value = data.seats[index] || '';
    els.deleteSeatBtn.disabled = !cleanName(data.seats[index]);
    updateEditDuplicateWarn();
    els.editModal.hidden = false;
    setTimeout(() => { els.editName.focus(); els.editName.select(); }, 40);
  }
  function updateEditDuplicateWarn() {
    const value = cleanName(els.editName.value);
    if (!value || editingIndex === null) { els.editDuplicateWarn.hidden = true; return; }
    const folded = foldVietnamese(value);
    const clash = studentIndexes().some((i) => i !== editingIndex && foldVietnamese(data.seats[i]) === folded);
    els.editDuplicateWarn.hidden = !clash;
    if (clash) els.editDuplicateWarn.textContent = `⚠ Tên “${value}” đã tồn tại ở chỗ khác. Bạn vẫn có thể lưu, nhưng nên kiểm tra lại.`;
  }
  function closeEdit(restore = true) { els.editModal.hidden = true; editingIndex = null; if (restore) restoreFocus(); }
  function saveEdit() {
    if (editingIndex === null) return;
    const index = editingIndex;
    const value = cleanName(els.editName.value);
    const oldName = cleanName(data.seats[index]);
    closeEdit(false);
    const label = value ? (oldName ? `Đổi ${oldName} → ${value}` : `Thêm học sinh: ${value}`) : 'Xóa học sinh';
    transact(label, () => { data.seats[index] = value; });
    restoreFocus();
  }
  function addStudent() {
    if (guardEdit()) return;
    const index = usableIndexes().find((i) => !cleanName(data.seats[i]));
    if (index === undefined) { showToast('Lớp đã hết chỗ trống.'); return; }
    openEdit(index);
  }

  /* ---------- Layout & cell types ---------- */
  function parseAisles(input, cols) {
    const numbers = String(input || '').match(/\d+/g) || [];
    return [...new Set(numbers.map(Number).filter((n) => n >= 1 && n <= cols).map((n) => n - 1))].sort((a, b) => a - b);
  }
  async function applyLayout() {
    if (guardEdit()) return;
    const rows = clamp(Number.parseInt(els.rowsInput.value, 10) || data.rows, 1, 20);
    const cols = clamp(Number.parseInt(els.colsInput.value, 10) || data.cols, 1, 20);
    const aisleCols = parseAisles(els.aisleInput.value, cols);
    const deskSize = clamp(Number(els.deskSizeInput?.value) || data.deskSize, 64, 132);
    if (aisleCols.length >= cols) { showToast('Cần để lại ít nhất 1 cột bàn học (không thể đặt tất cả cột làm lối đi).'); return; }
    els.rowsInput.value = rows; els.colsInput.value = cols; els.aisleInput.value = aisleCols.map((c) => c + 1).join(', ');
    const oldStudents = studentIndexes().map((i) => data.seats[i]);
    const capacity = rows * (cols - aisleCols.length);
    const lost = Math.max(0, oldStudents.length - capacity);
    const structureChanged = rows !== data.rows || cols !== data.cols || JSON.stringify(aisleCols) !== JSON.stringify(data.aisleCols) || deskSize !== data.deskSize;
    if (!structureChanged) { showToast('Bố cục chưa thay đổi.'); return; }
    const message = lost
      ? `Bố cục mới chỉ có ${capacity} chỗ. ${lost} học sinh cuối danh sách sẽ không còn chỗ ngồi. Bạn vẫn có thể hoàn tác.`
      : `Chuyển sang sơ đồ ${rows} hàng × ${cols} cột, bàn ${deskSize}px. Tên học sinh được tự xếp lại theo thứ tự hiện tại.`;
    if (!(await askConfirm('Áp dụng bố cục mới?', message, 'Áp dụng'))) return;
    transact('Đổi bố cục phòng học', () => {
      const next = { title: data.title, rows, cols, aisleCols, seats: Array(rows * cols).fill(''), deskSize, cellTypes: Array(rows * cols).fill('desk'), pinned: [], avoidPairs: data.avoidPairs };
      usableIndexes(next).forEach((idx, pos) => { next.seats[idx] = oldStudents[pos] || ''; });
      data = next;
    });
  }
  function applyCellType() {
    if (guardEdit()) return;
    if (ui.selected === null) { showToast('Hãy chọn một ô trên sơ đồ trước.'); return; }
    const index = ui.selected;
    if (isAisle(index)) { showToast('Ô lối đi không đổi loại được.'); return; }
    const type = els.cellTypeSelect.value;
    transact(`Đổi loại ô ${displaySeatNumber(index)} → ${CELL_LABELS[type]}`, () => {
      data.cellTypes[index] = type;
      if (type !== 'desk') { data.seats[index] = ''; data.pinned = data.pinned.filter((p) => p !== index); }
    });
  }

  /* ---------- Smart Randomize (7 chế độ + xem trước) ---------- */
  function groupColumns(subject = data) {
    // Tổ = khối cột liên tục giữa các lối đi
    const groups = [];
    let current = [];
    for (let c = 0; c < subject.cols; c++) {
      if (subject.aisleCols.includes(c)) { if (current.length) groups.push(current); current = []; }
      else current.push(c);
    }
    if (current.length) groups.push(current);
    return groups;
  }
  function parseAvoidPairs(text) {
    return String(text || '').split('\n').map((line) => line.split('|').map(cleanName)).filter((p) => p.length >= 2 && p[0] && p[1]).map((p) => [p[0], p[1]]);
  }
  function areAdjacent(a, b, subject = data) {
    const ra = Math.floor(a / subject.cols), ca = a % subject.cols;
    const rb = Math.floor(b / subject.cols), cb = b % subject.cols;
    return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
  }
  function countAvoidViolations(seatsArr, pairs, subject = data) {
    if (!pairs.length) return 0;
    const posByName = new Map();
    usableIndexes(subject).forEach((idx) => { const n = cleanName(seatsArr[idx]); if (n) { if (!posByName.has(n)) posByName.set(n, []); posByName.get(n).push(idx); } });
    let violations = 0;
    pairs.forEach(([a, b]) => {
      const pa = posByName.get(a) || [], pb = posByName.get(b) || [];
      pa.forEach((ia) => pb.forEach((ib) => { if (areAdjacent(ia, ib, subject)) violations++; }));
    });
    return violations;
  }
  function buildRandomPlan(mode, pairs, keepPinned) {
    const indexes = usableIndexes();
    const base = indexes.map((i) => cleanName(data.seats[i]));
    const students = base.filter(Boolean);
    if (students.length < 2) return null;
    const result = Array(data.rows * data.cols).fill('');
    const pinnedSet = new Set(keepPinned ? data.pinned : []);
    const place = (idxList, names) => { idxList.forEach((idx, pos) => { result[idx] = names[pos] || ''; }); };

    if (mode === 'row') {
      for (let r = 0; r < data.rows; r++) {
        const rowIdx = indexes.filter((i) => Math.floor(i / data.cols) === r && !pinnedSet.has(i));
        const rowNames = shuffleInPlace(rowIdx.map((i) => cleanName(data.seats[i])).filter(Boolean));
        // Giữ chỗ trống: đặt tên đã xáo vào các ô không ghim, còn lại trống
        rowIdx.forEach((idx, pos) => { result[idx] = rowNames[pos] || ''; });
        pinnedSet.forEach((p) => { if (Math.floor(p / data.cols) === r) result[p] = cleanName(data.seats[p]); });
      }
      return result;
    }
    if (mode === 'col') {
      for (let c = 0; c < data.cols; c++) {
        const colIdx = indexes.filter((i) => i % data.cols === c && !pinnedSet.has(i));
        const colNames = shuffleInPlace(colIdx.map((i) => cleanName(data.seats[i])).filter(Boolean));
        colIdx.forEach((idx, pos) => { result[idx] = colNames[pos] || ''; });
        pinnedSet.forEach((p) => { if (p % data.cols === c) result[p] = cleanName(data.seats[p]); });
      }
      return result;
    }
    if (mode === 'group') {
      groupColumns().forEach((cols) => {
        const gIdx = indexes.filter((i) => cols.includes(i % data.cols) && !pinnedSet.has(i));
        const gNames = shuffleInPlace(gIdx.map((i) => cleanName(data.seats[i])).filter(Boolean));
        gIdx.forEach((idx, pos) => { result[idx] = gNames[pos] || ''; });
      });
      pinnedSet.forEach((p) => { result[p] = cleanName(data.seats[p]); });
      return result;
    }
    if (mode === 'pinned') {
      const freeIdx = indexes.filter((i) => !pinnedSet.has(i));
      const freeNames = shuffleInPlace(freeIdx.map((i) => cleanName(data.seats[i])).filter(Boolean));
      freeIdx.forEach((idx, pos) => { result[idx] = freeNames[pos] || ''; });
      pinnedSet.forEach((p) => { result[p] = cleanName(data.seats[p]); });
      return result;
    }
    if (mode === 'avoid') {
      const tries = clamp(Number(els.randomTries.value) || 40, 1, 200);
      let best = null, bestScore = Infinity;
      for (let t = 0; t < tries; t++) {
        const candidate = Array(data.rows * data.cols).fill('');
        const freeIdx = indexes.filter((i) => !pinnedSet.has(i));
        const freeNames = shuffleInPlace(freeIdx.map((i) => cleanName(data.seats[i])).filter(Boolean));
        freeIdx.forEach((idx, pos) => { candidate[idx] = freeNames[pos] || ''; });
        pinnedSet.forEach((p) => { candidate[p] = cleanName(data.seats[p]); });
        const score = countAvoidViolations(candidate, pairs);
        if (score < bestScore) { bestScore = score; best = candidate; }
        if (score === 0) break;
      }
      return best;
    }
    // all / multi
    const freeIdx = indexes.filter((i) => !pinnedSet.has(i));
    const freeNames = shuffleInPlace(freeIdx.map((i) => cleanName(data.seats[i])).filter(Boolean));
    freeIdx.forEach((idx, pos) => { result[idx] = freeNames[pos] || ''; });
    pinnedSet.forEach((p) => { result[p] = cleanName(data.seats[p]); });
    return result;
  }
  function renderPlanPreview(planSeats, planIndex) {
    const card = document.createElement('div');
    card.className = 'plan-card';
    const title = document.createElement('h3');
    title.textContent = `Phương án ${planIndex + 1}`;
    const grid = document.createElement('div');
    grid.className = 'plan-grid';
    grid.style.gridTemplateColumns = `repeat(${data.cols}, 1fr)`;
    for (let i = 0; i < data.rows * data.cols; i++) {
      const cell = document.createElement('div');
      cell.className = 'plan-cell';
      if (isAisle(i)) { cell.classList.add('aisle'); cell.textContent = '·'; }
      else {
        const name = cleanName(planSeats[i]);
        cell.textContent = name || '—';
        if (!name) cell.classList.add('empty');
        cell.title = name || 'Trống';
      }
      grid.appendChild(cell);
    }
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'button button-primary button-wide';
    btn.textContent = 'Áp dụng phương án này';
    btn.addEventListener('click', () => {
      const seatsCopy = [...planSeats];
      closeRandom();
      transact(`Áp dụng phương án xáo trộn ${planIndex + 1}`, () => { data.seats = seatsCopy; });
    });
    card.append(title, grid, btn);
    return card;
  }
  function openRandom() {
    if (guardEdit()) return;
    if (studentIndexes().length < 2) { showToast('Cần ít nhất 2 học sinh để xáo trộn.'); return; }
    rememberFocus();
    els.avoidPairsInput.value = (data.avoidPairs || []).map((p) => `${p[0]} | ${p[1]}`).join('\n');
    els.plansArea.innerHTML = '';
    els.randomModal.hidden = false;
    setTimeout(() => els.randomMode.focus(), 30);
  }
  function closeRandom(restore = true) { els.randomModal.hidden = true; if (restore) restoreFocus(); }
  function generatePlans() {
    const mode = els.randomMode.value;
    const count = clamp(Number(els.randomPlans.value) || 3, 1, 5);
    const pairs = parseAvoidPairs(els.avoidPairsInput.value);
    if (mode === 'avoid' && !pairs.length) { showToast('Chế độ tránh cặp cần nhập ít nhất một cặp: Tên A | Tên B'); return; }
    // Lưu cặp tránh vào dữ liệu (có history khi áp dụng? lưu ngay + autosave)
    if (pairs.length) { data.avoidPairs = pairs; saveLocalDebounced(); }
    els.plansArea.innerHTML = '';
    const plans = [];
    for (let i = 0; i < count; i++) {
      const plan = buildRandomPlan(mode === 'multi' ? 'all' : mode, pairs, els.keepPinnedCheck.checked);
      if (plan) plans.push(plan);
    }
    if (!plans.length) { showToast('Không tạo được phương án.'); return; }
    plans.forEach((plan, idx) => els.plansArea.appendChild(renderPlanPreview(plan, idx)));
    showToast(`Đã tạo ${plans.length} phương án. Chọn “Áp dụng phương án này” để xác nhận.`);
  }
  function clearAll() {
    if (guardEdit()) return;
    if (!studentIndexes().length) { showToast('Sơ đồ hiện chưa có tên học sinh nào.'); return; }
    askConfirm('Xóa toàn bộ tên?', 'Tất cả tên học sinh sẽ được xóa, nhưng bố cục bàn ghế vẫn được giữ lại. Bạn có thể hoàn tác thao tác này.', 'Xóa toàn bộ').then((ok) => {
      if (!ok) return;
      transact('Xóa toàn bộ tên học sinh', () => { usableIndexes().forEach((i) => { data.seats[i] = ''; }); });
    });
  }

  /* ---------- Confirm dialog + lỗi tải dữ liệu ---------- */
  function askConfirm(title, message, acceptLabel = 'Xác nhận') {
    rememberFocus();
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmAcceptBtn.textContent = acceptLabel;
    els.confirmModal.hidden = false;
    setTimeout(() => els.confirmAcceptBtn.focus(), 30);
    return new Promise((resolve) => { confirmResolver = resolve; });
  }
  function settleConfirm(result) {
    els.confirmModal.hidden = true;
    const resolve = confirmResolver; confirmResolver = null;
    if (resolve) resolve(result);
    restoreFocus();
  }
  function showLoadError() {
    rememberFocus();
    els.loadErrorModal.hidden = false;
    setTimeout(() => els.closeLoadErrorBtn.focus(), 30);
  }
  function closeLoadError(restore = true) { els.loadErrorModal.hidden = true; if (restore) restoreFocus(); }
  function createNewFromMissingFile() {
    closeLoadError(false);
    data = normaliseData(createEmptyLayout());
    sourceFingerprint = null;
    render(); saveLocal();
    showToast('Đã tạo sơ đồ trắng. Hãy nhập danh sách học sinh.');
  }

  /* ---------- Hành động nhanh từ drawer chi tiết ---------- */
  function togglePin(index) {
    if (guardEdit() || index === null) return;
    const name = cleanName(data.seats[index]) || `chỗ ${displaySeatNumber(index)}`;
    const wasPinned = data.pinned.includes(index);
    closeDetail(false);
    transact(wasPinned ? `Bỏ ghim ${name}` : `Ghim cố định ${name}`, () => {
      data.pinned = wasPinned ? data.pinned.filter((p) => p !== index) : [...data.pinned, index];
    });
  }
  function deleteStudentAt(index) {
    if (guardEdit() || index === null) return;
    const name = cleanName(data.seats[index]);
    if (!name) { showToast('Chỗ này đã trống.'); return; }
    closeDetail(false);
    transact(`Xóa học sinh: ${name}`, () => { data.seats[index] = ''; data.pinned = data.pinned.filter((p) => p !== index); });
  }
  function startMoveFromDetail(index) {
    if (guardEdit() || index === null) return;
    closeDetail(false);
    setSelection(index);
    showToast(`Đã chọn ${cleanName(data.seats[index]) || 'chỗ trống'} — hãy chọn chỗ đích để đổi.`);
  }

  /* ---------- Export JSON / CSV / PNG / PDF / In ---------- */
  function downloadBlob(blob, name) {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1200);
  }
  function filename(extension) {
    const clean = (data.title || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'lop';
    return `so-do-lop-${clean}.${extension}`;
  }
  function exportJSON() {
    const output = { ...clone(data), format: 'classroom-layout', exportedAt: new Date().toISOString() };
    downloadBlob(new Blob([JSON.stringify(output, null, 2)], { type: 'application/json;charset=utf-8' }), filename('json'));
    showToast(`Đã xuất JSON. Muốn dùng làm dữ liệu gốc, hãy cập nhật file ${activeSeedFile} trên GitHub.`);
  }
  function csvValue(value) {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }
  function exportCSV() {
    const rows = [['Số chỗ', 'Hàng', 'Cột', 'Vị trí', 'Học sinh']];
    usableIndexes().forEach((index, usablePos) => rows.push([
      usablePos + 1, Math.floor(index / data.cols) + 1, (index % data.cols) + 1, getPosition(index), data.seats[index] || ''
    ]));
    const content = `\uFEFF${rows.map((row) => row.map(csvValue).join(',')).join('\n')}`;
    downloadBlob(new Blob([content], { type: 'text/csv;charset=utf-8' }), filename('csv'));
    showToast('Đã xuất danh sách CSV (có dấu BOM, mở được bằng Excel).');
  }

  function waitForScript(src, test) {
    if (test()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find((item) => item.src === src);
      let script = existing;
      if (existing && !existing.dataset.loading) { existing.remove(); script = null; }
      if (!script) {
        script = Object.assign(document.createElement('script'), { src, async: true });
        script.dataset.loading = '1';
      }
      const timeout = setTimeout(() => { delete script.dataset.loading; reject(new Error('timeout')); }, 12000);
      script.addEventListener('load', () => { clearTimeout(timeout); delete script.dataset.loading; resolve(); }, { once: true });
      script.addEventListener('error', () => { clearTimeout(timeout); delete script.dataset.loading; reject(new Error('network')); }, { once: true });
      if (!script.isConnected) document.head.appendChild(script);
    });
  }
  async function ensureExportLibraries(pdf = false) {
    await waitForScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => Boolean(window.html2canvas));
    if (pdf) await waitForScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => Boolean(window.jspdf?.jsPDF));
  }
  // Kích thước bàn ghế CỐ ĐỊNH cho bản xuất: ảnh/PDF từ điện thoại giống hệt máy tính.
  const EXPORT_SEAT = { min: 92, height: 88, font: 12 };
  function buildExportClone() {
    const { min: seatMin, height: seatHeight, font: seatFont } = EXPORT_SEAT;
    const frame = document.createElement('div');
    frame.className = 'export-frame';
    frame.style.width = `${Math.max(1000, data.cols * seatMin + Math.max(0, data.cols - 1) + 64)}px`;
    frame.style.setProperty('--seat-size', `${seatMin}px`);
    frame.style.setProperty('--seat-height', `${seatHeight}px`);
    frame.style.setProperty('--seat-font', `${seatFont}px`);
    const copy = els.diagramPrint.cloneNode(true);
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
    copy.querySelectorAll('[hidden]').forEach((element) => element.remove());
    copy.querySelectorAll('.seat-edit').forEach((element) => element.remove());
    if (!exportOptions.seatNumbers) copy.querySelectorAll('.seat-number').forEach((element) => element.remove());
    copy.querySelectorAll('.seat').forEach((seat) => seat.classList.remove('selected', 'over', 'dragging'));
    const grid = copy.querySelector('.seat-grid');
    if (grid) { grid.style.setProperty('--seat-min', `${seatMin}px`); grid.style.minWidth = ''; grid.style.width = '100%'; }
    setAisleLabels(copy, exportOptions.aisleLabel);
    applyFrontSection(copy, exportOptions.teacherLabel, exportOptions.doorLabel);
    if (!exportOptions.showFooter) copy.querySelector('.diagram-footer')?.remove();
    frame.appendChild(copy);
    document.body.appendChild(frame);
    return frame;
  }
  async function createCanvas() {
    await ensureExportLibraries(false);
    const frame = buildExportClone();
    try {
      return await window.html2canvas(frame.firstElementChild, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        onclone: (doc) => doc.documentElement.removeAttribute('data-theme')
      });
    } finally { frame.remove(); }
  }
  async function exportPNG() {
    if (isExporting) return;
    isExporting = true;
    showToast('Đang tạo ảnh PNG…');
    try {
      const canvas = await createCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) downloadBlob(blob, filename('png'));
      else {
        const anchor = document.createElement('a');
        anchor.href = canvas.toDataURL('image/png');
        anchor.download = filename('png');
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
      }
      showToast('Đã xuất ảnh PNG chất lượng cao.');
    } catch (error) {
      showToast('Không thể xuất ảnh. Hãy kiểm tra kết nối Internet rồi thử lại.');
    } finally { isExporting = false; }
  }
  async function exportPDF() {
    if (isExporting) return;
    isExporting = true;
    showToast('Đang tạo file PDF…');
    try {
      await ensureExportLibraries(true);
      const canvas = await createCanvas();
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
      const pageW = 297; const pageH = 210; const margin = 7;
      const maxW = pageW - margin * 2; const maxH = pageH - margin * 2;
      let width = maxW; let height = (width * canvas.height) / canvas.width;
      if (height > maxH) { height = maxH; width = (height * canvas.width) / canvas.height; }
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (pageW - width) / 2, (pageH - height) / 2, width, height, undefined, 'FAST');
      pdf.save(filename('pdf'));
      showToast('Đã xuất PDF khổ A4 ngang.');
    } catch (error) {
      showToast('Không thể xuất PDF. Hãy kiểm tra kết nối Internet rồi thử lại.');
    } finally { isExporting = false; }
  }
  const exportKinds = {
    png: { kicker: 'XUẤT ẢNH PNG', accept: 'Tải ảnh PNG', run: exportPNG },
    pdf: { kicker: 'XUẤT FILE PDF', accept: 'Tải PDF A4', run: exportPDF }
  };
  function requestExport(kind) {
    const config = exportKinds[kind];
    if (!config || isExporting) return;
    rememberFocus();
    els.exportKindText.textContent = config.kicker;
    els.exportAcceptBtn.textContent = config.accept;
    els.optSeatNumbers.checked = Boolean(exportOptions.seatNumbers);
    els.optAisleLabel.value = exportOptions.aisleLabel;
    els.optTeacherLabel.value = exportOptions.teacherLabel;
    els.optDoorLabel.value = exportOptions.doorLabel;
    els.optFooter.checked = Boolean(exportOptions.showFooter);
    pendingExport = kind;
    els.exportModal.hidden = false;
    setTimeout(() => els.optAisleLabel.focus(), 20);
  }
  function closeExportModal(restore = true) { els.exportModal.hidden = true; pendingExport = null; if (restore) restoreFocus(); }
  function submitExportOptions() {
    exportOptions = {
      seatNumbers: els.optSeatNumbers.checked,
      aisleLabel: cleanName(els.optAisleLabel.value),
      teacherLabel: cleanName(els.optTeacherLabel.value),
      doorLabel: cleanName(els.optDoorLabel.value),
      showFooter: els.optFooter.checked
    };
    saveExportOptions();
    applyLiveOptions();
    const kind = pendingExport;
    closeExportModal(true);
    if (kind && exportKinds[kind]) exportKinds[kind].run();
  }
  function printDiagram() {
    els.diagramPrint.classList.toggle('show-numbers', Boolean(exportOptions.seatNumbers));
    window.print();
  }

  /* ---------- Import JSON / CSV (kiểm tra + backup + không ghi đè âm thầm) ---------- */
  function parseCsv(text) {
    // Parser CSV nhỏ: hỗ trợ ngoặc kép "" và dòng nhiều ô
    const rows = []; let row = []; let cell = ''; let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false; }
        else cell += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((v) => v !== '')) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell);
    if (row.some((v) => v !== '')) rows.push(row);
    return rows;
  }
  function summarisePayload(payload) {
    const students = usableIndexes(payload).filter((i) => cleanName(payload.seats[i])).length;
    const capacity = usableIndexes(payload).length;
    return `${payload.rows} hàng × ${payload.cols} cột · ${capacity} chỗ học · ${students} học sinh`;
  }
  function validateJsonImport(payload) {
    const issues = [];
    if (!payload || typeof payload !== 'object') return { ok: false, issues: ['File không phải là đối tượng JSON hợp lệ.'] };
    if (!Array.isArray(payload.seats)) return { ok: false, issues: ['Thiếu mảng "seats" — đây không phải file sơ đồ lớp hợp lệ.'] };
    const rows = Number.parseInt(payload.rows, 10), cols = Number.parseInt(payload.cols, 10);
    if (!Number.isInteger(rows) || rows < 1 || rows > 20) issues.push(`"rows" = ${payload.rows ?? 'trống'} không hợp lệ (1–20) → sẽ dùng giá trị mặc định.`);
    if (!Number.isInteger(cols) || cols < 1 || cols > 20) issues.push(`"cols" = ${payload.cols ?? 'trống'} không hợp lệ (1–20) → sẽ dùng giá trị mặc định.`);
    if (Array.isArray(payload.aisleCols)) payload.aisleCols.forEach((c) => { if (!Number.isInteger(Number(c)) || Number(c) < 0 || Number(c) >= (cols || 9)) issues.push(`"aisleCols" có giá trị lạ: ${c} (sẽ bị bỏ qua).`); });
    const seats = payload.seats.filter((s) => String(s ?? '').trim() !== '').length;
    if (!payload.title || !String(payload.title).trim()) issues.push('Thiếu "title" → sẽ dùng tên lớp mặc định.');
    if (Array.isArray(payload.seats) && payload.seats.length > (rows || 6) * (cols || 9)) issues.push(`"seats" có ${payload.seats.length} ô, nhiều hơn bố cục ${(rows || 6) * (cols || 9)} ô → phần thừa bị bỏ qua.`);
    if (!Array.isArray(payload.cellTypes)) issues.push('Không có "cellTypes" (file bản cũ) → mọi ô được coi là bàn học sinh.');
    return { ok: true, issues, summary: summarisePayload(normaliseData(payload)), seats };
  }
  function validateCsvImport(lines) {
    // Hỗ trợ 2 định dạng: có header (Hàng, Cột, Học sinh) hoặc chỉ 1 cột tên
    const issues = [];
    const errors = [];
    if (!lines.length) return { ok: false, issues: ['File CSV trống.'], errors };
    // So sánh header bỏ qua dấu (Học sinh ≈ Hoc sinh) để nhận nhiều kiểu CSV
    const NAME_KEYS = ['hoc sinh', 'ho va ten', 'ho ten', 'ten', 'name'];
    const header = lines[0].map((h) => foldVietnamese(cleanName(h)));
    const hasHeader = header.some((h) => NAME_KEYS.includes(h));
    const rowColIdx = hasHeader ? { row: header.findIndex((h) => h === 'hang' || h === 'row'), col: header.findIndex((h) => h === 'cot' || h === 'col'), name: header.findIndex((h) => NAME_KEYS.includes(h)) } : null;
    const dataRows = hasHeader ? lines.slice(1) : lines;
    const names = [];
    dataRows.forEach((cells, i) => {
      const lineNo = hasHeader ? i + 2 : i + 1;
      if (rowColIdx && rowColIdx.name >= 0 && (rowColIdx.row >= 0 || rowColIdx.col >= 0)) {
        const r = Number.parseInt(cells[rowColIdx.row], 10);
        const c = Number.parseInt(cells[rowColIdx.col], 10);
        const name = cleanName(cells[rowColIdx.name]);
        if (!name) return; // dòng trống bỏ qua
        if (rowColIdx.row >= 0 && (!Number.isInteger(r) || r < 1 || r > 20)) { errors.push(`Dòng ${lineNo}: số hàng "${cells[rowColIdx.row]}" không hợp lệ.`); return; }
        if (rowColIdx.col >= 0 && (!Number.isInteger(c) || c < 1 || c > 20)) { errors.push(`Dòng ${lineNo}: số cột "${cells[rowColIdx.col]}" không hợp lệ.`); return; }
        if (rowColIdx.row >= 0 && r > data.rows) { errors.push(`Dòng ${lineNo}: hàng ${r} vượt ngoài sơ đồ hiện tại (${data.rows} hàng).`); return; }
        if (rowColIdx.col >= 0 && c > data.cols) { errors.push(`Dòng ${lineNo}: cột ${c} vượt ngoài sơ đồ hiện tại (${data.cols} cột).`); return; }
        names.push({ name, row: rowColIdx.row >= 0 ? r : null, col: rowColIdx.col >= 0 ? c : null, lineNo });
      } else {
        // Chỉ có cột tên (hoặc cột tên ở cuối): lấy cột tên nếu biết vị trí, không thì lấy ô cuối
        const nameCell = hasHeader && rowColIdx?.name >= 0 ? cells[rowColIdx.name] : (cells[cells.length - 1] || cells[0]);
        const name = cleanName(nameCell || '');
        if (!name) return;
        names.push({ name, row: null, col: null, lineNo });
      }
    });
    if (!names.length) { issues.push('Không đọc được tên học sinh nào từ CSV.'); return { ok: false, issues, errors }; }
    return { ok: errors.length === 0, issues, errors, names };
  }
  function buildCsvPayload(names) {
    // Đặt tên theo (hàng, cột) nếu có, phần còn lại xếp vào chỗ trống theo thứ tự
    const payload = clone(data);
    payload.seats = Array(payload.rows * payload.cols).fill('');
    usableIndexes(payload).forEach((i) => { payload.seats[i] = ''; });
    const located = names.filter((n) => n.row !== null || n.col !== null);
    const loose = names.filter((n) => n.row === null && n.col === null);
    const taken = new Set();
    located.forEach((n) => {
      if (n.row === null || n.col === null) { loose.push(n); return; }
      const idx = (n.row - 1) * data.cols + (n.col - 1);
      if (idx >= 0 && idx < payload.seats.length && !isAisle(idx, payload) && cellTypeOf(idx, payload) === 'desk') { payload.seats[idx] = n.name; taken.add(idx); }
      else loose.push(n);
    });
    const free = usableIndexes(payload).filter((i) => !taken.has(i) && !cleanName(payload.seats[i]));
    loose.forEach((n, pos) => { if (free[pos] !== undefined) payload.seats[free[pos]] = n.name; });
    return payload;
  }
  function renderImportReport(summary, issues, errors) {
    const parts = [];
    if (summary) parts.push(`<p class="import-summary">✓ ${summary}</p>`);
    if (issues.length) parts.push(`<ul class="import-issues">${issues.map((t) => `<li>ℹ ${t}</li>`).join('')}</ul>`);
    if (errors.length) parts.push(`<ul class="import-errors">${errors.map((t) => `<li>✗ ${t}</li>`).join('')}</ul>`);
    els.importReport.innerHTML = parts.join('') || '<p class="import-summary">Đang chờ file…</p>';
  }
  function openImportModal() {
    if (guardEdit()) return;
    rememberFocus();
    pendingImport = null;
    els.applyImportBtn.disabled = true;
    renderImportReport('', [], []);
    els.importModal.hidden = false;
    setTimeout(() => els.pickJsonBtn.focus(), 30);
  }
  function closeImportModal(restore = true) { els.importModal.hidden = true; pendingImport = null; if (restore) restoreFocus(); }
  async function readJsonFile(file) {
    if (!file) return;
    if (els.importModal.hidden) { rememberFocus(); els.importModal.hidden = false; }
    try {
      const payload = JSON.parse(await file.text());
      const check = validateJsonImport(payload);
      if (!check.ok) {
        pendingImport = null; els.applyImportBtn.disabled = true;
        renderImportReport('', check.issues.length ? check.issues : ['File JSON không hợp lệ.'], []);
        return;
      }
      pendingImport = { kind: 'json', payload: normaliseData(payload), fileLabel: file.name };
      els.applyImportBtn.disabled = false;
      renderImportReport(check.summary, check.issues, []);
    } catch (error) {
      pendingImport = null; els.applyImportBtn.disabled = true;
      renderImportReport('', [], ['File không đọc được: JSON lỗi cú pháp.']);
    } finally { els.jsonFile.value = ''; }
  }
  async function readCsvFile(file) {
    if (!file) return;
    if (els.importModal.hidden) { rememberFocus(); els.importModal.hidden = false; }
    try {
      const text = await file.text();
      const check = validateCsvImport(parseCsv(text.replace(/^\uFEFF/, '')));
      if (!check.ok) {
        pendingImport = null; els.applyImportBtn.disabled = true;
        renderImportReport('', check.issues, check.errors.length ? check.errors : ['CSV không có cột tên học sinh hợp lệ.']);
        return;
      }
      pendingImport = { kind: 'csv', payload: buildCsvPayload(check.names), fileLabel: file.name, errors: check.errors };
      els.applyImportBtn.disabled = false;
      renderImportReport(`Sẽ nhập ${check.names.length} học sinh vào sơ đồ hiện tại.`, check.issues, check.errors);
    } catch (error) {
      pendingImport = null; els.applyImportBtn.disabled = true;
      renderImportReport('', [], ['Không đọc được file CSV.']);
    } finally { els.csvFile.value = ''; }
  }
  function applyImport() {
    if (!pendingImport || guardEdit()) return;
    saveBackup('import');
    const payload = pendingImport.payload;
    const label = pendingImport.kind === 'csv' ? `Nhập CSV: ${pendingImport.fileLabel}` : `Nhập JSON: ${pendingImport.fileLabel}`;
    closeImportModal(false);
    transact(label, () => { data = payload; });
    sourceFingerprint = null;
    saveLocal();
  }
  function restoreBackup() {
    const backup = readBackup();
    if (!backup) { showToast('Chưa có bản sao lưu nào trong máy này.'); return; }
    const when = new Date(backup.savedAt).toLocaleString('vi');
    askConfirm('Khôi phục bản sao lưu?', `Bản sao lưu gần nhất (${when}) sẽ thay thế sơ đồ hiện tại. Có thể hoàn tác ngay sau khi khôi phục.`, 'Khôi phục').then((ok) => {
      if (!ok) return;
      transact('Khôi phục bản sao lưu trước khi nhập', () => { data = normaliseData(backup.data); });
      sourceFingerprint = null;
      saveLocal();
    });
  }

  /* ---------- Chia sẻ / QR / Chế độ chỉ xem ---------- */
  const VIEW_HASH_PREFIX = '#v=';
  function encodeSharePayload(subject = data) {
    try {
      const json = JSON.stringify(subject);
      return btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
  }
  function decodeSharePayload(encoded) {
    try {
      const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      return normaliseData(JSON.parse(new TextDecoder().decode(bytes)));
    } catch (e) { return null; }
  }
  function buildShareUrl() {
    const base = `${location.origin}${location.pathname}`;
    const encoded = encodeSharePayload();
    return encoded ? `${base}${VIEW_HASH_PREFIX}${encoded}` : base;
  }
  function setViewOnly(on, silent = false) {
    viewOnly = on;
    document.body.classList.toggle('view-only', on);
    if (els.viewOnlyBadge) els.viewOnlyBadge.hidden = !on;
    els.grid.querySelectorAll('.seat').forEach((el) => { el.draggable = !on && cellTypeOf(Number(el.dataset.index)) === 'desk'; });
    if (!on) { ui.selected = null; }
    renderSelection();
    if (!silent) showToast(on ? 'Đã bật chế độ chỉ xem (người xem không sửa được dữ liệu).' : 'Đã tắt chế độ chỉ xem — bạn có thể chỉnh sửa lại.');
  }
  function openShare() {
    rememberFocus();
    els.shareUrl.value = buildShareUrl();
    // QR: dùng dịch vụ tạo ảnh QR; nếu offline sẽ ẩn QR và giữ liên kết để copy
    els.qrImg.hidden = false;
    els.qrImg.onerror = () => { els.qrImg.hidden = true; };
    els.qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=1&data=${encodeURIComponent(els.shareUrl.value)}`;
    els.shareModal.hidden = false;
    setTimeout(() => els.copyShareBtn.focus(), 30);
  }
  function closeShare(restore = true) { els.shareModal.hidden = true; if (restore) restoreFocus(); }
  async function copyShareUrl() {
    const value = els.shareUrl.value;
    try { await navigator.clipboard.writeText(value); showToast('Đã copy liên kết sơ đồ.'); }
    catch (e) {
      els.shareUrl.select();
      try { document.execCommand('copy'); showToast('Đã copy liên kết sơ đồ.'); }
      catch (e2) { showToast('Không copy được — hãy chọn tay và Ctrl+C.'); }
    }
  }
  function openHistoryModal() {
    rememberFocus();
    renderHistory();
    els.historyModal.hidden = false;
    setTimeout(() => els.historyUndoBtn.focus(), 30);
  }
  function closeHistoryModal(restore = true) { els.historyModal.hidden = true; if (restore) restoreFocus(); }

  /* ---------- PWA: service worker + cài đặt ---------- */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return; // file:// thì bỏ qua
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* Pages cũ hoặc offline: bỏ qua */ });
    });
  }
  function setupInstallBanner() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstall = event;
      if (!sessionStorage.getItem('install-dismissed')) els.installBanner.hidden = false;
    });
    els.installBtn.addEventListener('click', async () => {
      els.installBanner.hidden = true;
      if (!deferredInstall) return;
      deferredInstall.prompt();
      await deferredInstall.userChoice;
      deferredInstall = null;
    });
    els.dismissInstallBtn.addEventListener('click', () => {
      els.installBanner.hidden = true;
      try { sessionStorage.setItem('install-dismissed', '1'); } catch (e) { /* bỏ qua */ }
    });
  }

  /* ---------- Toàn màn hình + điều hướng bàn phím trên sơ đồ ---------- */
  function toggleFullscreen() {
    const full = els.workspace.classList.toggle('fullscreen-board');
    document.body.style.overflow = full ? 'hidden' : '';
    els.fullscreenBtn.title = full ? 'Thoát toàn màn hình (Esc)' : 'Toàn màn hình';
    els.fullscreenBtn.setAttribute('aria-label', els.fullscreenBtn.title);
    els.fullscreenBtn.setAttribute('aria-pressed', String(full));
    if (els.fullscreenIcon) {
      els.fullscreenIcon.innerHTML = full
        ? '<path d="M8 3v5H3M16 3v5h5M21 16h-5v5M3 16h5v5"/>'
        : '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/>';
    }
    applyZoomStyles();
    if (full) els.workspace.scrollTop = 0;
  }
  // Di chuyển focus giữa các ô bằng phím mũi tên (bỏ qua ô lối đi)
  function moveGridFocus(fromIndex, key) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -data.cols, ArrowDown: data.cols }[key];
    if (!step) return null;
    let next = fromIndex + step;
    while (next >= 0 && next < data.rows * data.cols && isAisle(next)) next += step;
    if (next < 0 || next >= data.rows * data.cols) return null;
    const target = els.grid.querySelector(`[data-index="${next}"]`);
    if (target) target.focus({ preventScroll: false });
    return next;
  }
  // Event delegation: 1 bộ listener cho cả lưới (nhẹ, tốt cho 50–100 học sinh)
  function bindGridEvents() {
    const seatFrom = (event) => {
      const seat = event.target.closest('.seat');
      return seat && els.grid.contains(seat) ? { seat, index: Number(seat.dataset.index) } : null;
    };
    els.grid.addEventListener('click', (event) => {
      const hit = seatFrom(event);
      if (!hit) return;
      if (event.target.closest('.seat-edit')) { event.stopPropagation(); openEdit(hit.index); return; }
      if (suppressSeatClick) return;
      handleSeatSelection(hit.index);
    });
    els.grid.addEventListener('dblclick', (event) => {
      const hit = seatFrom(event);
      if (!hit || guardEdit()) return;
      openEdit(hit.index);
    });
    els.grid.addEventListener('keydown', (event) => {
      const hit = seatFrom(event);
      if (!hit || event.target !== hit.seat) return;
      if (event.key === 'Enter') { event.preventDefault(); openEdit(hit.index); }
      else if (event.key === ' ') { event.preventDefault(); handleSeatSelection(hit.index); }
      else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        moveGridFocus(hit.index, event.key);
      }
    });
    els.grid.addEventListener('dragstart', (event) => {
      const hit = seatFrom(event);
      if (!hit || guardEdit() || cellTypeOf(hit.index) !== 'desk') { event.preventDefault(); return; }
      draggedIndex = hit.index;
      hit.seat.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(hit.index));
    });
    els.grid.addEventListener('dragend', () => {
      draggedIndex = null;
      suppressSeatClick = true;
      setTimeout(() => { suppressSeatClick = false; }, 60);
      els.grid.querySelectorAll('.seat').forEach((item) => item.classList.remove('dragging', 'over'));
    });
    els.grid.addEventListener('dragover', (event) => {
      const hit = seatFrom(event);
      if (!hit) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (draggedIndex !== null && draggedIndex !== hit.index) hit.seat.classList.add('over');
    });
    els.grid.addEventListener('dragleave', (event) => {
      const hit = seatFrom(event);
      if (hit && !hit.seat.contains(event.relatedTarget)) hit.seat.classList.remove('over');
    });
    els.grid.addEventListener('drop', (event) => {
      const hit = seatFrom(event);
      if (!hit) return;
      event.preventDefault();
      hit.seat.classList.remove('over');
      const from = draggedIndex;
      if (from === null || from === hit.index || isAisle(from) || isAisle(hit.index) || cellTypeOf(hit.index) !== 'desk') return;
      transact(cleanName(data.seats[from]) && cleanName(data.seats[hit.index])
        ? `Kéo ${cleanName(data.seats[from])} ↔ ${cleanName(data.seats[hit.index])}`
        : 'Kéo thả đổi chỗ', () => {
        [data.seats[from], data.seats[hit.index]] = [data.seats[hit.index], data.seats[from]];
      });
    });
  }

  /* ---------- Cuộn tới nhanh cho chip thanh công cụ ---------- */
  function scrollToControl(target, focusEl) {
    const node = typeof target === 'string' ? $(target) : target;
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusTarget = typeof focusEl === 'string' ? $(focusEl) : focusEl;
    if (focusTarget) setTimeout(() => focusTarget.focus({ preventScroll: true }), 350);
  }

  /* ---------- Dựng lại dữ liệu mẫu từ file seed ---------- */
  async function fetchSeed() {
    let payload = null;
    for (const file of ['./latest.json', './lastest.json']) {
      try {
        const response = await fetch(file, { cache: 'no-store' });
        if (!response.ok) continue;
        const parsed = await response.json();
        if (parsed && Array.isArray(parsed.seats)) { payload = parsed; activeSeedFile = file.replace(/^\.\/$/, ''); break; }
      } catch (error) { /* thử tên tiếp theo */ }
    }
    if (!payload) throw new Error('Seed not found');
    return normaliseData(payload);
  }
  async function reloadSeed(ask = true) {
    if (guardEdit()) return;
    if (ask && !(await askConfirm('Khôi phục bản mẫu?', `Sơ đồ hiện tại sẽ được thay bằng dữ liệu trong file ${activeSeedFile}. Bản sao lưu tự động vẫn còn trong máy.`, 'Tải bản mẫu'))) return;
    try {
      const seed = await fetchSeed();
      pushHistory('Khôi phục bản mẫu');
      data = seed;
      sourceFingerprint = fingerprint(seed);
      ui.selected = null;
      render();
      saveLocal();
      showToast(`Đã tải dữ liệu từ ${activeSeedFile}.`);
    } catch (error) { showLoadError(); }
  }

  /* ---------- Gắn toàn bộ sự kiện ---------- */
  function bindEvents() {
    // Giao diện sáng/tối
    els.themeToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      const open = els.themeMenu.hidden;
      els.themeMenu.hidden = !open;
      els.themeToggle.setAttribute('aria-expanded', String(open));
    });
    els.themeMenu.addEventListener('click', (event) => {
      const choice = event.target.closest('[data-theme-choice]');
      if (!choice) return;
      applyTheme(choice.dataset.themeChoice, true);
      closeThemeMenu();
    });
    document.addEventListener('click', (event) => { if (!event.target.closest('.theme-picker')) closeThemeMenu(); });

    // Lỗi tải dữ liệu
    els.closeLoadErrorBtn.addEventListener('click', () => closeLoadError(true));
    els.createNewFromErrorBtn.addEventListener('click', createNewFromMissingFile);
    els.loadErrorModal.addEventListener('click', (event) => { if (event.target === els.loadErrorModal) closeLoadError(true); });

    // Xuất PNG/PDF (modal tùy chọn)
    els.closeExportBtn.addEventListener('click', () => closeExportModal(true));
    els.cancelExportBtn.addEventListener('click', () => closeExportModal(true));
    els.exportForm.addEventListener('submit', (event) => { event.preventDefault(); submitExportOptions(); });
    els.exportModal.addEventListener('click', (event) => { if (event.target === els.exportModal) closeExportModal(true); });

    // Nút chính
    $('#addStudentTopBtn').addEventListener('click', addStudent);
    $('#addStudentRosterBtn').addEventListener('click', addStudent);
    $('#shuffleBtn').addEventListener('click', openRandom);
    $('#clearBtn').addEventListener('click', clearAll);
    $('#resetBtn').addEventListener('click', () => reloadSeed(true));
    $('#loadSeedBtn').addEventListener('click', () => reloadSeed(true));
    $('#applyLayoutBtn').addEventListener('click', applyLayout);
    $('#applyCellTypeBtn').addEventListener('click', applyCellType);
    $('#importBtn').addEventListener('click', openImportModal);
    $('#exportJsonBtn').addEventListener('click', exportJSON);
    $('#exportCsvBtn').addEventListener('click', exportCSV);
    $('#exportPngBtn').addEventListener('click', () => requestExport('png'));
    $('#exportPdfBtn').addEventListener('click', () => requestExport('pdf'));
    $('#printBtn').addEventListener('click', printDiagram);
    $('#chipPrintBtn').addEventListener('click', printDiagram);
    $('#historyBtn').addEventListener('click', openHistoryModal);
    $('#shareBtn').addEventListener('click', openShare);
    els.undoBtn.addEventListener('click', undo);
    els.redoBtn.addEventListener('click', redo);
    els.fullscreenBtn.addEventListener('click', toggleFullscreen);
    $('#cancelSelectionBtn').addEventListener('click', () => setSelection(null));

    // Nhóm chip thanh công cụ
    $('#chipLayoutBtn').addEventListener('click', () => scrollToControl('#layoutHeading', '#rowsInput'));
    $('#chipCellTypeBtn').addEventListener('click', () => scrollToControl('#cellTypeSelect', '#cellTypeSelect'));
    $('#chipRosterBtn').addEventListener('click', () => scrollToControl('#searchInput', '#searchInput'));
    $('#chipAddBtn').addEventListener('click', addStudent);
    $('#chipUndoBtn').addEventListener('click', undo);
    $('#chipRedoBtn').addEventListener('click', redo);
    $('#chipShuffleBtn').addEventListener('click', openRandom);
    $('#chipImportBtn').addEventListener('click', openImportModal);
    $('#chipExportBtn').addEventListener('click', () => scrollToControl('#exportJsonBtn', '#exportJsonBtn'));
    $('#chipThemeBtn').addEventListener('click', (event) => { event.stopPropagation(); const open = els.themeMenu.hidden; els.themeMenu.hidden = !open; els.themeToggle.setAttribute('aria-expanded', String(open)); });
    $('#chipViewBtn').addEventListener('click', openShare);

    // Thanh điều hướng mobile
    $('#mobileAddBtn').addEventListener('click', addStudent);
    $('#mobileShuffleBtn').addEventListener('click', openRandom);
    $('#mobileExportBtn').addEventListener('click', exportJSON);
    $('#mobileMoreBtn').addEventListener('click', () => scrollToControl('#layoutCard', null));

    // In: đảm bảo số thứ tự theo tùy chọn xuất
    window.addEventListener('beforeprint', () => { els.diagramPrint.classList.toggle('show-numbers', Boolean(exportOptions.seatNumbers)); });
    window.addEventListener('afterprint', () => { els.diagramPrint.classList.remove('show-numbers'); });

    // Nhập file
    els.jsonFile.addEventListener('change', (event) => readJsonFile(event.target.files[0]));
    els.csvFile.addEventListener('change', (event) => readCsvFile(event.target.files[0]));
    $('#pickJsonBtn').addEventListener('click', () => els.jsonFile.click());
    $('#pickCsvBtn').addEventListener('click', () => els.csvFile.click());
    $('#restoreBackupBtn').addEventListener('click', restoreBackup);
    els.applyImportBtn.addEventListener('click', applyImport);
    $('#closeImportBtn').addEventListener('click', () => closeImportModal(true));
    $('#cancelImportBtn').addEventListener('click', () => closeImportModal(true));
    els.importModal.addEventListener('click', (event) => { if (event.target === els.importModal) closeImportModal(true); });

    // Smart Randomize
    $('#generatePlansBtn').addEventListener('click', generatePlans);
    $('#closeRandomBtn').addEventListener('click', () => closeRandom(true));
    $('#cancelRandomBtn').addEventListener('click', () => closeRandom(true));
    els.randomModal.addEventListener('click', (event) => { if (event.target === els.randomModal) closeRandom(true); });

    // Chia sẻ / QR / chỉ xem
    $('#closeShareBtn').addEventListener('click', () => closeShare(true));
    $('#closeShareOkBtn').addEventListener('click', () => closeShare(true));
    els.copyShareBtn.addEventListener('click', copyShareUrl);
    $('#toggleViewBtn').addEventListener('click', () => setViewOnly(!viewOnly));
    els.shareModal.addEventListener('click', (event) => { if (event.target === els.shareModal) closeShare(true); });

    // Lịch sử
    $('#closeHistoryBtn').addEventListener('click', () => closeHistoryModal(true));
    $('#closeHistoryOkBtn').addEventListener('click', () => closeHistoryModal(true));
    els.historyUndoBtn.addEventListener('click', undo);
    els.historyRedoBtn.addEventListener('click', redo);
    els.historyModal.addEventListener('click', (event) => { if (event.target === els.historyModal) closeHistoryModal(true); });

    // Drawer chi tiết học sinh
    $('#closeDetailBtn').addEventListener('click', () => closeDetail(true));
    $('#detailEditBtn').addEventListener('click', () => { const i = detailIndex; closeDetail(false); if (i !== null) openEdit(i); });
    $('#detailPinBtn').addEventListener('click', () => togglePin(detailIndex));
    $('#detailMoveBtn').addEventListener('click', () => startMoveFromDetail(detailIndex));
    $('#detailDeleteBtn').addEventListener('click', () => deleteStudentAt(detailIndex));
    els.detailDrawer.addEventListener('click', (event) => { if (event.target === els.detailDrawer) closeDetail(true); });

    // Sửa học sinh
    els.editForm.addEventListener('submit', (event) => { event.preventDefault(); saveEdit(); });
    els.editName.addEventListener('input', updateEditDuplicateWarn);
    $('#closeEditBtn').addEventListener('click', () => closeEdit(true));
    $('#cancelEditBtn').addEventListener('click', () => closeEdit(true));
    els.deleteSeatBtn.addEventListener('click', () => { if (editingIndex === null) return; els.editName.value = ''; saveEdit(); });
    els.editModal.addEventListener('click', (event) => { if (event.target === els.editModal) closeEdit(true); });

    // Xác nhận
    els.confirmAcceptBtn.addEventListener('click', () => settleConfirm(true));
    els.confirmCancelBtn.addEventListener('click', () => settleConfirm(false));
    els.confirmModal.addEventListener('click', (event) => { if (event.target === els.confirmModal) settleConfirm(false); });

    // Tên lớp (đưa vào lịch sử có nhãn)
    els.className.addEventListener('focus', () => { titleBeforeEdit = data.title; });
    els.className.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); els.className.blur(); } });
    els.className.addEventListener('change', () => {
      const next = safeTitle(els.className.value);
      if (next !== data.title) transact(`Đổi tên lớp: ${data.title} → ${next}`, () => { data.title = next; });
      els.className.value = data.title;
      titleBeforeEdit = data.title;
    });

    // Tìm kiếm / lọc / zoom
    $('#editClassBtn').addEventListener('click', () => { els.className.focus(); els.className.select(); });

    els.searchInput.addEventListener('input', () => { ui.search = els.searchInput.value; renderRoster(); });
    els.clearSearchBtn.addEventListener('click', () => { ui.search = ''; els.searchInput.value = ''; renderRoster(); els.searchInput.focus(); });
    els.rosterFilter.addEventListener('change', () => { ui.filter = els.rosterFilter.value; renderRoster(); });
    els.zoomRange.addEventListener('input', () => { ui.zoom = Number(els.zoomRange.value); applyZoomStyles(); saveLocalDebounced(); });
    if (els.deskSizeInput) els.deskSizeInput.addEventListener('input', () => { if (els.deskSizeLabel) els.deskSizeLabel.textContent = `${clamp(Number(els.deskSizeInput.value) || 92, 64, 132)}px`; });
    window.addEventListener('resize', applyZoomStyles, { passive: true });

    // Sự kiện lưới (delegation)
    bindGridEvents();

    // Chặn phím Tab thoát khỏi modal (focus trap)
    document.addEventListener('keydown', (event) => {
      const modal = [els.editModal, els.confirmModal, els.loadErrorModal, els.exportModal, els.randomModal, els.importModal, els.shareModal, els.historyModal].find((m) => !m.hidden);
      if (modal) trapTab(modal, event);
    });

    // Phím tắt toàn cục
    window.addEventListener('keydown', (event) => {
      const meta = event.ctrlKey || event.metaKey;
      const isEditable = event.target instanceof Element && Boolean(event.target.closest('input, textarea, select, [contenteditable="true"]'));
      const anyModalOpen = [els.editModal, els.confirmModal, els.loadErrorModal, els.exportModal, els.randomModal, els.importModal, els.shareModal, els.historyModal].some((m) => !m.hidden);
      if (!isEditable && !anyModalOpen && meta && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
      }
      if (!isEditable && !anyModalOpen && meta && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
      if (event.key === 'Escape') {
        if (!els.editModal.hidden) closeEdit(true);
        else if (!els.confirmModal.hidden) settleConfirm(false);
        else if (!els.loadErrorModal.hidden) closeLoadError(true);
        else if (!els.exportModal.hidden) closeExportModal(true);
        else if (!els.randomModal.hidden) closeRandom(true);
        else if (!els.importModal.hidden) closeImportModal(true);
        else if (!els.shareModal.hidden) closeShare(true);
        else if (!els.historyModal.hidden) closeHistoryModal(true);
        else if (!els.detailDrawer.hidden) closeDetail(true);
        else if (!els.themeMenu.hidden) closeThemeMenu();
        else if (els.workspace.classList.contains('fullscreen-board')) toggleFullscreen();
        else if (ui.selected !== null) setSelection(null);
      }
    });

    setupInstallBanner();
  }

  /* ---------- Khởi động ---------- */
  async function bootstrap() {
    bindEvents();
    // Link chia sẻ chỉ xem: #v=<payload>
    const hash = location.hash || '';
    if (hash.startsWith(VIEW_HASH_PREFIX)) {
      const decoded = decodeSharePayload(hash.slice(VIEW_HASH_PREFIX.length));
      if (decoded) {
        data = decoded;
        setViewOnly(true, true);
        applyTheme('light');
        render();
        showToast('Bạn đang mở sơ đồ ở chế độ chỉ xem.');
        registerServiceWorker();
        return;
      }
      history.replaceState(null, '', location.pathname); // hash lỗi → về trang thường
    }
    const local = readLocal();
    if (local?.ui) {
      ui.zoom = clamp(Number(local.ui.zoom) || 92, 64, 132);
      ui.theme = local.ui.theme === 'dark' ? 'dark' : 'light';
    }
    let initialLoadFailed = false;
    try {
      const seed = await fetchSeed();
      const remoteFingerprint = fingerprint(seed);
      if (local && (!local.sourceFingerprint || local.sourceFingerprint === remoteFingerprint)) {
        data = normaliseData(local.data);
        sourceFingerprint = local.sourceFingerprint || null;
      } else {
        data = seed;
        sourceFingerprint = remoteFingerprint;
        saveLocal();
      }
    } catch (error) {
      initialLoadFailed = true;
      if (local) {
        data = normaliseData(local.data);
        sourceFingerprint = local.sourceFingerprint || null;
      } else {
        data = normaliseData(createEmptyLayout());
      }
    }
    applyTheme(ui.theme);
    render();
    if (initialLoadFailed) showLoadError();
    registerServiceWorker();
  }
  bootstrap();
})();
