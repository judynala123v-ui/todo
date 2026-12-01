// =========================================================
// 할일 관리 앱 — script.js (동작)
// 최최종 버전 20261130
// - 할일 추가·수정·삭제·완료, 목록/달력 보기, 별표, 화면 설정(테마·모드)
// - 할일과 설정은 브라우저의 localStorage에 저장돼요.
// - 새 할일을 추가하면 Firebase Realtime Database의 'todos' 목록에도 저장돼요.
// - 완료 체크를 켜고 끄면 Firebase의 complete 값(true/false)도 함께 바뀌어요.
// =========================================================
{
  // ---------- 날짜 도우미 ----------
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const today = () => ymd(new Date());
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const pretty = s => { const [y, m, d] = s.split('-').map(Number); const w = new Date(y, m - 1, d).getDay(); return m + '월 ' + d + '일 (' + WEEK[w] + ')'; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Firebase 연결 ----------
  const firebaseConfig = {
    apiKey: "AIzaSyAwieDsgJJZqflpWtOT1BMqEFtcCNfKaSI",
    authDomain: "todo-85e2f.firebaseapp.com",
    databaseURL: "https://todo-85e2f-default-rtdb.firebaseio.com",
    projectId: "todo-85e2f",
    storageBucket: "todo-85e2f.firebasestorage.app",
    messagingSenderId: "331893034084",
    appId: "1:331893034084:web:4f7ba7c71b586e59cd2371"
  };
  let todosRef = null; // Firebase의 'todos' 목록 위치
  try {
    if (window.firebase) {
      firebase.initializeApp(firebaseConfig);
      todosRef = firebase.database().ref('todos');
    } else {
      console.warn('Firebase 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
  } catch (e) { console.warn('Firebase 연결 실패:', e); }

  // 새 할일을 Firebase 목록에 추가 (push: 고유 번호(key)를 붙여 목록 끝에 저장)
  // 받은 key를 할일에 fbKey로 적어 두면, 나중에 완료 여부를 같은 항목에 반영할 수 있어요.
  const saveToFirebase = t => {
    if (!todosRef) { showToast('Firebase에 연결되지 않아 이 기기에만 저장했어요.'); return; }
    const ref = todosRef.push({ title: t.title, details: t.detail, date: t.date, complete: !!t.done });
    t.fbKey = ref.key;
    ref.then(() => showToast('Firebase에 저장했어요.'))
      .catch(err => {
        console.warn('Firebase 저장 실패:', err);
        delete t.fbKey; save(); // 저장 안 된 항목이라 Firebase 번호를 지움
        showToast('Firebase 저장에 실패했어요. 이 기기에는 저장됐어요.');
      });
  };
  // 완료 체크를 바꾸면 Firebase의 complete 값도 바꾸기
  const completeFail = err => { console.warn('Firebase 완료 표시 실패:', err); showToast('Firebase에 완료 표시를 반영하지 못했어요.'); };
  const syncComplete = t => {
    if (!todosRef) return;
    if (t.fbKey) { todosRef.child(t.fbKey).update({ complete: !!t.done }).catch(completeFail); return; }
    // 짝(fbKey)이 없는 예전 할일: Firebase에서 제목·상세 내용·날짜가 같은 항목을 찾아 짝지은 뒤 반영
    todosRef.once('value').then(snap => {
      const used = new Set(todos.map(x => x.fbKey).filter(Boolean)); // 이미 다른 할일과 짝인 항목은 제외
      let found = null;
      snap.forEach(ch => {
        const v = ch.val() || {};
        if (!found && !used.has(ch.key) && v.title === t.title && v.date === t.date && (v.details || '') === (t.detail || '')) found = ch.key;
      });
      if (!found) return; // Firebase에 같은 할일이 없으면 건너뜀
      t.fbKey = found; save();
      return todosRef.child(found).update({ complete: !!t.done });
    }).catch(completeFail);
  };

  // ---------- 저장 (브라우저에 보관) ----------
  const KEY = 'todo-app-v1';
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(todos)); } catch (e) {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const saved = load();
  let todos = saved || [];
  const el = id => document.getElementById(id);

  // ================= 화면 설정 (테마 색상 · 라이트/다크) =================
  const THEMES = [
    // hex: 메인 컬러 / sel: 연한 배경 / tint: 강조색
    { id: 'default',  name: '페리윙클 블루', hex: '#7889d9', sel: '#e9ecfa', tint: '#dcdffc' },
    { id: 'pink',     name: '로즈 핑크',   hex: '#db829f', sel: '#f9eaf0', tint: '#f3d6e2' },
    { id: 'lavender', name: '라벤더',     hex: '#9a83d0', sel: '#f0ebf9', tint: '#e3d9f4' },
    { id: 'sky',      name: '스카이 블루', hex: '#65a6d4', sel: '#e8f2fa', tint: '#d3e7f6' },
    { id: 'mint',     name: '민트',       hex: '#63af9e', sel: '#e7f4f0', tint: '#d1ebe3' },
    { id: 'beige',    name: '베이지',     hex: '#b8956c', sel: '#f5efe7', tint: '#ede0d0' },
    { id: 'peach',    name: '피치',       hex: '#df957d', sel: '#faeee9', tint: '#f5dcd2' },
    { id: 'yellow',   name: '옐로우',     hex: '#c9a13e', sel: '#f8f2df', tint: '#f0e5bd' }
  ];
  const DEFAULTS = { mode: 'light', theme: 'default', custom: '#f6b3c8' };
  // CSS의 배경·카드·영역 색과 같은 값 (글자 대비 계산에 사용)
  const MODE_BG = { light: { bg: '#f6f7fb', surface: '#ffffff', panel: '#f0f1f7' }, dark: { bg: '#1d1e29', surface: '#262839', panel: '#2b2d3f' } };
  const DARK_TEXT = '#262a3d';

  // --- 색 계산 도우미 ---
  const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgbToHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const luminance = h => { const c = hexToRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (a, b, t) => { const p = hexToRgb(a), q = hexToRgb(b); return rgbToHex(p.map((v, i) => v + (q[i] - v) * t)); }; // t: b 쪽으로 섞는 비율
  const rgbToHsl = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
  };
  const hslToHex = (h, s, l) => {
    const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return rgbToHex([f(0), f(8), f(4)]);
  };
  // 포인트 색 위에 올릴 글자색: 흰색과 진한 갈색 중 더 잘 보이는 쪽
  const onColor = h => contrast(h, '#ffffff') >= contrast(h, DARK_TEXT) ? '#ffffff' : DARK_TEXT;
  // 체크 표시처럼 작은 그림: 흰색이 충분히(3 이상) 보이면 흰색 우선
  const onMark = h => contrast(h, '#ffffff') >= 3 ? '#ffffff' : DARK_TEXT;
  // 글자가 올라가는 버튼 바탕: 모든 테마에서 흰 글씨로 통일 — 흰 글씨가 또렷해질(4.5 이상) 때까지 메인 컬러를 살짝 진하게
  const buttonColors = hex => {
    if (contrast(hex, '#ffffff') >= 4.5) return [hex, '#ffffff'];
    const [h, s] = rgbToHsl(hexToRgb(hex));
    let l = rgbToHsl(hexToRgb(hex))[2], c = hex;
    for (let i = 0; i < 60 && contrast(c, '#ffffff') < 4.5; i++) { l = Math.max(0, l - 0.02); c = hslToHex(h, s, l); }
    return [c, '#ffffff'];
  };
  // 글자·테두리용 진한 포인트 색: 배경 위에서 읽기 편할 때까지(대비 4.5 이상) 밝기를 조절
  const strongColor = (hex, mode, backs) => {
    const [h, s0] = rgbToHsl(hexToRgb(hex));
    const s = Math.min(s0, 0.6); // 진하게 만들 때 채도를 살짝 눌러서 쨍하지 않게
    let l = rgbToHsl(hexToRgb(hex))[2], c = hex;
    const ok = x => backs.every(b => contrast(x, b) >= 4.5);
    for (let i = 0; i < 60 && !ok(c); i++) {
      l = mode === 'light' ? Math.max(0, l - 0.02) : Math.min(1, l + 0.02);
      c = hslToHex(h, s, l);
    }
    return c;
  };
  const validHex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

  // --- 설정 불러오기 / 저장 ---
  const SKEY = KEY + '-settings';
  const loadSettings = () => {
    const out = Object.assign({}, DEFAULTS);
    try {
      const v = JSON.parse(localStorage.getItem(SKEY));
      if (v && typeof v === 'object') {
        if (v.mode === 'light' || v.mode === 'dark') out.mode = v.mode;
        if (THEMES.some(t => t.id === v.theme)) out.theme = v.theme; // 예전 '직접 고른 색'은 기본 테마로
        if (validHex(v.custom)) out.custom = v.custom.toLowerCase();
      }
    } catch (e) {}
    return out;
  };
  const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) {} };
  let settings = loadSettings();

  const currentTheme = () => THEMES.find(t => t.id === settings.theme) || THEMES[0];
  const currentHex = () => currentTheme().hex;
  const currentName = () => currentTheme().name;

  // --- 설정을 화면에 적용: CSS 변수 값만 바꾸면 앱 전체 색이 바뀜 ---
  const applySettings = () => {
    const root = document.documentElement, mode = settings.mode, hex = currentHex(), M = MODE_BG[mode];
    root.dataset.mode = mode;
    const theme = currentTheme();
    const light = mode === 'light';
    // 라이트: 팔레트의 강조색·연한 배경을 그대로 / 다크: 메인 컬러를 어두운 카드색과 섞어서
    const tint = light ? theme.tint : mix(hex, M.surface, 0.78);                 // 강조색: 오늘 카드 바탕
    const sel = light ? theme.sel : mix(hex, M.surface, 0.82);                  // 연한 배경: 선택된 메뉴·항목
    const strong = strongColor(hex, mode, [M.bg, M.surface, M.panel, tint, sel]);
    const [btn, onBtn] = buttonColors(hex);
    const vars = {
      '--accent': hex, '--on-accent': onMark(hex),
      '--accent-btn': btn, '--on-btn': onBtn,
      '--accent-strong': strong, '--on-strong': onColor(strong),
      '--tint': tint, '--sel': sel
    };
    Object.keys(vars).forEach(k => root.style.setProperty(k, vars[k]));
    renderSettings();
  };

  // --- 설정 메뉴 그리기 ---
  el('swatches').innerHTML = THEMES.map(t =>
    '<button class="sw" data-tid="' + t.id + '" aria-pressed="false" style="--c:' + t.hex + ';--l:' + t.sel + ';--t:' + t.tint + '">' +
    '<span class="sw-pv" aria-hidden="true"><i></i><b></b></span>' +
    '<span class="sw-name">' + t.name + (t.id === 'default' ? ' <small>(기본)</small>' : '') + '</span>' +
    '<span class="sw-hex">' + t.hex.toUpperCase() + '</span></button>').join('');
  function renderSettings() {
    document.querySelectorAll('.mode').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === settings.mode));
    document.querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', settings.theme === b.dataset.tid));
    el('setNow').textContent = (settings.mode === 'light' ? '라이트 모드' : '다크 모드') + ' · ' + currentName() + ' (' + currentHex().toUpperCase() + ')';
  }

  const changeSettings = patch => { Object.assign(settings, patch); applySettings(); saveSettings(); el('setMsg').textContent = ''; };
  document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => changeSettings({ mode: b.dataset.mode })));
  el('swatches').addEventListener('click', e => { const b = e.target.closest('.sw'); if (b) changeSettings({ theme: b.dataset.tid }); });
  el('resetBtn').addEventListener('click', () => {
    settings = Object.assign({}, DEFAULTS);
    applySettings(); saveSettings();
    el('setMsg').textContent = '기본 설정(라이트 모드 · 페리윙클 블루)으로 되돌렸어요.';
  });
  const openSettings = () => { el('setMsg').textContent = ''; el('setBackdrop').classList.add('open'); el('setClose').focus(); };
  const closeSettings = () => { el('setBackdrop').classList.remove('open'); el('setBtn').focus(); };
  el('setBtn').addEventListener('click', openSettings);
  el('setClose').addEventListener('click', closeSettings);
  el('setBackdrop').addEventListener('click', e => { if (e.target === el('setBackdrop')) closeSettings(); });

  applySettings(); // 저장된 설정을 처음부터 적용

  let filter = 'all', query = '', editingId = null, lastDeleted = null, toastTimer = null;

  // ---------- 화면 그리기 ----------
  const STAR_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  const order = (a, b) => a.done - b.done || !!b.star - !!a.star;
  const itemHTML = (t, inToday, noMeta) => {
    const late = !t.done && t.date < today();
    const meta = (inToday || noMeta) ? '' : '<div class="meta' + (late ? ' late' : '') + '">' + esc(pretty(t.date)) + (late ? ' · 기한 지남' : '') + '</div>';
    return '<li class="' + (inToday ? '' : 'item ') + (t.done ? 'done' : '') + (t.star ? ' starred' : '') + '" data-id="' + esc(t.id) + '" tabindex="0" aria-label="' + esc(t.title) + ' 자세히 보기">' +
      '<button class="chk" role="checkbox" aria-checked="' + t.done + '" aria-label="완료 표시: ' + esc(t.title) + '" data-act="toggle"></button>' +
      '<div class="body"><div class="t">' + esc(t.title) + '</div>' +
      (t.detail ? '<div class="d">' + esc(t.detail) + '</div>' : '') + meta + '</div>' +
      '<div class="acts"><button class="icon star" data-act="star" aria-pressed="' + !!t.star + '" aria-label="' + (t.star ? '중요 표시 해제: ' : '중요 표시: ') + esc(t.title) + '" title="' + (t.star ? '중요 표시 해제' : '중요 표시') + '">' + STAR_SVG + '</button>' +
      '<button class="icon" data-act="edit" aria-label="수정">수정</button>' +
      '<button class="icon" data-act="del" aria-label="삭제">삭제</button></div></li>';
  };

  const render = () => {
    renderCal();
    const now = today();
    // 오늘의 할일
    const todays = todos.filter(t => t.date === now).sort(order);
    const doneN = todays.filter(t => t.done).length;
    el('todayDate').textContent = pretty(now);
    el('todayCount').innerHTML = todays.length ? '<b>' + doneN + ' / ' + todays.length + '</b> 완료' : '';
    el('todayBar').style.width = todays.length ? (doneN / todays.length * 100) + '%' : '0';
    el('todayList').innerHTML = todays.length
      ? todays.map(t => itemHTML(t, true)).join('')
      : '<li class="empty">오늘 예정된 할일이 없어요. 아래 ‘새로운 할일 추가하기’ 버튼으로 추가해 보세요.</li>';

    // 전체 목록
    const q = query.trim().toLowerCase();
    let list = todos.filter(t => {
      if (filter === 'todo' && t.done) return false;
      if (filter === 'done' && !t.done) return false;
      if (filter === 'late' && (t.done || t.date >= now)) return false;
      if (filter === 'star' && !t.star) return false;
      return !q || (t.title + ' ' + t.detail).toLowerCase().includes(q);
    }).sort((a, b) => a.date.localeCompare(b.date) || order(a, b));

    if (!list.length) { el('allList').innerHTML = '<div class="none">' + (todos.length ? '조건에 맞는 할일이 없어요.' : '아직 할일이 없어요.') + '</div>'; return; }
    const groups = {};
    list.forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
    el('allList').innerHTML = Object.keys(groups).map(d =>
      '<div class="group">' + esc(pretty(d)) + (d === now ? ' · 오늘' : '') + '</div><ul class="items">' +
      groups[d].map(t => itemHTML(t, false)).join('') + '</ul>').join('');
  };

  // ---------- 모달 ----------
  // mode: 'add'(새로 추가) / 'view'(자세히 보기) / 'edit'(수정)
  let viewingId = null;
  let formStar = false; // 모달에서 고른 중요 표시
  const setFormStar = v => {
    formStar = v;
    el('fStar').setAttribute('aria-pressed', v);
    el('fStarText').textContent = v ? '중요한 일정이에요' : '중요한 일정으로 표시';
  };
  let dayOpen = null; // 날짜 모달에 표시 중인 날짜 (없으면 null)
  const openModal = (t, mode, presetDate) => {
    mode = mode || (t ? 'edit' : 'add');
    const view = mode === 'view';
    editingId = mode === 'edit' ? t.id : null;
    viewingId = view ? t.id : null;
    el('modalTitle').textContent = { add: '새로운 할일', view: '할일 상세 정보', edit: '할일 수정' }[mode];
    el('saveBtn').textContent = mode === 'edit' ? '저장하기' : '추가하기';
    // 보기 모드에서는 입력칸을 읽기 전용으로 바꾸고, 버튼을 '닫기 / 수정하기'로 바꿈
    ['fTitle', 'fDetail', 'fDate'].forEach(id => { el(id).readOnly = view; });
    el('fDetail').placeholder = view ? '상세 내용이 없어요' : '필요한 내용을 자유롭게 적어 주세요';
    el('saveBtn').hidden = view;
    el('editBtn').hidden = !view;
    el('toggleBtn').hidden = !view;
    // 완료 상태에 따라 버튼 이름 바꾸기
    if (view) el('toggleBtn').textContent = t.done ? '미완료로 만들기' : '완료하기';
    el('cancelBtn').textContent = view ? '닫기' : '취소';
    // 보기 모드에서만 완료 상태 표시
    const st = el('fStatus');
    st.hidden = !view;
    if (view) {
      const late = !t.done && t.date < today();
      st.textContent = t.done ? '완료' : late ? '기한 지남' : '진행 중';
      st.className = 'status' + (t.done ? ' ok' : late ? ' late' : '');
    }
    el('fTitle').value = t ? t.title : '';
    el('fDetail').value = t ? t.detail : '';
    el('fDate').value = t ? t.date : (presetDate || today());
    setFormStar(t ? !!t.star : false);
    el('err').textContent = '';
    el('dayBackdrop').classList.remove('open');
    el('backdrop').classList.add('open');
    (view ? el('cancelBtn') : el('fTitle')).focus();
  };
  // 별표: 추가·수정 중이면 저장할 때 반영, 상세 보기에서는 누르는 즉시 저장
  el('fStar').addEventListener('click', () => {
    setFormStar(!formStar);
    if (viewingId) { const t = todos.find(x => x.id === viewingId); if (t) { t.star = formStar; save(); render(); } }
  });
  el('editBtn').addEventListener('click', () => {
    const t = todos.find(x => x.id === viewingId);
    if (t) openModal(t, 'edit');
  });
  // 완료/미완료 전환: 상태를 바꾸고 모달은 연 채로 내용만 새로 고침
  el('toggleBtn').addEventListener('click', () => {
    const t = todos.find(x => x.id === viewingId); if (!t) return;
    t.done = !t.done;
    syncComplete(t);
    save(); render();
    openModal(t, 'view');
    el('toggleBtn').focus();
  });
  const closeModal = () => {
    el('backdrop').classList.remove('open');
    // 날짜 모달에서 왔다면 날짜 모달로 돌아가기
    if (dayOpen) { renderDay(); el('dayBackdrop').classList.add('open'); el('dayClose').focus(); }
    else el('addBtn').focus();
  };

  el('form').addEventListener('submit', e => {
    e.preventDefault();
    if (viewingId) return; // 보기 모드에서는 저장하지 않음
    const title = el('fTitle').value.trim(), detail = el('fDetail').value.trim(), date = el('fDate').value;
    if (!title) { el('err').textContent = '제목을 입력해 주세요.'; el('fTitle').focus(); return; }
    if (!date) { el('err').textContent = '날짜를 선택해 주세요.'; el('fDate').focus(); return; }
    if (editingId) { Object.assign(todos.find(t => t.id === editingId), { title, detail, date, star: formStar }); }
    else {
      const t = { id: uid(), title, detail, date, done: false, star: formStar };
      todos.push(t);
      saveToFirebase(t); // Firebase에는 title·details·date·complete
    }
    save(); render(); closeModal();
  });
  el('addBtn').addEventListener('click', () => openModal(null));
  el('cancelBtn').addEventListener('click', closeModal);
  el('backdrop').addEventListener('click', e => { if (e.target === el('backdrop')) closeModal(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (el('backdrop').classList.contains('open')) closeModal();
    else if (el('dayBackdrop').classList.contains('open')) closeDay();
    else if (el('setBackdrop').classList.contains('open')) closeSettings();
  });

  // ---------- 완료 / 수정 / 삭제 ----------
  const onListClick = e => {
    const row = e.target.closest('[data-id]'); if (!row) return;
    const btn = e.target.closest('[data-act]');
    // 버튼이 아닌 항목 자체를 누르면 자세히 보기 모달
    if (!btn) { const t = todos.find(x => x.id === row.dataset.id); if (t) openModal(t, 'view'); return; }
    const id = row.dataset.id;
    const i = todos.findIndex(t => t.id === id); if (i < 0) return;
    const act = btn.dataset.act;
    if (act === 'toggle') { todos[i].done = !todos[i].done; syncComplete(todos[i]); }
    if (act === 'star') { todos[i].star = !todos[i].star; }
    if (act === 'edit') { openModal(todos[i]); return; }
    if (act === 'del') { lastDeleted = { item: todos[i], index: i }; todos.splice(i, 1); showToast('"' + lastDeleted.item.title + '" 삭제됨', true); }
    save(); render();
  };
  el('todayList').addEventListener('click', onListClick);
  el('allList').addEventListener('click', onListClick);
  // 키보드: 항목에 포커스가 있을 때 Enter로도 열기
  const onListKey = e => {
    if (e.key !== 'Enter' || !e.target.matches('[data-id]')) return;
    const t = todos.find(x => x.id === e.target.dataset.id); if (t) openModal(t, 'view');
  };
  el('todayList').addEventListener('keydown', onListKey);
  el('allList').addEventListener('keydown', onListKey);

  function showToast(msg, withUndo) {
    el('toastMsg').textContent = msg;
    el('undoBtn').hidden = !withUndo;
    el('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el('toast').classList.remove('show'), 5000);
  }
  el('undoBtn').addEventListener('click', () => {
    if (!lastDeleted) return;
    todos.splice(lastDeleted.index, 0, lastDeleted.item); lastDeleted = null;
    el('toast').classList.remove('show'); save(); render();
  });

  // ---------- 필터 / 검색 ----------
  el('tabs').addEventListener('click', e => {
    const b = e.target.closest('.tab'); if (!b) return;
    filter = b.dataset.f;
    document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-pressed', t === b));
    render();
  });
  el('search').addEventListener('input', e => { query = e.target.value; render(); });

  // ---------- 달력 ----------
  const nowD = new Date();
  let calY = nowD.getFullYear(), calM = nowD.getMonth(), selDate = today();
  const byDate = () => {
    const m = {};
    todos.forEach(t => (m[t.date] = m[t.date] || []).push(t));
    Object.values(m).forEach(l => l.sort(order));
    return m;
  };
  const chipHTML = t => {
    const late = !t.done && t.date < today();
    return '<button class="chip' + (t.done ? ' done' : late ? ' late' : '') + '" data-id="' + esc(t.id) + '" title="' + esc(t.title) + '">' + (t.star ? '★ ' : '') + esc(t.title) + '</button>';
  };
  function renderCal() {
    const now = today(), by = byDate();
    el('calTitle').textContent = calY + '년 ' + (calM + 1) + '월';
    const start = new Date(calY, calM, 1).getDay();              // 1일의 요일
    const dim = new Date(calY, calM + 1, 0).getDate();           // 이번 달 날짜 수
    const total = Math.ceil((start + dim) / 7) * 7;              // 칸 수(주 단위)
    el('calGrid').innerHTML = Array.from({ length: total }, (_, i) => {
      const d = new Date(calY, calM, 1 - start + i), k = ymd(d), list = by[k] || [];
      const cls = ['cell'];
      if (d.getMonth() !== calM) cls.push('out');
      if (d.getDay() === 0) cls.push('sun');
      if (k === now) cls.push('is-today');
      if (k === selDate) cls.push('sel');
      return '<div class="' + cls.join(' ') + '" data-date="' + k + '" tabindex="0" aria-label="' + esc(pretty(k)) + ', 할일 ' + list.length + '개">' +
        '<span class="num">' + d.getDate() + '</span>' +
        list.slice(0, 3).map(chipHTML).join('') +
        (list.length > 3 ? '<span class="more">+' + (list.length - 3) + '개 더</span>' : '') +
        (list.length ? '<span class="cnt' + (list.every(t => t.done) ? ' all-done' : '') + '">' + list.length + '</span>' : '') +
        '</div>';
    }).join('');
    if (dayOpen) renderDay();
  }
  // 날짜 모달 내용 채우기
  function renderDay() {
    const list = byDate()[dayOpen] || [], doneN = list.filter(t => t.done).length;
    el('dayTitle').textContent = pretty(dayOpen) + (dayOpen === today() ? ' · 오늘' : '') + ' 할일';
    el('daySum').textContent = list.length ? '할일 ' + list.length + '개 중 ' + doneN + '개 완료' : '';
    el('dayList').innerHTML = list.length
      ? '<ul class="items">' + list.map(t => itemHTML(t, false, true)).join('') + '</ul>'
      : '<div class="none">이 날짜에 등록된 할일이 없어요.</div>';
  }
  const openDay = k => { dayOpen = k; renderDay(); el('dayBackdrop').classList.add('open'); el('dayAdd').focus(); };
  const closeDay = () => { dayOpen = null; el('dayBackdrop').classList.remove('open'); };
  const pickDate = (k, open) => {
    selDate = k;
    const [y, m] = k.split('-').map(Number);
    calY = y; calM = m - 1;
    renderCal();
    if (open) openDay(k);
  };
  el('calGrid').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (chip) { const t = todos.find(x => x.id === chip.dataset.id); if (t) openModal(t, 'view'); return; }
    const cell = e.target.closest('.cell'); if (cell) pickDate(cell.dataset.date, true);
  });
  el('calGrid').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('.cell')) pickDate(e.target.dataset.date, true);
  });
  const moveMonth = n => { const d = new Date(calY, calM + n, 1); calY = d.getFullYear(); calM = d.getMonth(); renderCal(); };
  el('prevMonth').addEventListener('click', () => moveMonth(-1));
  el('nextMonth').addEventListener('click', () => moveMonth(1));
  el('thisMonth').addEventListener('click', () => pickDate(today()));
  el('dayAdd').addEventListener('click', () => openModal(null, 'add', dayOpen));
  el('dayClose').addEventListener('click', closeDay);
  el('dayBackdrop').addEventListener('click', e => { if (e.target === el('dayBackdrop')) closeDay(); });
  el('dayList').addEventListener('click', onListClick);
  el('dayList').addEventListener('keydown', onListKey);

  // ---------- 목록 / 달력 전환 ----------
  const VKEY = KEY + '-view';
  const setView = v => {
    el('listView').hidden = v !== 'list';
    el('calView').hidden = v !== 'cal';
    document.querySelectorAll('.vbtn').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
    try { localStorage.setItem(VKEY, v); } catch (e) {}
    render();
  };
  document.querySelectorAll('.vbtn').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  let startView = 'list';
  try { if (localStorage.getItem(VKEY) === 'cal') startView = 'cal'; } catch (e) {}
  setView(startView);
}
