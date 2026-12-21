'use strict';
/* The Night Archivist — a complete one-room escape game.
   Chain: rug key -> desk drawer (note + UV torch) -> coloured-book keypad code
   -> safe crank -> UV portrait moon symbols -> three-ring dial -> escape. */

const $ = (id) => document.getElementById(id);
const SVGNS = document.getElementById('room').namespaceURI;
const CODE = '7294';
const DIAL_TARGET = ['crescent', 'full', 'star'];
const DIAL_SYMBOLS = [
  { id: 'crescent', glyph: '☾', name: 'Crescent' },
  { id: 'half', glyph: '◐', name: 'Half moon' },
  { id: 'full', glyph: '●', name: 'Full moon' },
  { id: 'star', glyph: '★', name: 'Star' },
];
const ITEMS = {
  brassKey: { icon: '🗝️', name: 'Brass Key', info: 'Brass Key selected — click the desk drawer or Lock 1 on the door.' },
  note: { icon: '📜', name: 'Torn Note', info: 'Torn Note selected — click it again, or the bookshelf, to read the colour order.' },
  uvTorch: { icon: '🔦', name: 'UV Torch', info: 'UV Torch selected — shine it on the Archivist portrait.' },
  crank: { icon: '⚙️', name: 'Moon Crank', info: 'Moon Crank selected — fit it to the moon dial beside the door.' },
};
const BOOKS = [
  { colour: 'CRIMSON', css: '#a52a3a', digit: '4' },
  { colour: 'TEAL', css: '#178f7a', digit: '7' },
  { colour: 'GOLD', css: '#c9922e', digit: '1' },
  { colour: 'AMBER', css: '#d97b26', digit: '2' },
  { colour: 'VIOLET', css: '#6d3fa0', digit: '9' },
  { colour: 'AZURE', css: '#245b9e', digit: '5' },
];
const HOTSPOTS = [
  { id: 'window', label: '☾ Moon window — examine', x: 34, y: 24, w: 172, h: 198 },
  { id: 'shelf', label: '📚 Coloured books — examine', x: 218, y: 38, w: 186, h: 300 },
  { id: 'painting', label: '🖼 Archivist portrait — examine', x: 420, y: 38, w: 158, h: 126 },
  { id: 'clock', label: '🕚 Stopped clock — examine', x: 570, y: 46, w: 96, h: 96 },
  { id: 'desk', label: '🗄 Desk drawer — open', x: 424, y: 330, w: 176, h: 78 },
  { id: 'safe', label: '🔢 Iron safe — keypad', x: 636, y: 314, w: 112, h: 112 },
  { id: 'door', label: '🚪 Three-lock door — try', x: 758, y: 34, w: 128, h: 390 },
  { id: 'rug', label: '🧶 Worn rug — lift corner', x: 54, y: 448, w: 492, h: 58 },
  { id: 'plant', label: '🪴 Plant — search', x: 40, y: 310, w: 150, h: 168 },
  { id: 'cat', label: '🐈‍⬛ Cat statue — examine', x: 620, y: 226, w: 92, h: 92 },
];

let state;
let audioCtx = null;
let timerId = null;

function freshState() {
  return {
    items: [], selected: null, locks: [false, false, false],
    drawerOpen: false, safeOpen: false, crankFitted: false, uvSeen: false,
    codeEntry: '', dial: [1, 3, 0], moves: 0, hints: 3, seconds: 0,
    muted: false, won: false, panel: null, rugLifted: false,
  };
}

function has(item) { return state.items.includes(item); }
function locksOpen() { return state.locks.filter(Boolean).length; }

function playTone(freq, dur, type, delay) {
  if (state.muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + (delay || 0);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch (e) { /* sound is decoration; never block play */ }
}
function sfx(kind) {
  if (kind === 'click') playTone(620, 0.07, 'triangle');
  if (kind === 'pickup') { playTone(880, 0.12, 'sine'); playTone(1320, 0.16, 'sine', 0.09); }
  if (kind === 'unlock') { playTone(392, 0.14, 'square'); playTone(587, 0.14, 'square', 0.12); playTone(784, 0.24, 'sine', 0.24); }
  if (kind === 'error') playTone(160, 0.22, 'sawtooth');
  if (kind === 'win') [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.35, 'sine', i * 0.16));
}

