// The Clockmaker's Study — an original one-room escape game.
// Everything is drawn with canvas vector art and every sound is
// synthesised with WebAudio: no images, fonts, libraries or network.
//
// The chain of locks, in order:
//   1. a screwdriver hidden under the rug opens the clock's panel,
//      which holds a brass key (the clock stopped at 11:47 — the clue
//      hiding in plain sight on its face);
//   2. the brass key opens the desk drawer, whose torn card says the
//      wall safe behind the painting takes the stopped time as its code;
//   3. the keypad safe (1147) holds the iron key for the door padlock;
//   4. slide the chain, turn the handle, and walk into the dawn.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;

const params = new URLSearchParams(location.search);
const shot = params.get('shot') || '';

const ITEMS = {
  screwdriver: { name: 'Screwdriver', icon: '🪛', tint: '#e8b34b' },
  brass:       { name: 'Brass key',   icon: '🗝', tint: '#f2c94c' },
  note:        { name: 'Torn card',   icon: '✉',  tint: '#f3e5c3' },
  coin:        { name: 'Old coin',    icon: '◉',  tint: '#d9c27a' },
  iron:        { name: 'Iron key',    icon: '🔑', tint: '#cfd8e3' },
};

function freshState() {
  return {
    mode: 'title',            // title | play | win
    overlay: null,            // null | 'keypad' | 'note' | 'help'
    inventory: [],
    selected: null,
    flags: {
      rug: false, panel: false, drawer: false, painting: false,
      safe: false, padlock: false, chain: false, lamp: true,
      books: 0, plant: false, window: false,
    },
    code: '',
    codeFlash: 0,
    message: 'The door is locked three ways. Search the study.',
    toast: '', toastUntil: 0,
    moves: 0, hintsUsed: 0, hintStage: 0,
    startedAt: 0, elapsed: 0, finalTime: 0,
    hover: null, focusIndex: -1,
    sparks: [],
  };
}
let S = freshState();

// Screenshot staging: ?shot=title|room|keypad|win renders a real,
// reachable game state so the cover shots show genuine gameplay.
function stageShot(name) {
  if (name === 'title') return;
  S.mode = 'play';
  S.startedAt = performance.now() - 154000;
  if (name === 'room') {
    S.flags.rug = true; S.flags.panel = true; S.flags.painting = true;
    S.inventory = ['screwdriver', 'brass', 'coin'];
    S.selected = 'brass';
    S.message = 'The painting hid a wall safe. The desk drawer is still locked…';
    S.moves = 9;
  } else if (name === 'keypad') {
    S.flags.rug = true; S.flags.panel = true; S.flags.drawer = true;
    S.flags.painting = true;
    S.inventory = ['screwdriver', 'brass', 'note', 'coin'];
    S.overlay = 'keypad'; S.code = '114';
    S.message = 'Four digits. The stopped clock knows them.';
    S.moves = 14;
  } else if (name === 'win') {
    S.flags = { rug: true, panel: true, drawer: true, painting: true,
      safe: true, padlock: true, chain: true, lamp: true,
      books: 1, plant: true, window: true };
    S.inventory = ['screwdriver', 'brass', 'note', 'coin', 'iron'];
    S.mode = 'win'; S.finalTime = 372; S.moves = 23; S.hintsUsed = 1;
    S.message = 'You escaped the Clockmaker’s Study!';
  }
}
if (shot) stageShot(shot);

// ---------- tiny audio synth ----------
let audio = null;
function beep(freq, dur = 0.12, type = 'sine', gain = 0.08, when = 0) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + when;
    const osc = audio.createOscillator(), g = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audio.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (e) { /* sound is decoration only */ }
}
const sfx = {
  click:  () => beep(660, 0.06, 'triangle', 0.05),
  pickup: () => { beep(880, 0.1, 'sine', 0.07); beep(1320, 0.14, 'sine', 0.06, 0.07); },
  unlock: () => { beep(392, 0.1, 'square', 0.04); beep(784, 0.18, 'sine', 0.08, 0.09); },
  deny:   () => beep(164, 0.18, 'sawtooth', 0.05),
  key:    () => beep(1046, 0.05, 'square', 0.035),
  win:    () => [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.35, 'sine', 0.08, i * 0.13)),
};

// ---------- helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fillRR(x, y, w, h, r, style) { rr(x, y, w, h, r); ctx.fillStyle = style; ctx.fill(); }
function grad(x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, col] of stops) g.addColorStop(at, col);
  return g;
}
function text(str, x, y, size, color, align = 'left', weight = '600', font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function shadowText(str, x, y, size, color, align = 'center', weight = '700') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  text(str, x, y, size, color, align, weight);
  ctx.restore();
}
function has(item) { return S.inventory.includes(item); }
function give(item, x, y) {
  if (!has(item)) S.inventory.push(item);
  S.selected = item;
  S.toast = `Picked up: ${ITEMS[item].name}`;
  S.toastUntil = performance.now() + 2600;
  for (let i = 0; i < 22; i++) {
    S.sparks.push({ x, y, vx: (Math.random() - 0.5) * 3.4,
      vy: -Math.random() * 3 - 0.6, life: 1, hue: 42 + Math.random() * 18 });
  }
  sfx.pickup();
}
function say(msg) { S.message = msg; }
function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
function progress() {
  const f = S.flags;
  if (!f.rug) return 0;
  if (!f.panel) return 1;
  if (!f.drawer) return 2;
  if (!f.painting) return 3;
  if (!f.safe) return 4;
  if (!f.padlock) return 5;
  if (!f.chain) return 6;
  return 7;
}
const OBJECTIVES = [
  'Search the room for a tool',
  'Open the clock’s screwed panel',
  'Unlock the desk drawer',
  'Something hangs crooked…',
  'Crack the wall safe’s keypad',
  'Unlock the door padlock',
  'Slide the door chain',
  'Turn the handle and escape!',
];
const HINTS = [
  'The rug’s corner curls up, as if something flat hides beneath it.',
  'Four screws hold the clock’s lower panel. A screwdriver would fit.',
  'The brass key from the clock should fit the desk drawer.',
  'The painting hangs crooked. Crooked paintings hide things.',
  'The torn card points at the stopped clock: it froze at 11:47. Try 1147.',
  'The iron key from the safe fits the big door padlock.',
  'The padlock is off — now just slide the chain free.',
  'Everything is open. Click the door handle!',
];

// ---------- hotspots & puzzle logic ----------
const HOTSPOTS = [
  { id: 'window',   label: 'Moonlit window', x: 52,  y: 92,  w: 168, h: 272 },
  { id: 'books',    label: 'Bookshelf',      x: 244, y: 108, w: 172, h: 392 },
  { id: 'painting', label: 'Crooked painting', x: 442, y: 98, w: 186, h: 168 },
  { id: 'safe',     label: 'Wall safe',      x: 478, y: 122, w: 116, h: 116 },
  { id: 'clock',    label: 'Grandfather clock — stopped at 11:47', x: 706, y: 88, w: 108, h: 452 },
  { id: 'lamp',     label: 'Desk lamp',      x: 452, y: 330, w: 74,  h: 96 },
  { id: 'desk',     label: 'Desk',           x: 428, y: 416, w: 262, h: 128 },
  { id: 'drawer',   label: 'Locked drawer',  x: 540, y: 448, w: 138, h: 62 },
  { id: 'rug',      label: 'Persian rug',    x: 318, y: 562, w: 560, h: 96 },
  { id: 'plant',    label: 'Potted fern',    x: 1152, y: 392, w: 104, h: 168 },
  { id: 'door',     label: 'The locked door', x: 908, y: 92, w: 214, h: 472 },
];
function visibleHotspots() {
  return HOTSPOTS.filter(h => h.id !== 'safe' || S.flags.painting);
}
function hotspotAt(mx, my) {
  // Later entries win overlaps (drawer over desk, safe over painting).
  const list = visibleHotspots();
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) return h;
  }
  return null;
}

function act(id) {
  const f = S.flags;
  S.moves++;
  switch (id) {
    case 'window':
      f.window = true;
      say('Bars outside, moonlight inside. The moon hangs over the rooftops — no way out here.');
      sfx.click(); break;
    case 'books': {
      const lines = [
        '“Horology for the Patient”, “Gears & Ghosts”, “A History of Locks”… one spine is dust-free.',
        'Behind the dust-free book: a pencilled note — “I stopped at eleven forty-seven. Remember me.”',
        'The books lean like tired dominoes. Nothing else hides here.',
      ];
      say(lines[Math.min(f.books, 2)]); f.books++; sfx.click(); break;
    }
    case 'rug':
      if (!f.rug) {
        f.rug = true;
        give('screwdriver', 420, 600);
        say('Under the rug’s curled corner: a flat-head screwdriver, hidden in plain sight.');
      } else say('Only floorboards and old dust under the rug now.');
      break;
    case 'clock':
      if (!f.panel) {
        if (has('screwdriver')) {
          f.panel = true;
          give('brass', 760, 470);
          say('Four screws out — the panel swings open. Inside, on a velvet pad: a brass key!');
        } else {
          say('The clock stopped at 11:47. Its lower panel is screwed shut — four flat-head screws.');
          sfx.deny();
        }
      } else say('The pendulum is still. The hands point forever at 11:47.');
      break;
    case 'lamp':
      f.lamp = !f.lamp;
      say(f.lamp ? 'Warm light pools over the desk again.'
                 : 'Darkness — but the moonlight still picks out every lock.');
      sfx.click(); break;
    case 'desk':
      say('Blotters, gear sketches, a cold cup of tea. The drawer below is the interesting part.');
      sfx.click(); break;
    case 'drawer':
      if (!f.drawer) {
        if (has('brass')) {
          f.drawer = true;
          give('note', 610, 480);
          say('The brass key turns with a click. In the drawer: a torn card, in shaky handwriting.');
        } else { say('Locked. A small brass keyhole — the key must be somewhere in this room.'); sfx.deny(); }
      } else { S.overlay = 'note'; sfx.click(); }
      break;
    case 'painting':
      if (!f.painting) {
        f.painting = true;
        say('The painting swings aside on a hinge — a steel wall safe hides behind it!');
        sfx.unlock();
      } else say('A portrait of the clockmaker, smirking. He knew you’d look behind him.');
      break;
    case 'safe':
      if (!f.safe) { S.overlay = 'keypad'; S.code = ''; sfx.click(); }
      else say('The safe stands open and empty. Its work is done.');
      break;
    case 'plant':
      if (!f.plant) {
        f.plant = true;
        give('coin', 1200, 500);
        say('In the fern’s soil, an old coin stamped with a tiny clock face. A keepsake.');
      } else say('The fern rustles. It has given up its secret.');
      break;
    case 'door':
      if (!f.padlock) {
        if (has('iron')) {
          f.padlock = true;
          say('The iron key grinds, then — CLUNK. The padlock falls open. Only the chain remains!');
          sfx.unlock();
        } else {
          say('Three locks: a heavy padlock, a sliding chain, and the handle itself. Start with the padlock.');
          sfx.deny();
        }
      } else if (!f.chain) {
        f.chain = true;
        say('The chain slides free with a rattle. The handle is yours — turn it!');
        sfx.unlock();
      } else {
        S.mode = 'win';
        S.finalTime = (performance.now() - S.startedAt) / 1000;
        say('Dawn spills in. You escaped the Clockmaker’s Study!');
        sfx.win();
      }
      break;
  }
}

function pressKeypad(digit) {
  if (digit === 'C') { S.code = ''; sfx.click(); return; }
  if (digit === '⌫') { S.code = S.code.slice(0, -1); sfx.click(); return; }
  if (S.code.length >= 4) return;
  S.code += digit; sfx.key();
  if (S.code.length === 4) {
    if (S.code === '1147') {
      S.flags.safe = true;
      S.overlay = null;
      give('iron', 536, 180);
      say('11:47 — the stopped time. The safe sighs open: inside lies a heavy iron key!');
      sfx.unlock();
    } else {
      S.codeFlash = performance.now() + 650;
      S.moves++;
      say('The keypad buzzes red. Wrong code — think about what stopped in this room.');
      sfx.deny();
      setTimeout(() => { S.code = ''; }, 680);
    }
  }
}

function useHint() {
  const stage = progress();
  S.hintsUsed++;
  say('Hint: ' + HINTS[stage]);
  sfx.click();
}
function startGame() {
  const keepShot = shot;
  S = freshState();
  S.mode = 'play';
  S.startedAt = performance.now();
  if (keepShot) { /* a fresh start always begins clean */ }
  sfx.unlock();
}