function log(message, good) {
  const div = document.createElement('div');
  if (good) div.className = 'good';
  div.textContent = message;
  const box = $('log');
  box.prepend(div);
  while (box.children.length > 9) box.lastChild.remove();
}
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), 2600);
}
function objectiveText() {
  if (state.won) return 'You escaped the archive. Dawn is yours.';
  if (locksOpen() === 3) return 'All three locks are open — click the door and walk out!';
  if (!has('brassKey')) return 'Search the room. Something small is hidden in plain sight.';
  if (!state.drawerOpen) return 'Use the Brass Key on the locked desk drawer.';
  if (!state.locks[0]) return 'The Brass Key also fits Lock 1 on the door.';
  if (!state.safeOpen) return 'Read the note, match the coloured books, and open the safe keypad.';
  if (!state.uvSeen) return 'Shine the UV Torch on the Archivist portrait.';
  if (!state.crankFitted) return 'Fit the Moon Crank to the dial by the door.';
  return 'Turn the three dial rings to the portrait symbols.';
}

function renderBooks() {
  const g = $('bookSpines');
  g.innerHTML = '';
  const rows = [56, 146, 236];
  BOOKS.concat(BOOKS.slice().reverse(), BOOKS).forEach((book, i) => {
    const row = Math.floor(i / 6);
    const x = 240 + (i % 6) * 25;
    const rect = document.createElementNS(SVGNS, 'rect');
    rect.setAttribute('x', x); rect.setAttribute('y', rows[row] + 8);
    rect.setAttribute('width', 20); rect.setAttribute('height', 64);
    rect.setAttribute('rx', 3); rect.setAttribute('fill', book.css);
    rect.setAttribute('stroke', '#00000088');
    g.appendChild(rect);
    const text = document.createElementNS(SVGNS, 'text');
    text.setAttribute('x', x + 10); text.setAttribute('y', rows[row] + 48);
    text.setAttribute('fill', '#ffffff'); text.setAttribute('font-size', '17');
    text.setAttribute('font-weight', 'bold'); text.setAttribute('text-anchor', 'middle');
    text.textContent = book.digit;
    g.appendChild(text);
  });
}

function renderHotspots() {
  const g = $('hotspots');
  g.innerHTML = '';
  HOTSPOTS.forEach((spot) => {
    const rect = document.createElementNS(SVGNS, 'rect');
    rect.setAttribute('x', spot.x); rect.setAttribute('y', spot.y);
    rect.setAttribute('width', spot.w); rect.setAttribute('height', spot.h);
    rect.setAttribute('rx', 14); rect.setAttribute('class', 'hotspot');
    rect.setAttribute('tabindex', '0'); rect.setAttribute('role', 'button');
    rect.setAttribute('aria-label', spot.label);
    rect.dataset.spot = spot.id;
    rect.addEventListener('click', () => useHotspot(spot.id));
    rect.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); useHotspot(spot.id); }
    });
    rect.addEventListener('mouseenter', () => showHoverTag(spot));
    rect.addEventListener('focus', () => showHoverTag(spot));
    rect.addEventListener('mouseleave', hideHoverTag);
    rect.addEventListener('blur', hideHoverTag);
    g.appendChild(rect);
  });
}
function showHoverTag(spot) {
  const tag = $('hoverTag');
  const x = Math.min(700, Math.max(8, spot.x + spot.w / 2 - 95));
  const y = Math.max(6, spot.y - 38);
  tag.setAttribute('transform', `translate(${x} ${y})`);
  tag.querySelector('text').textContent = spot.label;
  tag.classList.remove('hidden');
}
function hideHoverTag() { $('hoverTag').classList.add('hidden'); }