// ---------- drawing the room ----------
function drawRoom(now) {
  const f = S.flags;
  // wall with damask stripes
  ctx.fillStyle = grad(0, 54, 0, 560, [[0, '#2c3550'], [0.6, '#232c44'], [1, '#1a2136']]);
  ctx.fillRect(0, 54, W, 506);
  ctx.save();
  ctx.globalAlpha = 0.16; ctx.fillStyle = '#8fa3cc';
  for (let x = 24; x < W; x += 64) {
    for (let y = 86; y < 540; y += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 9); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 7, y);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // wainscot + skirting
  ctx.fillStyle = '#3a2a1c'; ctx.fillRect(0, 492, W, 68);
  ctx.fillStyle = '#4a3623'; ctx.fillRect(0, 492, W, 8);
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
  for (let x = 40; x < W; x += 160) ctx.strokeRect(x, 508, 120, 40);
  // floorboards in perspective
  ctx.fillStyle = grad(0, 560, 0, H, [[0, '#5a3d24'], [1, '#33220f']]);
  ctx.fillRect(0, 560, W, H - 560);
  ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const xTop = i * 128, xBot = 640 + (xTop - 640) * 1.55;
    ctx.beginPath(); ctx.moveTo(xTop, 560); ctx.lineTo(xBot, H); ctx.stroke();
  }
  for (const y of [592, 632, 680]) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  drawWindow(now);
  drawBookshelf();
  drawPaintingAndSafe();
  drawClock(now);
  drawDesk(now);
  drawDoor(now);
  drawPlant();
  drawRug();
  // moonlight shaft + lamp glow
  const shaft = grad(90, 120, 560, 640, [[0, 'rgba(190,215,255,.20)'], [1, 'rgba(190,215,255,0)']]);
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(70, 110); ctx.lineTo(210, 110); ctx.lineTo(600, 660); ctx.lineTo(300, 660);
  ctx.closePath(); ctx.fill();
  if (f.lamp) {
    const glow = ctx.createRadialGradient(490, 360, 10, 490, 360, 330);
    glow.addColorStop(0, 'rgba(255,196,96,.42)');
    glow.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = glow; ctx.fillRect(140, 40, 720, 620);
  } else {
    ctx.fillStyle = 'rgba(4,6,16,.38)'; ctx.fillRect(0, 54, W, H - 54);
  }
  // drifting dust motes
  ctx.fillStyle = 'rgba(230,238,255,.5)';
  for (let i = 0; i < 36; i++) {
    const x = (i * 173 + now * 0.008 * (1 + (i % 5))) % W;
    const y = 90 + ((i * 97 + Math.sin(now / 1600 + i) * 14) % 500);
    ctx.globalAlpha = 0.12 + (i % 4) * 0.07;
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWindow(now) {
  const x = 52, y = 92, w = 168, h = 272;
  ctx.fillStyle = '#241a10'; rr(x - 10, y - 10, w + 20, h + 20, 70); ctx.fill();
  const sky = grad(0, y, 0, y + h, [[0, '#0d1734'], [0.7, '#1d2c55'], [1, '#31457a']]);
  ctx.save(); rr(x, y, w, h, 62); ctx.clip();
  ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 46; i++) {
    const sx = x + ((i * 53) % w), sy = y + ((i * 71) % (h - 60));
    ctx.globalAlpha = 0.35 + ((i * 7) % 10) / 16;
    ctx.fillStyle = '#e8efff'; ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  const mg = ctx.createRadialGradient(168, 152, 8, 168, 152, 74);
  mg.addColorStop(0, 'rgba(245,248,255,.95)'); mg.addColorStop(0.35, 'rgba(210,225,255,.5)');
  mg.addColorStop(1, 'rgba(210,225,255,0)');
  ctx.fillStyle = mg; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#f4f7ff'; ctx.beginPath(); ctx.arc(168, 152, 27, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(180,196,230,.55)';
  for (const [cx, cy, r] of [[158, 144, 6], [178, 162, 4.5], [166, 166, 3.4]]) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  }
  // rooftops
  ctx.fillStyle = '#0a1024';
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + 216); ctx.lineTo(x + 44, y + 192);
  ctx.lineTo(x + 84, y + 216); ctx.lineTo(x + 118, y + 198); ctx.lineTo(x + w, y + 224);
  ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  for (const [wx, wy] of [[84, 318], [122, 332], [176, 322], [66, 338]]) ctx.fillRect(wx, wy, 7, 9);
  ctx.restore();
  ctx.strokeStyle = '#120c06'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 118); ctx.lineTo(x + w, y + 118); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 224); ctx.lineTo(x + w, y + 224); ctx.stroke();
  // iron bars
  ctx.strokeStyle = 'rgba(10,12,20,.85)'; ctx.lineWidth = 5;
  for (const bx of [84, 136, 188]) {
    ctx.beginPath(); ctx.moveTo(bx, y + 6); ctx.lineTo(bx, y + h - 4); ctx.stroke();
  }
  // curtains
  for (const side of [0, 1]) {
    const cx = side ? x + w - 26 : x - 4;
    ctx.fillStyle = grad(cx, y, cx + 34, y, [[0, '#5c1f2e'], [0.5, '#7d2a3e'], [1, '#4a1622']]);
    ctx.beginPath();
    ctx.moveTo(cx, y - 16); ctx.lineTo(cx + 34, y - 16);
    ctx.quadraticCurveTo(cx + 12, y + 150, cx + 26, y + h + 14);
    ctx.lineTo(cx - 2, y + h + 14);
    ctx.quadraticCurveTo(cx + 8, y + 140, cx, y - 16);
    ctx.fill();
  }
}

const BOOK_COLORS = ['#7d2a3e', '#27536b', '#3f6134', '#8a6a2f', '#4a3a6b', '#93502e', '#2e5e57', '#6b2737'];
function drawBookshelf() {
  const x = 244, y = 108, w = 172, h = 392;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(x + 8, y + 10, w, h, 6); ctx.fill();
  ctx.fillStyle = grad(x, y, x + w, y, [[0, '#4a3018'], [0.5, '#5f3f20'], [1, '#3c2712']]);
  rr(x, y, w, h, 6); ctx.fill();
  ctx.fillStyle = '#2c1c0d'; ctx.fillRect(x + 12, y + 12, w - 24, h - 24);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = y + 22 + shelf * 94;
    let bx = x + 20;
    while (bx < x + w - 34) {
      const bw = 13 + rnd() * 11, bh = 58 + rnd() * 18;
      ctx.fillStyle = BOOK_COLORS[Math.floor(rnd() * BOOK_COLORS.length)];
      ctx.fillRect(bx, sy + 74 - bh, bw, bh);
      ctx.fillStyle = 'rgba(240,214,150,.75)';
      ctx.fillRect(bx + 2, sy + 74 - bh + 7, bw - 4, 2.4);
      ctx.fillRect(bx + 2, sy + 74 - bh + 14, bw - 4, 1.6);
      bx += bw + 2.5;
      if (rnd() < 0.12) bx += 12;
    }
    ctx.fillStyle = '#54381c'; ctx.fillRect(x + 12, sy + 74, w - 24, 9);
  }
  // a little brass globe on top shelf corner
  ctx.fillStyle = '#c9a24d'; ctx.beginPath(); ctx.arc(x + w - 34, y + 52, 17, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7a5c1e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x + w - 34, y + 52, 17, 6, -0.5, 0, 7); ctx.stroke();
}

function drawPaintingAndSafe() {
  const f = S.flags;
  const x = 442, y = 98, w = 186, h = 168;
  // safe recess (revealed when painting swings aside)
  ctx.fillStyle = '#141a2a'; rr(x + 22, y + 14, w - 44, h - 28, 8); ctx.fill();
  const sx = 478, sy = 122, sw = 116, sh = 116;
  ctx.fillStyle = grad(sx, sy, sx + sw, sy + sh, [[0, '#5b6675'], [0.5, '#454f5e'], [1, '#313a47']]);
  rr(sx, sy, sw, sh, 10); ctx.fill();
  ctx.strokeStyle = '#1d232e'; ctx.lineWidth = 3; rr(sx + 8, sy + 8, sw - 16, sh - 16, 7); ctx.stroke();
  if (f.safe) {
    ctx.fillStyle = '#0c0f16'; rr(sx + 14, sy + 14, sw - 28, sh - 28, 6); ctx.fill();
    text('OPEN', sx + sw / 2, sy + sh / 2, 21, '#8fa3c8', 'center', '700');
  } else {
    // dial + keypad dots on the safe door
    ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.arc(sx + 36, sy + 58, 23, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx + 36, sy + 58, 23, 0, 7); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      ctx.fillStyle = '#e8d9ae';
      ctx.fillRect(sx + 36 + Math.cos(a) * 18 - 1.4, sy + 58 + Math.sin(a) * 18 - 1.4, 2.8, 2.8);
    }
    ctx.strokeStyle = '#e8d9ae'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(sx + 36, sy + 58);
    ctx.lineTo(sx + 36 + Math.cos(-2.2) * 16, sy + 58 + Math.sin(-2.2) * 16); ctx.stroke();
    ctx.fillStyle = '#151a22'; rr(sx + 70, sy + 26, 36, 64, 5); ctx.fill();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      ctx.fillStyle = '#9fd8ff';
      ctx.beginPath(); ctx.arc(sx + 79 + c * 9, sy + 38 + r * 13, 2.6, 0, 7); ctx.fill();
    }
    text('SAFE', sx + sw / 2, sy + sh - 12, 13, '#c8d4e8', 'center', '700', 'Verdana, sans-serif');
  }
  // the painting itself, hinged left; swung open once discovered
  ctx.save();
  if (f.painting) { ctx.translate(x, y); ctx.transform(0.34, 0.06, 0, 1, 0, 0); ctx.translate(-x, -y); }
  else { ctx.translate(x + w / 2, y); ctx.rotate(0.035); ctx.translate(-x - w / 2, -y); }
  ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(x + 7, y + 9, w, h, 4); ctx.fill();
  ctx.fillStyle = grad(x, y, x + w, y + h, [[0, '#a87f2e'], [0.5, '#d4af5a'], [1, '#8a6420']]);
  rr(x, y, w, h, 4); ctx.fill();
  const px = x + 14, py = y + 14, pw = w - 28, ph = h - 28;
  const art = grad(px, py, px, py + ph, [[0, '#1d2c55'], [0.62, '#3a4a78'], [1, '#141c33']]);
  ctx.fillStyle = art; ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = '#f4f7ff'; ctx.beginPath(); ctx.arc(px + pw - 34, py + 30, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#0d1428';
  ctx.beginPath();
  ctx.moveTo(px, py + ph); ctx.lineTo(px, py + 86); ctx.lineTo(px + 46, py + 62);
  ctx.lineTo(px + 92, py + 92); ctx.lineTo(px + pw, py + 70); ctx.lineTo(px + pw, py + ph);
  ctx.closePath(); ctx.fill();
  // painted clock tower with hands at 11:47 — the clue in plain sight
  ctx.fillStyle = '#0a0f20'; ctx.fillRect(px + 58, py + 44, 30, 78);
  ctx.beginPath(); ctx.moveTo(px + 54, py + 46); ctx.lineTo(px + 73, py + 24);
  ctx.lineTo(px + 92, py + 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e5c3'; ctx.beginPath(); ctx.arc(px + 73, py + 66, 12, 0, 7); ctx.fill();
  ctx.strokeStyle = '#20262f'; ctx.lineWidth = 2.2;
  const hourA = (11.78 / 12) * Math.PI * 2 - Math.PI / 2;
  const minA = (47 / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.beginPath(); ctx.moveTo(px + 73, py + 66);
  ctx.lineTo(px + 73 + Math.cos(hourA) * 6.5, py + 66 + Math.sin(hourA) * 6.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 73, py + 66);
  ctx.lineTo(px + 73 + Math.cos(minA) * 10, py + 66 + Math.sin(minA) * 10); ctx.stroke();
  ctx.restore();
}

function drawClock(now) {
  const f = S.flags;
  const x = 706, y = 88, w = 108, h = 452;
  ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(x + 9, y + 12, w, h, 10); ctx.fill();
  ctx.fillStyle = grad(x, y, x + w, y, [[0, '#4a2e16'], [0.5, '#65401f'], [1, '#3a2310']]);
  rr(x, y, w, h, 10); ctx.fill();
  // arched hood + finials
  ctx.beginPath(); ctx.arc(x + w / 2, y + 42, w / 2, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c9a24d';
  for (const fx of [x + 8, x + w / 2, x + w - 8]) {
    ctx.beginPath(); ctx.arc(fx, y - 4, 6, 0, 7); ctx.fill();
  }
  // face
  const cx = x + w / 2, cy = y + 82, r = 44;
  ctx.fillStyle = '#8a6420'; ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#f3e5c3'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 7); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const big = i % 3 === 0;
    ctx.strokeStyle = '#2c2114'; ctx.lineWidth = big ? 3.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - (big ? 13 : 9)), cy + Math.sin(a) * (r - (big ? 13 : 9)));
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  text('XII', cx, cy - 27, 13, '#2c2114', 'center', '700');
  text('VI', cx, cy + 29, 13, '#2c2114', 'center', '700');
  // hands frozen at 11:47
  const hourA = (11.78 / 12) * Math.PI * 2 - Math.PI / 2;
  const minA = (47 / 60) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#1c1408'; ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(hourA) * 24, cy + Math.sin(hourA) * 24); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(minA) * 36, cy + Math.sin(minA) * 36); ctx.stroke();
  ctx.fillStyle = '#8a6420'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
  text('11:47', cx, cy + 58, 15, '#e8d9ae', 'center', '700', 'Verdana, sans-serif');
  // glass trunk with pendulum (still, or barely swaying in a draught)
  ctx.fillStyle = 'rgba(16,22,38,.82)'; rr(x + 18, y + 168, w - 36, 168, 8); ctx.fill();
  ctx.strokeStyle = '#2c1c0d'; ctx.lineWidth = 4; rr(x + 18, y + 168, w - 36, 168, 8); ctx.stroke();
  const sway = f.panel ? Math.sin(now / 1400) * 0.05 : 0;
  const px = cx + Math.sin(sway) * 118, py = y + 176 + Math.cos(sway) * 118;
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx, y + 176); ctx.lineTo(px, py); ctx.stroke();
  ctx.fillStyle = grad(px - 17, py, px + 17, py, [[0, '#8a6420'], [0.5, '#e8c96a'], [1, '#8a6420']]);
  ctx.beginPath(); ctx.arc(px, py + 8, 17, 0, 7); ctx.fill();
  for (const wx of [x + 32, x + w - 32]) {
    ctx.strokeStyle = 'rgba(201,162,77,.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(wx, y + 176); ctx.lineTo(wx, y + 268); ctx.stroke();
    ctx.fillStyle = '#7a5c1e'; rr(wx - 6, y + 268, 12, 34, 5); ctx.fill();
  }
  // screwed lower panel
  const panY = y + 352;
  ctx.fillStyle = f.panel ? '#17110a' : '#54381c';
  rr(x + 14, panY, w - 28, 80, 6); ctx.fill();
  ctx.strokeStyle = '#2c1c0d'; ctx.lineWidth = 3; rr(x + 14, panY, w - 28, 80, 6); ctx.stroke();
  if (f.panel) {
    ctx.fillStyle = '#5c1f2e'; rr(x + 24, panY + 46, w - 48, 22, 4); ctx.fill();
    text('empty', cx, panY + 30, 14, '#8fa3c8', 'center', '600');
  } else {
    for (const [sx2, sy2] of [[x + 24, panY + 12], [x + w - 24, panY + 12],
                              [x + 24, panY + 68], [x + w - 24, panY + 68]]) {
      ctx.fillStyle = '#b8c2d4'; ctx.beginPath(); ctx.arc(sx2, sy2, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#3a4250'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx2 - 3.6, sy2); ctx.lineTo(sx2 + 3.6, sy2); ctx.stroke();
    }
  }
  ctx.fillStyle = '#3a2310'; ctx.fillRect(x - 6, y + h - 16, w + 12, 16);
}

function drawDesk(now) {
  const f = S.flags;
  // lamp
  ctx.strokeStyle = '#20262f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(490, 424); ctx.lineTo(490, 372); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(490, 372); ctx.lineTo(518, 348); ctx.stroke();
  ctx.fillStyle = '#1e4d3f';
  ctx.beginPath();
  ctx.moveTo(492, 330); ctx.lineTo(546, 330); ctx.lineTo(558, 362); ctx.lineTo(480, 362);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = f.lamp ? '#ffd98a' : '#4a5568';
  ctx.beginPath(); ctx.ellipse(519, 362, 38, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.ellipse(490, 428, 26, 7, 0, 0, 7); ctx.fill();
  // desktop + body
  ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(436, 536, 262, 14, 6); ctx.fill();
  ctx.fillStyle = grad(428, 416, 428, 544, [[0, '#6b4726'], [1, '#452b13']]);
  rr(428, 416, 262, 128, 6); ctx.fill();
  ctx.fillStyle = grad(420, 404, 420, 430, [[0, '#7d552e'], [1, '#54381c']]);
  rr(420, 404, 278, 24, 5); ctx.fill();
  // papers, teacup, gear sketch
  ctx.save(); ctx.translate(596, 398); ctx.rotate(-0.06);
  ctx.fillStyle = '#e9dfc8'; ctx.fillRect(-42, -12, 84, 22);
  ctx.strokeStyle = '#8a7a5c'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(-16, 0, 8, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(8, 1, 5.5, 0, 7); ctx.stroke();
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(20, -6 + i * 6); ctx.lineTo(38, -6 + i * 6); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#dfe6f2'; ctx.beginPath(); ctx.ellipse(656, 402, 15, 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3a20'; ctx.beginPath(); ctx.ellipse(656, 400, 11, 5, 0, 0, 7); ctx.fill();
  // kneehole + left cupboard
  ctx.fillStyle = '#2c1c0d'; rr(452, 452, 74, 80, 4); ctx.fill();
  ctx.strokeStyle = '#54381c'; ctx.lineWidth = 3; rr(452, 452, 74, 80, 4); ctx.stroke();
  ctx.fillStyle = '#c9a24d'; ctx.beginPath(); ctx.arc(516, 492, 4.5, 0, 7); ctx.fill();
  // the locked drawer (slides open)
  const dx = 540, dy = 448, dw = 138, dh = 62;
  const slide = f.drawer ? 26 : 0;
  ctx.fillStyle = '#241608'; rr(dx, dy, dw, dh, 4); ctx.fill();
  ctx.fillStyle = grad(dx, dy + slide, dx, dy + dh + slide, [[0, '#7d552e'], [1, '#54381c']]);
  rr(dx + 4, dy + 4 + slide, dw - 8, dh - 8, 4); ctx.fill();
  ctx.strokeStyle = '#2c1c0d'; ctx.lineWidth = 2.4;
  rr(dx + 14, dy + 13 + slide, dw - 28, dh - 26, 3); ctx.stroke();
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath(); ctx.ellipse(dx + dw / 2, dy + 26 + slide, 17, 5, 0, 0, 7); ctx.fill();
  if (!f.drawer) {
    ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.arc(dx + dw / 2, dy + 46, 6, 0, 7); ctx.fill();
    ctx.fillRect(dx + dw / 2 - 2.4, dy + 46, 4.8, 9);
    text('🔒', dx + dw - 18, dy + 18, 17, '#fff', 'center');
  } else {
    ctx.fillStyle = '#f3e5c3'; rr(dx + 34, dy + 8, 70, 26, 3); ctx.fill();
    text('✉ torn card', dx + dw / 2, dy + 21, 14, '#5a4632', 'center', '700');
  }
}

function drawDoor(now) {
  const f = S.flags;
  const x = 908, y = 92, w = 214, h = 472;
  const open = S.mode === 'win';
  ctx.fillStyle = '#241a10'; rr(x - 14, y - 14, w + 28, h + 14, 8); ctx.fill();
  if (open) {
    const dawn = grad(x, y, x, y + h, [[0, '#ffe9b8'], [0.55, '#ffb46a'], [1, '#e87f4a']]);
    ctx.fillStyle = dawn; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#fff6dd'; ctx.beginPath(); ctx.arc(x + w / 2, y + 300, 52, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(90,50,30,.85)';
    ctx.beginPath();
    ctx.moveTo(x, y + h); ctx.lineTo(x, y + 392); ctx.lineTo(x + 70, y + 356);
    ctx.lineTo(x + 140, y + 398); ctx.lineTo(x + w, y + 372); ctx.lineTo(x + w, y + h);
    ctx.closePath(); ctx.fill();
    // door swung toward viewer, foreshortened on the left jamb
    ctx.save(); ctx.translate(x, y); ctx.transform(0.30, 0.05, 0, 1, 0, 0); ctx.translate(-x, -y);
    drawDoorLeaf(x, y, w, h, f);
    ctx.restore();
    return;
  }
  drawDoorLeaf(x, y, w, h, f);
  // chain across the door
  if (!f.chain) {
    ctx.strokeStyle = '#9aa7ba'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 196);
    ctx.quadraticCurveTo(x + w / 2, y + 238, x + w - 30, y + 192);
    ctx.stroke();
    ctx.strokeStyle = '#5f6b7d'; ctx.lineWidth = 2.4;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const lx = x + 6 + (w - 36) * t;
      const ly = y + 196 + Math.sin(t * Math.PI) * 30 - t * 4;
      ctx.beginPath(); ctx.ellipse(lx, ly, 7, 4.4, t * 2.4, 0, 7); ctx.stroke();
    }
    ctx.fillStyle = '#39424f'; rr(x + w - 46, y + 176, 30, 34, 5); ctx.fill();
    text('⛓', x + w - 31, y + 194, 17, '#fff', 'center');
  } else {
    ctx.strokeStyle = '#9aa7ba'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + w - 24, y + 180);
    ctx.quadraticCurveTo(x + w - 4, y + 250, x + w - 18, y + 310); ctx.stroke();
  }
  // padlock on the hasp
  const lx = x + 34, ly = y + 300;
  ctx.fillStyle = '#39424f'; rr(lx - 26, ly - 34, 52, 20, 4); ctx.fill();
  if (!f.padlock) {
    ctx.strokeStyle = '#b8c2d4'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(lx, ly - 8, 17, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = grad(lx - 24, ly, lx + 24, ly + 46, [[0, '#d4af5a'], [1, '#8a6420']]);
    rr(lx - 24, ly - 6, 48, 48, 8); ctx.fill();
    ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.arc(lx, ly + 14, 6.5, 0, 7); ctx.fill();
    ctx.fillRect(lx - 3, ly + 14, 6, 13);
  } else {
    ctx.save(); ctx.translate(lx + 16, ly + 34); ctx.rotate(0.5);
    ctx.strokeStyle = '#b8c2d4'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, -16, 15, Math.PI * 1.05, Math.PI * 2.25); ctx.stroke();
    ctx.fillStyle = '#a87f2e'; rr(-21, -8, 42, 42, 8); ctx.fill();
    ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.arc(0, 10, 5.5, 0, 7); ctx.fill();
    ctx.restore();
    text('✓ padlock open', lx + 62, ly + 16, 15, '#9fe8b0', 'left', '700', 'Verdana, sans-serif');
  }
  if (f.chain) text('✓ chain free', x + w - 92, y + 160, 15, '#9fe8b0', 'left', '700', 'Verdana, sans-serif');
}