function render() {
  $('timer').textContent = formatTime(state.seconds);
  $('moves').textContent = state.moves;
  $('hintsLeft').textContent = `(${state.hints})`;
  $('lockCount').textContent = `${locksOpen()} / 3 OPEN`;
  $('objective').textContent = objectiveText();
  $('muteBtn').textContent = state.muted ? '🔇 Muted' : '🔊 Sound';
  document.querySelectorAll('.lock-badge').forEach((badge, i) => {
    badge.classList.toggle('open', state.locks[i]);
    badge.querySelector('text').textContent = state.locks[i] ? '✓' : '🔒';
  });
  document.querySelectorAll('#lockList li').forEach((li, i) => {
    li.classList.toggle('open', state.locks[i]);
    li.querySelector('.lock-icon').textContent = state.locks[i] ? '🔓' : '🔒';
    li.querySelector('b').textContent = state.locks[i] ? 'OPEN ✓' : 'LOCKED';
  });
  $('uvMarks').classList.toggle('hidden', !state.uvSeen);
  $('drawerLabel').textContent = state.drawerOpen ? 'DESK DRAWER — OPEN ✓' : 'LOCKED DESK DRAWER';
  $('rugKey').classList.toggle('found', state.rugLifted && !has('brassKey'));
  $('safeDisplay').textContent = state.safeOpen ? 'OPEN ✓' : (state.codeEntry ? state.codeEntry.padEnd(4, '·') : 'KEYPAD');
  $('doorGlow').setAttribute('opacity', state.won ? '0.55' : (locksOpen() === 3 ? '0.22' : '0'));
  $('doorLeaf').style.transform = state.won ? 'translateX(-34px) rotate(-4deg)' : '';
  $('doorLeaf').style.transformOrigin = '766px 230px';
  $('doorLeaf').style.transition = 'transform 1.1s ease';
  renderInventory();
}
function renderInventory() {
  const box = $('inventory');
  box.innerHTML = '';
  const slots = Object.keys(ITEMS);
  slots.forEach((id) => {
    const owned = has(id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inv-slot' + (owned ? ' filled' : '') + (state.selected === id ? ' selected' : '');
    btn.setAttribute('role', 'listitem');
    btn.innerHTML = owned
      ? `<span class="icon">${ITEMS[id].icon}</span><span class="name">${ITEMS[id].name}</span>`
      : '<span class="icon">·</span><span class="name">empty slot</span>';
    btn.disabled = !owned;
    btn.addEventListener('click', () => selectItem(id));
    box.appendChild(btn);
  });
  $('selectedInfo').textContent = state.selected
    ? ITEMS[state.selected].info
    : (state.items.length ? 'Nothing selected. Click an item, then click where to use it.' : 'Nothing selected. Found items will appear here.');
}
function selectItem(id) {
  if (id === 'note' && state.selected === 'note') { openNotePanel(); return; }
  state.selected = state.selected === id ? null : id;
  sfx('click');
  log(ITEMS[id].info);
  render();
}
function giveItem(id) {
  if (!has(id)) {
    state.items.push(id);
    state.selected = id;
    toast(`Picked up: ${ITEMS[id].icon} ${ITEMS[id].name}`);
    sfx('pickup');
  }
}
function openLock(index, message) {
  if (!state.locks[index]) {
    state.locks[index] = true;
    sfx('unlock');
    toast(`🔓 Lock ${index + 1} open — ${locksOpen()} / 3`);
    log(message, true);
  }
  render();
}

function openPanel(title, html, panelId) {
  state.panel = panelId || title;
  $('panelTitle').textContent = title;
  $('panelBody').innerHTML = html;
  $('panel').classList.remove('hidden');
}
function closePanel() {
  state.panel = null;
  $('panel').classList.add('hidden');
}

function openBooksPanel() {
  const spines = BOOKS.map((b) => `<div class="book-spine" style="background:${b.css}"><span>${b.colour}</span><b>${b.digit}</b><span>ARCHIVE</span></div>`).join('');
  openPanel('📚 Coloured Books — clue in plain sight',
    `<p>Four spines are brighter than the rest. Each carries one brass digit:</p>
     <div class="book-row">${spines}</div>
     <p>${has('note') ? 'Your torn note gives the order: <b>TEAL → AMBER → VIOLET → CRIMSON</b>.' : 'The order matters. Something in the desk may name it.'}</p>
     <button class="big-action" id="booksSafeBtn" type="button">🔢 Go to the safe keypad</button>`, 'books');
  $('booksSafeBtn').addEventListener('click', openKeypadPanel);
}
function openNotePanel() {
  openPanel('📜 The Torn Note',
    `<div class="note-paper">“The shelf sings in colour:<br><b>TEAL, AMBER, VIOLET, CRIMSON.</b><br>
     Their brass digits open my safe.<br>And shine violet light on my portrait —<br>the moon keeps the last word.”<br><i>— The Night Archivist</i></div>`, 'note');
}
function openKeypadPanel() {
  state.codeEntry = state.codeEntry || '';
  openPanel('🔢 Iron Safe — 4-digit Keypad',
    `<p>Clue: <b>TEAL → AMBER → VIOLET → CRIMSON</b> book digits, in that order.</p>
     <div id="codeDisplay">${(state.codeEntry || '').padEnd(4, '·')}</div>
     <div class="keypad-grid">${[1,2,3,4,5,6,7,8,9,'⌫',0,'⏎'].map((k) => `<button type="button" data-key="${k}">${k}</button>`).join('')}</div>
     <p>Keyboard works too: press <b>0–9</b>, Backspace, Enter.</p>`, 'keypad');
  document.querySelectorAll('[data-key]').forEach((btn) =>
    btn.addEventListener('click', () => pressKey(btn.dataset.key)));
}
function pressKey(key) {
  if (state.safeOpen) return;
  if (key === '⌫' || key === 'Backspace') state.codeEntry = state.codeEntry.slice(0, -1);
  else if (key === '⏎' || key === 'Enter') { submitCode(); return; }
  else if (/^[0-9]$/.test(key) && state.codeEntry.length < 4) state.codeEntry += key;
  sfx('click');
  const display = $('codeDisplay');
  if (display) display.textContent = state.codeEntry.padEnd(4, '·');
  render();
  if (state.codeEntry.length === 4) submitCode();
}
function submitCode() {
  if (state.codeEntry === CODE) {
    state.safeOpen = true;
    giveItem('crank');
    openLock(1, 'The safe clunks open: a Moon Crank inside, and its chain releases Lock 2 on the door.');
    openPanel('🔓 Safe Open!',
      `<div class="panel-art">⚙️</div><p>Inside the safe: the <b>Moon Crank</b>. The safe's chain slackens — <b>Lock 2 is open</b>.</p>
       <p>Next: shine the UV Torch on the portrait, then fit the crank to the moon dial.</p>`, 'safe-open');
  } else if (state.codeEntry.length === 4) {
    sfx('error');
    log(`Keypad buzzes red: ${state.codeEntry} is not the code. Match the note's colour order to the book digits.`);
    toast('✗ Wrong code — check the coloured books');
    state.codeEntry = '';
    if (state.panel === 'keypad') openKeypadPanel();
  }
  render();
}
function openDialPanel() {
  if (!state.crankFitted) {
    openPanel('☾ Moon Dial — no crank',
      `<div class="panel-art">☾ ◐ ★</div><p>Three symbol rings guard Lock 3, but the mechanism has <b>no crank</b>. The iron safe might hold one.</p>`, 'dial-locked');
    return;
  }
  const rings = state.dial.map((value, i) => `
    <div class="dial-ring"><small>RING ${i + 1}</small>
      <button type="button" data-dial="${i}" data-dir="1" aria-label="Turn ring ${i + 1} forward">▲</button>
      <div class="dial-face">${DIAL_SYMBOLS[value].glyph}</div>
      <small>${DIAL_SYMBOLS[value].name.toUpperCase()}</small>
      <button type="button" data-dial="${i}" data-dir="-1" aria-label="Turn ring ${i + 1} back">▼</button>
    </div>`).join('');
  openPanel('☾ Moon Dial — Lock 3',
    `<p>${state.uvSeen ? 'The portrait glowed: <b>☾ Crescent → ● Full moon → ★ Star</b>.' : 'Align three moon symbols. A violet light may reveal the order.'}</p>
     <div class="dial-row">${rings}</div>
     <p>Click ▲ ▼ to turn each ring. The lock clicks when all three agree.</p>`, 'dial');
  document.querySelectorAll('[data-dial]').forEach((btn) =>
    btn.addEventListener('click', () => turnDial(Number(btn.dataset.dial), Number(btn.dataset.dir))));
}
function turnDial(ring, dir) {
  state.dial[ring] = (state.dial[ring] + dir + DIAL_SYMBOLS.length) % DIAL_SYMBOLS.length;
  state.moves++;
  sfx('click');
  const solved = state.dial.every((v, i) => DIAL_SYMBOLS[v].id === DIAL_TARGET[i]);
  if (solved) {
    openLock(2, 'Crescent, full moon, star — the moon dial turns itself and Lock 3 springs open.');
    openPanel('🔓 Lock 3 Open!',
      `<div class="panel-art">☾ ● ★</div><p>All three locks are open. <b>Click the door</b> and step into the dawn.</p>
       <button class="big-action" id="escapeBtn" type="button">🚪 Open the door &amp; escape</button>`, 'dial-open');
    $('escapeBtn').addEventListener('click', winGame);
  } else {
    openDialPanel();
  }
  render();
}

function useHotspot(id) {
  if (state.won && id !== 'door') { openWinPanel(); return; }
  state.moves++;
  hideHoverTag();
  if (id === 'rug') {
    if (!has('brassKey')) {
      state.rugLifted = true;
      giveItem('brassKey');
      log('Under the rug corner: a Brass Key, hidden in plain sight all along.', true);
      openPanel('🗝️ Found: Brass Key', '<div class="panel-art">🗝️</div><p>Hidden under the worn rug. It looks made for the <b>desk drawer</b> — and perhaps for <b>Lock 1</b>.</p>', 'found-key');
    } else log('The rug corner is empty now. The cat statue pretends not to watch.');
  }
  if (id === 'plant') log('Damp soil, one lost paperclip, no key. The plant is innocent.');
  if (id === 'cat') log('The cat statue\'s blue eyes follow you. A tiny plaque reads: “Check soft places.”');
  if (id === 'clock') openPanel('🕚 Stopped Clock', '<div class="panel-art">🕚</div><p>Stopped at <b>11:20</b> — the minute the archivist locked up. A red herring, or a reminder that dawn is coming.</p>', 'clock');
  if (id === 'window') openPanel('☾ Moon Window', '<div class="panel-art">☾ ✦ ✦</div><p>A crescent moon and a dotted constellation. Beautiful — but the portrait may hide the dial\'s true order.</p>', 'window');
  if (id === 'shelf') openBooksPanel();
  if (id === 'painting') {
    if (state.selected === 'uvTorch' || (has('uvTorch') && !state.uvSeen)) {
      state.uvSeen = true;
      state.selected = 'uvTorch';
      sfx('unlock');
      log('UV light wakes violet ink on the portrait: Crescent, Full moon, Star.', true);
      openPanel('🔦 UV Light on the Portrait',
        '<p>Hidden violet ink glows across the painting:</p><div class="uv-glow">☾ ● ★</div><p><b>Crescent → Full moon → Star.</b> That is the moon dial\'s order.</p>', 'uv');
    } else if (state.uvSeen) {
      openPanel('🖼 Archivist Portrait', '<div class="uv-glow">☾ ● ★</div><p>The violet symbols remain: <b>Crescent, Full moon, Star</b>.</p>', 'uv');
    } else {
      openPanel('🖼 Archivist Portrait', '<div class="panel-art">🖼️</div><p>The archivist smiles like someone hiding a secret in plain sight. The paint looks oddly layered…</p>', 'painting');
    }
  }
  if (id === 'desk') {
    if (state.drawerOpen) { openNotePanel(); }
    else if (has('brassKey')) {
      state.drawerOpen = true;
      giveItem('note'); giveItem('uvTorch'); state.selected = 'note';
      sfx('unlock');
      log('The drawer slides open: a Torn Note and a UV Torch.', true);
      openPanel('🗄 Drawer Open!',
        '<div class="panel-art">📜 🔦</div><p>Inside: a <b>Torn Note</b> and a <b>UV Torch</b>, both added to your inventory.</p><button class="big-action" id="readNoteBtn" type="button">📜 Read the note</button>', 'drawer');
      $('readNoteBtn').addEventListener('click', openNotePanel);
    } else {
      sfx('error');
      log('The desk drawer is locked. A small brass keyhole winks at you.');
      toast('🔒 Drawer locked — find its key');
    }
  }
  if (id === 'safe') {
    if (state.safeOpen) log('The safe stands open and empty. Lock 2 stays released.');
    else openKeypadPanel();
  }
  if (id === 'door') useDoor();
  render();
}

function useDoor() {
  if (locksOpen() === 3) { winGame(); return; }
  if (!state.locks[0] && has('brassKey')) {
    openLock(0, 'The Brass Key turns Lock 1 with a satisfying clunk. Two locks remain.');
    openPanel('🔓 Lock 1 Open!',
      '<div class="panel-art">🗝️ 🔓</div><p>The brass padlock falls open. <b>Lock 2</b> answers to the safe keypad; <b>Lock 3</b> to the moon dial.</p>', 'lock1');
    return;
  }
  if (state.crankFitted || has('crank')) {
    if (has('crank') && !state.crankFitted) {
      state.crankFitted = true;
      state.selected = null;
      sfx('unlock');
      log('The Moon Crank slots into the dial beside the door. It turns freely now.', true);
      toast('⚙️ Moon Crank fitted — turn the dial');
    }
    openDialPanel();
    return;
  }
  const missing = ['brass padlock', 'safe keypad bolt', 'moon dial'].filter((_, i) => !state.locks[i]);
  sfx('error');
  log(`The door will not budge. Still locked: ${missing.join(', ')}.`);
  openPanel('🚪 Three-Lock Door',
    `<div class="panel-art">${state.locks.map((o) => o ? '🔓' : '🔒').join(' ')}</div>
     <p><b>${locksOpen()} / 3 locks open.</b> Still shut: ${missing.join(', ')}.</p>
     <p>${has('brassKey') ? 'Your Brass Key fits Lock 1 — click the door again.' : 'Search soft places for a key.'}</p>`, 'door');
}

function formatTime(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
function winGame() {
  if (locksOpen() < 3) return;
  state.won = true;
  sfx('win');
  clearInterval(timerId);
  log('The door swings wide. Cool dawn air, birdsong, freedom.', true);
  render();
  openWinPanel();
}
function openWinPanel() {
  openPanel('🌅 You Escaped!',
    `<div class="panel-art">🚪 ☀️ 🐈‍⬛</div>
     <p>The Night Archivist's archive releases you into the dawn.</p>
     <div class="clue-strip">
       <span class="clue-chip">⏱ Time ${formatTime(state.seconds)}</span>
       <span class="clue-chip">🖱 Moves ${state.moves}</span>
       <span class="clue-chip">💡 Hints used ${3 - state.hints}</span>
       <span class="clue-chip">🔓 Locks 3 / 3</span>
     </div>
     <button class="big-action" id="againBtn" type="button">↻ Play again</button>`, 'win');
  $('againBtn').addEventListener('click', restartGame);
}

function useHint() {
  if (state.hints <= 0) { toast('No hints left — trust the log'); sfx('error'); return; }
  state.hints--;
  const hint = !has('brassKey') ? 'Hint: lift the corner of the worn rug.'
    : !state.drawerOpen ? 'Hint: the Brass Key opens the desk drawer.'
    : !state.locks[0] ? 'Hint: click the door — the Brass Key also opens Lock 1.'
    : !state.safeOpen ? 'Hint: TEAL 7, AMBER 2, VIOLET 9, CRIMSON 4 — try 7294 on the safe.'
    : !state.uvSeen ? 'Hint: select the UV Torch, then click the portrait.'
    : !state.crankFitted ? 'Hint: select the Moon Crank, then click the door dial.'
    : 'Hint: set the rings to Crescent, Full moon, Star.';
  log(hint);
  toast('💡 ' + hint.replace('Hint: ', ''));
  sfx('click');
  render();
}

function restartGame() {
  const muted = state ? state.muted : false;
  state = freshState();
  state.muted = muted;
  closePanel();
  $('log').innerHTML = '';
  log('You wake in the moonlit archive. The door has three locks. Dawn is coming.');
  log('Click glowing places to search. Hover any object to see what it is.');
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!state.won) { state.seconds++; $('timer').textContent = formatTime(state.seconds); }
  }, 1000);
  $('timer').textContent = '00:00';
  render();
}