function drawDoorLeaf(x, y, w, h, f) {
  ctx.fillStyle = grad(x, y, x + w, y, [[0, '#5a3a20'], [0.5, '#6e4828'], [1, '#452b13']]);
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(x + i * w / 5, y); ctx.lineTo(x + i * w / 5, y + h); ctx.stroke();
  }
  for (const [py, ph] of [[y + 30, 150], [y + 216, 118], [y + 366, 76]]) {
    ctx.strokeStyle = '#2c1c0d'; ctx.lineWidth = 4;
    rr(x + 24, py, w - 48, ph, 6); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,201,106,.28)'; ctx.lineWidth = 2;
    rr(x + 32, py + 8, w - 64, ph - 16, 5); ctx.stroke();
  }
  // handle + keyhole plate
  const hx = x + w - 42, hy = y + 258;
  ctx.fillStyle = '#39424f'; rr(hx - 13, hy - 34, 26, 86, 9); ctx.fill();
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 3; rr(hx - 13, hy - 34, 26, 86, 9); ctx.stroke();
  ctx.fillStyle = grad(hx - 8, hy, hx + 40, hy, [[0, '#e8c96a'], [1, '#8a6420']]);
  rr(hx - 6, hy - 7, 48, 14, 7); ctx.fill();
  ctx.fillStyle = '#141a22'; ctx.beginPath(); ctx.arc(hx, hy + 30, 6, 0, 7); ctx.fill();
  ctx.fillRect(hx - 2.6, hy + 30, 5.2, 11);
}

function drawPlant() {
  const cx = 1204;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(cx, 566, 52, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = grad(cx - 38, 492, cx + 38, 492, [[0, '#8a4a2e'], [0.5, '#a85f3a'], [1, '#6e3a22']]);
  ctx.beginPath();
  ctx.moveTo(cx - 40, 492); ctx.lineTo(cx + 40, 492);
  ctx.lineTo(cx + 29, 562); ctx.lineTo(cx - 29, 562);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5c3018'; ctx.fillRect(cx - 44, 480, 88, 16);
  ctx.strokeStyle = '#2e5e3a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (i - 5) * 0.24;
    const len = 74 + (i % 4) * 16;
    const ex = cx + Math.cos(a) * len, ey = 486 + Math.sin(a) * len;
    ctx.beginPath(); ctx.moveTo(cx, 486);
    ctx.quadraticCurveTo(cx + Math.cos(a) * len * 0.5, 486 + Math.sin(a) * len * 0.7 - 16, ex, ey);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? '#3f7d4c' : '#2e5e3a';
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a + 0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 6, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
}

function drawRug() {
  const f = S.flags;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(352, 566); ctx.lineTo(848, 566); ctx.lineTo(922, 660); ctx.lineTo(288, 660);
  ctx.closePath(); ctx.clip();
  ctx.fillStyle = '#6e2434'; ctx.fillRect(280, 560, 660, 106);
  ctx.strokeStyle = '#d4af5a'; ctx.lineWidth = 4;
  ctx.strokeRect(330, 576, 540, 72);
  ctx.strokeStyle = '#31457a'; ctx.lineWidth = 7;
  ctx.strokeRect(348, 584, 504, 56);
  ctx.fillStyle = 'rgba(212,175,90,.8)';
  for (let i = 0; i < 9; i++) {
    const cx = 392 + i * 54, cy = 612;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15); ctx.lineTo(cx + 17, cy); ctx.lineTo(cx, cy + 15); ctx.lineTo(cx - 17, cy);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (!f.rug) {
    // curled corner with a glint beneath
    ctx.fillStyle = '#8a3044';
    ctx.beginPath();
    ctx.moveTo(318, 652); ctx.lineTo(402, 652); ctx.lineTo(352, 604);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c96a';
    ctx.beginPath(); ctx.arc(366, 640, 4, 0, 7); ctx.fill();
    text('✦', 366, 624, 18, '#ffe9a8', 'center');
  } else {
    ctx.fillStyle = '#8a3044';
    ctx.beginPath();
    ctx.moveTo(300, 660); ctx.lineTo(430, 660); ctx.lineTo(372, 598); ctx.lineTo(330, 598);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(330, 626, 84, 26);
  }
}

// ---------- HUD, inventory, overlays ----------
const HINT_BTN = { x: 1128, y: 9, w: 138, h: 38 };
const HELP_BTN = { x: 1036, y: 9, w: 80, h: 38 };

function drawHUD(now) {
  ctx.fillStyle = 'rgba(10,13,24,.92)'; ctx.fillRect(0, 0, W, 54);
  ctx.fillStyle = '#c9a24d'; ctx.fillRect(0, 54, W, 2.5);
  text('🕰 THE CLOCKMAKER’S STUDY', 18, 28, 19, '#f3e5c3', 'left', '700');
  const stage = progress();
  fillRR(352, 9, 470, 38, 19, 'rgba(49,69,122,.85)');
  text(`Objective ${Math.min(stage + 1, 8)}/8 · ${OBJECTIVES[stage]}`,
       587, 29, 17.5, '#eaf0ff', 'center', '700', 'Verdana, sans-serif');
  const elapsed = S.mode === 'win' ? S.finalTime
    : S.startedAt ? (now - S.startedAt) / 1000 : 0;
  text(`⏱ ${fmtTime(elapsed)}   👆 ${S.moves}`, 1018, 29, 17, '#c8d4e8', 'right', '700', 'Verdana, sans-serif');
  for (const [btn, label] of [[HELP_BTN, '? Help'], [HINT_BTN, '💡 Hint']]) {
    const hot = S.hoverBtn === label;
    fillRR(btn.x, btn.y, btn.w, btn.h, 10, hot ? '#8a6420' : '#39424f');
    ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 1.6; rr(btn.x, btn.y, btn.w, btn.h, 10); ctx.stroke();
    text(label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, 16.5, '#fff', 'center', '700', 'Verdana, sans-serif');
  }
  // lock progress pips: drawer, safe, padlock, chain
  const locks = [
    ['Drawer', S.flags.drawer], ['Safe', S.flags.safe],
    ['Padlock', S.flags.padlock], ['Chain', S.flags.chain],
  ];
  locks.forEach(([name, open], i) => {
    const x = 18 + i * 118, y = 66;
    fillRR(x, y, 108, 30, 15, open ? 'rgba(38,92,52,.9)' : 'rgba(20,26,42,.85)');
    text(`${open ? '🔓' : '🔒'} ${name}`, x + 54, y + 16, 14.5,
         open ? '#b8f2c4' : '#c8d4e8', 'center', '700', 'Verdana, sans-serif');
  });
}

function drawBottomBar(now) {
  // message strip
  ctx.fillStyle = 'rgba(10,13,24,.88)'; ctx.fillRect(0, 640, W, 80);
  ctx.fillStyle = '#c9a24d'; ctx.fillRect(0, 640, W, 2.5);
  text(S.message, 22, 664, 18.5, '#f3e5c3', 'left', '600');
  text('INVENTORY', 22, 698, 13, '#8fa3c8', 'left', '700', 'Verdana, sans-serif');
  const slots = 6;
  for (let i = 0; i < slots; i++) {
    const x = 128 + i * 118, y = 682;
    const item = S.inventory[i];
    const sel = item && S.selected === item;
    fillRR(x, y, 108, 32, 9, sel ? '#8a6420' : 'rgba(57,66,79,.75)');
    ctx.strokeStyle = sel ? '#ffe9a8' : 'rgba(201,162,77,.55)';
    ctx.lineWidth = sel ? 2.6 : 1.4; rr(x, y, 108, 32, 9); ctx.stroke();
    if (item) {
      text(`${ITEMS[item].icon} ${ITEMS[item].name}`, x + 54, y + 17, 14.5,
           '#fff', 'center', '700', 'Verdana, sans-serif');
    } else {
      text('· empty ·', x + 54, y + 17, 13, '#5f6b7d', 'center', '600', 'Verdana, sans-serif');
    }
  }
  if (S.selected) {
    text(`selected: ${ITEMS[S.selected].name}`, 1258, 698, 14, '#ffe9a8', 'right', '700', 'Verdana, sans-serif');
  }
  if (now < S.toastUntil) {
    const a = Math.min(1, (S.toastUntil - now) / 500);
    ctx.globalAlpha = a;
    fillRR(490, 596, 300, 38, 19, 'rgba(38,92,52,.95)');
    text(`✦ ${S.toast}`, 640, 616, 17, '#eaffef', 'center', '700', 'Verdana, sans-serif');
    ctx.globalAlpha = 1;
  }
}

function drawHover() {
  if (S.mode !== 'play' || S.overlay) return;
  const h = S.hover || (S.focusIndex >= 0 ? visibleHotspots()[S.focusIndex] : null);
  if (!h) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,138,.95)'; ctx.lineWidth = 3;
  ctx.setLineDash([9, 7]);
  rr(h.x - 4, h.y - 4, h.w + 8, h.h + 8, 12); ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '700 16px Verdana, sans-serif';
  const tw = ctx.measureText(h.label).width + 30;
  const lx = Math.max(8, Math.min(W - tw - 8, h.x + h.w / 2 - tw / 2));
  const ly = h.y > 150 ? h.y - 42 : h.y + h.h + 10;
  fillRR(lx, ly, tw, 32, 16, 'rgba(10,13,24,.94)');
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 1.6; rr(lx, ly, tw, 32, 16); ctx.stroke();
  text(h.label, lx + tw / 2, ly + 17, 16, '#ffe9a8', 'center', '700', 'Verdana, sans-serif');
  ctx.restore();
}