/* Discreet screenshot states: #cover, #keypad, #dial, #win load genuine
   mid-game positions so the maker can photograph real gameplay. */
function applyHashState() {
  const hash = location.hash.replace('#', '');
  if (!['cover', 'keypad', 'dial', 'win'].includes(hash)) return;
  state.items = ['brassKey', 'note', 'uvTorch'];
  state.rugLifted = true; state.drawerOpen = true; state.locks[0] = true;
  state.moves = 9; state.seconds = 96; state.selected = 'uvTorch';
  log('Drawer open: Torn Note and UV Torch found.', true);
  log('Lock 1 open with the Brass Key. The coloured books hold the next clue.', true);
  if (hash === 'keypad') { state.moves = 13; state.seconds = 141; openKeypadPanel(); state.codeEntry = '72'; openKeypadPanel(); }
  if (hash === 'dial' || hash === 'win') {
    state.items.push('crank'); state.safeOpen = true; state.locks[1] = true;
    state.uvSeen = true; state.crankFitted = true; state.selected = null;
    state.moves = 21; state.seconds = 228;
    log('Safe open: Moon Crank found, Lock 2 released.', true);
    log('UV portrait revealed: Crescent, Full moon, Star.', true);
    if (hash === 'dial') { state.dial = [0, 1, 3]; openDialPanel(); }
  }
  if (hash === 'win') {
    state.locks[2] = true; state.dial = [0, 2, 3]; state.moves = 26; state.seconds = 274;
    render(); winGame(); return;
  }
  $('timer').textContent = formatTime(state.seconds);
  render();
}

function bindControls() {
  $('panelClose').addEventListener('click', closePanel);
  $('hintBtn').addEventListener('click', useHint);
  $('restartBtn').addEventListener('click', restartGame);
  $('muteBtn').addEventListener('click', () => { state.muted = !state.muted; render(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePanel();
    else if (state.panel === 'keypad' && /^[0-9]$/.test(e.key)) pressKey(e.key);
    else if (state.panel === 'keypad' && (e.key === 'Backspace' || e.key === 'Enter')) { e.preventDefault(); pressKey(e.key); }
    else if (e.key.toLowerCase() === 'h') useHint();
    else if (e.key.toLowerCase() === 'm') { state.muted = !state.muted; render(); }
    else if (e.key.toLowerCase() === 'r') restartGame();
    else if (e.key.toLowerCase() === 'i') {
      const first = document.querySelector('.inv-slot.filled');
      if (first) first.focus();
    }
  });
}

renderBooks();
renderHotspots();
bindControls();
restartGame();
applyHashState();