function drawKeypad(now) {
  ctx.fillStyle = 'rgba(4,6,14,.72)'; ctx.fillRect(0, 0, W, H);
  const x = 440, y = 96, w = 400, h = 500;
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(x + 10, y + 14, w, h, 18); ctx.fill();
  ctx.fillStyle = grad(x, y, x + w, y + h, [[0, '#5b6675'], [0.5, '#454f5e'], [1, '#2c343f']]);
  rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#1d232e'; ctx.lineWidth = 4; rr(x + 12, y + 12, w - 24, h - 24, 13); ctx.stroke();
  for (const [bx, by] of [[x + 26, y + 26], [x + w - 26, y + 26], [x + 26, y + h - 26], [x + w - 26, y + h - 26]]) {
    ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.arc(bx, by, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = '#9aa7ba'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx - 4, by); ctx.lineTo(bx + 4, by); ctx.stroke();
  }
  shadowText('WALL SAFE', x + w / 2, y + 52, 30, '#e8eef8');
  text('four-digit code · type or click · Esc to step back',
       x + w / 2, y + 84, 15, '#aebdd4', 'center', '600', 'Verdana, sans-serif');
  const flash = now < S.codeFlash;
  fillRR(x + 70, y + 104, w - 140, 64, 10, flash ? '#5c1f2e' : '#0c1420');
  ctx.strokeStyle = flash ? '#ff7a8a' : '#3f9d63'; ctx.lineWidth = 2.4;
  rr(x + 70, y + 104, w - 140, 64, 10); ctx.stroke();
  const shown = (S.code + '····').slice(0, 4).split('').join('  ');
  text(shown, x + w / 2, y + 138, 40, flash ? '#ffb3bc' : '#9fe8b0',
       'center', '700', 'Consolas, monospace');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
  keys.forEach((k, i) => {
    const kx = x + 70 + (i % 3) * 92, ky = y + 192 + Math.floor(i / 3) * 72;
    const hot = S.hoverKey === k;
    fillRR(kx, ky, 80, 60, 12, hot ? '#8a6420' : '#20262f');
    ctx.strokeStyle = '#9aa7ba'; ctx.lineWidth = 1.8; rr(kx, ky, 80, 60, 12); ctx.stroke();
    text(k, kx + 40, ky + 32, 27, '#fff', 'center', '700', 'Verdana, sans-serif');
  });
}

function drawNote() {
  ctx.fillStyle = 'rgba(4,6,14,.72)'; ctx.fillRect(0, 0, W, H);
  const x = 390, y = 168, w = 500, h = 330;
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.02); ctx.translate(-x - w / 2, -y - h / 2);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; rr(x + 8, y + 12, w, h, 6); ctx.fill();
  ctx.fillStyle = grad(x, y, x, y + h, [[0, '#f6ecd2'], [1, '#e6d5ae']]);
  rr(x, y, w, h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(138,122,92,.5)'; ctx.lineWidth = 1.4;
  for (let ly = y + 92; ly < y + h - 34; ly += 44) {
    ctx.beginPath(); ctx.moveTo(x + 44, ly); ctx.lineTo(x + w - 44, ly); ctx.stroke();
  }
  text('— torn card —', x + w / 2, y + 48, 20, '#8a6a2f', 'center', '700');
  const lines = [
    '“The safe behind my portrait',
    'keeps the iron key. Its code is',
    'the time my clock stopped —',
    'four digits, no colon.',
    'You have been looking at it',
    'since you walked in.”',
  ];
  lines.forEach((line, i) =>
    text(line, x + w / 2, y + 108 + i * 40, 25, '#3a2c18', 'center', '600'));
  ctx.restore();
  text('click anywhere to put the card away', 640, 556, 16, '#c8d4e8', 'center', '600', 'Verdana, sans-serif');
}

function drawHelp() {
  ctx.fillStyle = 'rgba(4,6,14,.78)'; ctx.fillRect(0, 0, W, H);
  const x = 340, y = 130, w = 600, h = 430;
  fillRR(x, y, w, h, 18, '#141a2c');
  ctx.strokeStyle = '#c9a24d'; ctx.lineWidth = 2.4; rr(x, y, w, h, 18); ctx.stroke();
  shadowText('HOW TO ESCAPE', 640, y + 52, 32, '#f3e5c3');
  const lines = [
    '🖱  Click anything that glows — rug, clock, painting, door…',
    '🎒  Found items land in your inventory; click one to select it.',
    '🔒  Three locks stand between you and dawn: drawer, safe, door.',
    '🕰  The clue is hiding in plain sight, on the clock’s face.',
    '💡  Stuck? The Hint button always knows the next step.',
    '⌨  Tab / ← → cycle hotspots, Enter uses one, H hints, Esc closes.',
  ];
  lines.forEach((line, i) =>
    text(line, x + 52, y + 122 + i * 46, 19.5, '#eaf0ff', 'left', '600', 'Verdana, sans-serif'));
  text('click anywhere to return to the study', 640, y + h - 36, 16, '#8fa3c8', 'center', '600', 'Verdana, sans-serif');
}

function drawTitle(now) {
  ctx.fillStyle = 'rgba(6,8,18,.62)'; ctx.fillRect(0, 0, W, H);
  const pulse = 1 + Math.sin(now / 620) * 0.012;
  ctx.save(); ctx.translate(640, 252); ctx.scale(pulse, pulse); ctx.translate(-640, -252);
  shadowText('THE CLOCKMAKER’S', 640, 196, 66, '#f3e5c3');
  shadowText('STUDY', 640, 272, 92, '#ffd98a');
  ctx.restore();
  text('🕰  an escape room in one moonlit room  🕰', 640, 348, 22, '#c8d4e8', 'center', '600');
  text('Three locks. One stopped clock. A clue hiding in plain sight.',
       640, 388, 21, '#eaf0ff', 'center', '600');
  const bx = 490, by = 430, bw = 300, bh = 64;
  const hot = S.hoverBtn === 'start';
  fillRR(bx, by, bw, bh, 32, hot ? '#a87f2e' : '#8a6420');
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.6; rr(bx, by, bw, bh, 32); ctx.stroke();
  text('▶  START ESCAPING', 640, by + bh / 2 + 1, 24, '#fff', 'center', '700', 'Verdana, sans-serif');
  text('mouse + keyboard · click to search · H for a hint · no timer pressure, just pride',
       640, 540, 16.5, '#8fa3c8', 'center', '600', 'Verdana, sans-serif');
}

function drawWin(now) {
  ctx.fillStyle = 'rgba(20,10,4,.38)'; ctx.fillRect(0, 0, W, H);
  const x = 300, y = 140, w = 680, h = 400;
  fillRR(x, y, w, h, 22, 'rgba(16,20,36,.94)');
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3; rr(x, y, w, h, 22); ctx.stroke();
  shadowText('🌅  YOU ESCAPED!', 640, y + 74, 54, '#ffd98a');
  text('The chain rattles, the padlock drops, and dawn takes the study.',
       640, y + 132, 20, '#eaf0ff', 'center', '600');
  const grade = S.finalTime < 240 && S.hintsUsed === 0 ? 'S — Master locksmith'
    : S.finalTime < 420 ? 'A — Clockmaker’s equal'
    : S.finalTime < 720 ? 'B — Dawn, just in time' : 'C — Out, eventually';
  const rows = [
    ['⏱  Escape time', fmtTime(S.finalTime)],
    ['👆  Searches & clicks', String(S.moves)],
    ['💡  Hints used', String(S.hintsUsed)],
    ['🏅  Grade', grade],
  ];
  rows.forEach(([k, v], i) => {
    text(k, x + 120, y + 184 + i * 40, 20, '#c8d4e8', 'left', '600', 'Verdana, sans-serif');
    text(v, x + w - 120, y + 184 + i * 40, 20, '#ffe9a8', 'right', '700', 'Verdana, sans-serif');
  });
  const bx = 500, by = y + h - 64, bw = 280, bh = 48;
  fillRR(bx, by, bw, bh, 24, S.hoverBtn === 'again' ? '#a87f2e' : '#8a6420');
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.4; rr(bx, by, bw, bh, 24); ctx.stroke();
  text('↻  PLAY AGAIN', 640, by + bh / 2 + 1, 20, '#fff', 'center', '700', 'Verdana, sans-serif');
}

function drawSparks() {
  for (const p of S.sparks) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = `hsl(${p.hue} 90% 68%)`;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 * p.life + 0.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  S.sparks = S.sparks.filter(p => p.life > 0);
  for (const p of S.sparks) { p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.022; }
}

// ---------- input ----------
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * W / rect.width,
    y: (ev.clientY - rect.top) * H / rect.height,
  };
}
function inRect(mx, my, r) { return mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h; }
const START_BTN = { x: 490, y: 430, w: 300, h: 64 };
const AGAIN_BTN = { x: 500, y: 476, w: 280, h: 48 };
function keypadKeyAt(mx, my) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
  for (let i = 0; i < keys.length; i++) {
    const kx = 440 + 70 + (i % 3) * 92, ky = 96 + 192 + Math.floor(i / 3) * 72;
    if (mx >= kx && mx <= kx + 80 && my >= ky && my <= ky + 60) return keys[i];
  }
  return null;
}

canvas.addEventListener('mousemove', ev => {
  const { x, y } = canvasPos(ev);
  S.hoverBtn = null; S.hoverKey = null; S.hover = null;
  if (S.mode === 'title' && inRect(x, y, START_BTN)) S.hoverBtn = 'start';
  else if (S.mode === 'win' && inRect(x, y, AGAIN_BTN)) S.hoverBtn = 'again';
  else if (S.overlay === 'keypad') S.hoverKey = keypadKeyAt(x, y);
  else if (S.mode === 'play' && !S.overlay) {
    if (inRect(x, y, HINT_BTN)) S.hoverBtn = '💡 Hint';
    else if (inRect(x, y, HELP_BTN)) S.hoverBtn = '? Help';
    else S.hover = hotspotAt(x, y);
  }
  canvas.style.cursor =
    (S.hover || S.hoverBtn || S.hoverKey) ? 'pointer' : 'default';
});

canvas.addEventListener('click', ev => {
  const { x, y } = canvasPos(ev);
  if (S.mode === 'title') { if (inRect(x, y, START_BTN)) startGame(); return; }
  if (S.mode === 'win') { if (inRect(x, y, AGAIN_BTN)) startGame(); return; }
  if (S.overlay === 'keypad') {
    const k = keypadKeyAt(x, y);
    if (k) pressKeypad(k);
    else if (x < 440 || x > 840 || y < 96 || y > 596) S.overlay = null;
    return;
  }
  if (S.overlay) { S.overlay = null; sfx.click(); return; }
  if (inRect(x, y, HINT_BTN)) { useHint(); return; }
  if (inRect(x, y, HELP_BTN)) { S.overlay = 'help'; sfx.click(); return; }
  // inventory selection
  if (y >= 682 && y <= 714) {
    for (let i = 0; i < S.inventory.length; i++) {
      const ix = 128 + i * 118;
      if (x >= ix && x <= ix + 108) {
        const item = S.inventory[i];
        S.selected = item;
        if (item === 'note') S.overlay = 'note';
        else say(`${ITEMS[item].name} in hand. Now click where it belongs.`);
        sfx.click();
        return;
      }
    }
  }
  const h = hotspotAt(x, y);
  if (h) act(h.id);
});

window.addEventListener('keydown', ev => {
  const key = ev.key;
  if (S.mode === 'title') { if (key === 'Enter' || key === ' ') startGame(); return; }
  if (S.mode === 'win') { if (key === 'Enter' || key === 'r' || key === 'R') startGame(); return; }
  if (S.overlay === 'keypad') {
    if (/^[0-9]$/.test(key)) pressKeypad(key);
    else if (key === 'Backspace') pressKeypad('⌫');
    else if (key === 'Escape') S.overlay = null;
    return;
  }
  if (S.overlay) { if (key === 'Escape' || key === 'Enter') S.overlay = null; return; }
  if (key === 'h' || key === 'H') { useHint(); return; }
  if (key === 'Tab' || key === 'ArrowRight' || key === 'ArrowLeft') {
    ev.preventDefault();
    const list = visibleHotspots();
    const dir = key === 'ArrowLeft' ? -1 : 1;
    S.focusIndex = (S.focusIndex + dir + list.length) % list.length;
    S.hover = null;
    say(list[S.focusIndex].label + ' — press Enter to search it.');
    return;
  }
  if (key === 'Enter' && S.focusIndex >= 0) {
    const list = visibleHotspots();
    if (list[S.focusIndex]) act(list[S.focusIndex].id);
  }
});

// ---------- main loop ----------
function frame(now) {
  ctx.clearRect(0, 0, W, H);
  drawRoom(now);
  if (S.mode !== 'title') { drawHUD(now); drawBottomBar(now); }
  drawHover();
  drawSparks();
  if (S.overlay === 'keypad') drawKeypad(now);
  else if (S.overlay === 'note') drawNote();
  else if (S.overlay === 'help') drawHelp();
  if (S.mode === 'title') drawTitle(now);
  if (S.mode === 'win') drawWin(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// exposed for automated smoke tests
window.__escape = S;
Object.defineProperty(window, '__escapeState', { get: () => S });
