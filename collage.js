// The collage of widgets. Take one and the others make room, each in another size and shape. Nothing here runs until somebody touches it.
import { arrange, settle, shape } from '/mosaic.js?105cca14';

const EDGE = 30, board = document.querySelector('[data-board]'), still = matchMedia('(prefers-reduced-motion: reduce)');
const widgets = [...board.children], rest = widgets.map(el => el.innerHTML);
let GAP = 10, pieces = null, W = 0, H = 0, least = 90, held = null, frame = 0, last = 0;

/** From now on the script places the widgets, starting where the page has put them. */
function wake() {
  if (pieces) return;
  const box = board.getBoundingClientRect();
  W = box.width; H = box.height; GAP = parseFloat(getComputedStyle(board).getPropertyValue('--gap')); least = Math.max(84, Math.min(104, H / 9));
  pieces = widgets.filter(el => el.offsetWidth).map(el => {
    const b = el.getBoundingClientRect(), img = el.querySelector('img');
    const now = [b.left - box.left - GAP / 2, b.top - box.top - GAP / 2, b.width + GAP, b.height + GAP];
    return { el, now, to: [...now], speed: [0, 0, 0, 0], shape: (img.currentSrc || img.src).match(/-([sl]\d)\./)?.[1], force: 210, drag: 23 };
  });
  for (const p of pieces) { const img = p.el.querySelector('img'); img.src = address(p, p.shape); p.el.replaceChildren(img); put(p); }
  board.classList.add('live');
}

/** Another width of the page has another collage, so everything goes back to its place. */
function sleep() {
  if (!pieces) return;
  cancelAnimationFrame(frame); frame = 0; held = null; pieces = null;
  board.classList.remove('live');
  widgets.forEach((el, i) => { el.removeAttribute('data-held'); el.removeAttribute('data-at'); for (const key of ['left', 'top', 'width', 'height']) el.style.removeProperty(key); el.innerHTML = rest[i]; });
}

const address = (p, shape) => `/pictures/b-${p.el.dataset.name}-${shape}.webp`;
function put({ el, now: [x, y, w, h] }) {
  const s = el.style;
  s.left = x + GAP / 2 + 'px'; s.top = y + GAP / 2 + 'px'; s.width = Math.max(8, w - GAP) + 'px'; s.height = Math.max(8, h - GAP) + 'px';
}

/** A new shape is a new drawing. It fades in over the old one as soon as it is here. */
function draw(p) {
  const next = shape(p.to[2] - GAP, p.to[3] - GAP);
  if (next === p.shape) return;
  p.shape = next;
  const img = new Image();
  img.alt = ''; img.draggable = false; img.src = address(p, next);
  img.decode().then(() => {
    if (!pieces || p.shape !== next) return;
    const old = [...p.el.children];
    img.alt = old[0].alt; p.el.append(img);
    const done = () => old.forEach(one => one.remove());
    still.matches ? done() : img.animate({ opacity: [0, 1] }, { duration: 170, easing: 'ease-out' }).finished.then(done, done);
  }, () => {});
}

function step(time) {
  const dt = Math.min(.032, (time - last) / 1000 || .016); last = time;
  let busy = false;
  for (const p of pieces) {
    if (held?.p === p && held.active) { put(p); continue; }
    let moves = false;
    for (let i = 0; i < 4; i++) {
      const off = p.to[i] - p.now[i];
      if (still.matches) { p.now[i] = p.to[i]; p.speed[i] = 0; moves ||= off !== 0; continue; }
      // Two halves of a step keep a stiff spring calm on a slow screen.
      for (let n = 0; n < 2; n++) { p.speed[i] += ((p.to[i] - p.now[i]) * p.force - p.speed[i] * p.drag) * dt / 2; p.now[i] += p.speed[i] * dt / 2; }
      if (Math.abs(off) > .2 || Math.abs(p.speed[i]) > 3) moves = true; else p.now[i] = p.to[i];
    }
    if (moves) busy = true;
    put(p);
  }
  frame = busy || held?.active ? requestAnimationFrame(step) : 0;
}
const go = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); } };

/** Everybody else finds a new place around the held widget. Sizes are drawn anew each time, which is the fun of it. */
function part(p, slot) {
  const others = pieces.filter(q => q !== p), typical = W * H / pieces.length;
  const some = near => 1 + (Math.random() - .5) * near;
  const ask = (spread, strict, near = 0) => arrange(others.map(q => {
    const [x, y, w, h] = q.to;
    return { q, x: x + w / 2, y: y + h / 2, weight: Math.exp(Math.log(w * h / typical) * .45 + (Math.random() - .5) * spread), calm: .006 };
  }), W, H, { hold: near ? settle({ ...slot, w: slot.w * some(near), h: slot.h * some(near) }, W, H, least) : slot, gap: GAP, least, strict, tries: 90 });
  // Sizes far apart are the most fun. Where they leave a widget too narrow or too thin, calmer ones and longer lines are allowed.
  let found = ask(1.5, .4);
  for (const [spread, strict, near] of [[1, .1, 0], [.6, .02, .12], [.4, 0, .25], [.3, 0, .35]]) { if (found?.poor <= 1) break; const again = ask(spread, strict, near); if (again && (!found || again.poor < found.poor)) found = again; }
  if (!found || found.poor > 1.6) return false;
  for (const { item: { q }, x, y, w, h } of found.places) {
    q.to = [x, y, w, h]; q.force = 150 + Math.random() * 130; q.drag = Math.sqrt(q.force) * (1.45 + Math.random() * .3);
    draw(q);
  }
  const s = found.hold; p.to = [s.x, s.y, s.w, s.h];
  go();
  return true;
}

/** The widget under a point. A round corner does not feel the pointer itself, and a corner is exactly what people take. */
const under = (target, x, y) => target.closest('[data-board] > *') || widgets.find(el => { const b = el.getBoundingClientRect(), g = GAP / 2; return b.width && x >= b.left - g && x <= b.right + g && y >= b.top - g && y <= b.bottom + g; });
const corner = (el, x, y) => {
  const b = el.getBoundingClientRect(), near = Math.min(EDGE, b.width / 4, b.height / 3), dx = x - b.left < near ? 'w' : b.right - x < near ? 'e' : '', dy = y - b.top < near ? 'n' : b.bottom - y < near ? 's' : '';
  return dx && dy ? dy + dx : '';
};

function take(el, x, y, at) {
  wake();
  const p = pieces.find(q => q.el === el);
  if (!p) return;
  for (const q of widgets) q.removeAttribute('data-held');
  held = { p, at, x, y, from: [...p.now], slot: [...p.to], when: 0, active: true };
  el.dataset.held = ''; if (at) el.dataset.at = at;
  board.dataset.pull = at || 'move';
  go();
}

function pull(x, y) {
  const { p, at, from } = held, dx = x - held.x, dy = y - held.y;
  let [l, t, w, h] = from;
  if (at) {
    // Never taller than wide: a curve over time needs width.
    w = Math.max(least, Math.min(W > 600 ? W * .5 : W, w + (at[1] === 'e' ? dx : -dx))); h = Math.max(least, Math.min(H * .6, h + (at[0] === 's' ? dy : -dy)));
    if (at[1] === 'w') { w = Math.min(w, l + from[2]); l += from[2] - w; } else w = Math.min(w, W - l);
    h = Math.min(h, w); if (w / h > 2.85) h = w / 2.85;
    if (at[0] === 'n') { h = Math.min(h, t + from[3]); t += from[3] - h; } else h = Math.min(h, H - t);
  } else { l = Math.max(-w * .2, Math.min(W - w * .8, l + dx)); t = Math.max(-h * .2, Math.min(H - h * .8, t + dy)); }
  p.now = [l, t, w, h];
  const slot = settle({ x: l, y: t, w, h }, W, H, least), want = [slot.x, slot.y, slot.w, slot.h];
  const moved = Math.max(...want.map((v, i) => Math.abs(v - held.slot[i]))), time = performance.now();
  if (moved > least * .42 && time - held.when > 170 && part(p, slot)) { held.slot = want; held.when = time; }
  if (at) { const to = p.to; p.to = p.now; draw(p); p.to = to; }
  go();
}

function drop() {
  const { p } = held;
  held.active = false; p.force = 260; p.drag = 24; p.speed = [0, 0, 0, 0];
  draw(p); held = null; delete board.dataset.pull; go();
}

// A mouse pulls at once. A finger scrolls the page, so it has to rest on a widget first, as on a home screen.
let quiet = false, touch = null;
board.addEventListener('pointerdown', down => {
  const el = under(down.target, down.clientX, down.clientY);
  if (!el || down.button || down.pointerType === 'touch') return;
  const at = corner(el, down.clientX, down.clientY);
  const move = e => {
    if (!held && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 4) { take(el, down.clientX, down.clientY, at); quiet = true; }
    if (held) pull(e.clientX, e.clientY);
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (held) drop(); setTimeout(() => quiet = false); };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
board.addEventListener('pointermove', e => {
  if (held || e.pointerType === 'touch') return;
  const el = under(e.target, e.clientX, e.clientY), at = el && corner(el, e.clientX, e.clientY);
  for (const one of widgets) if (one !== el || !at) one.removeAttribute('data-at');
  if (at) el.dataset.at = at;
  board.style.cursor = at ? (at === 'nw' || at === 'se' ? 'nwse-resize' : 'nesw-resize') : '';
});
board.addEventListener('touchstart', e => {
  clearTimeout(touch?.timer); touch = null;
  const { clientX: x, clientY: y } = e.touches[0], el = under(e.target, x, y);
  if (!el || e.touches.length > 1) return;
  const at = corner(el, x, y);
  const begin = () => { take(el, x, y, at); quiet = true; navigator.vibrate?.(12); };
  touch = { x, y };
  // The widget that was held last shows its corners and answers without waiting.
  if ('held' in el.dataset) { e.preventDefault(); touch.ready = begin; } else {
    // A busy phone may be late with a swipe that has begun already, so one more frame has to pass.
    const mine = touch; touch.timer = setTimeout(() => requestAnimationFrame(() => { if (touch === mine && !mine.swipe) begin(); }), 260);
  }
}, { passive: false });
board.addEventListener('touchmove', e => {
  if (!touch) return;
  const { clientX: x, clientY: y } = e.touches[0], far = Math.hypot(x - touch.x, y - touch.y) > 8;
  if (!held && touch.ready && far) { touch.ready(); touch.ready = null; }
  if (held) { e.preventDefault(); pull(x, y); } else if (far) { touch.swipe = true; clearTimeout(touch.timer); }
}, { passive: false });
const lift = e => {
  if (!touch) return;
  clearTimeout(touch.timer);
  if (held) { e.preventDefault(); drop(); } else if (touch.ready && e.type === 'touchend') e.target.closest('button')?.click();
  touch = null; setTimeout(() => quiet = false);
};
board.addEventListener('touchend', lift); board.addEventListener('touchcancel', lift);
board.addEventListener('contextmenu', e => { if (touch) e.preventDefault(); });
board.addEventListener('click', e => { if (quiet) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
document.addEventListener('pointerdown', e => { if (!board.contains(e.target)) for (const el of widgets) el.removeAttribute('data-held'); });

// Arrows move a widget, with Shift they change its size.
board.addEventListener('keydown', e => {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], el = e.target.closest('[data-board] > *');
  if (!by || !el) return;
  e.preventDefault(); wake();
  const p = pieces.find(q => q.el === el), [x, y, w, h] = p.to, far = least * .6;
  let slot = e.shiftKey ? { x, y, w: w + by[0] * far, h: h + by[1] * far * .7 } : { x: x + by[0] * far, y: y + by[1] * far, w, h };
  slot.w = Math.max(least, slot.w); slot.h = Math.max(least, Math.min(slot.h, slot.w, H * .7));
  slot = settle({ ...slot, x: Math.max(0, slot.x), y: Math.max(0, slot.y) }, W, H, least);
  if (part(p, slot)) { p.force = 260; p.drag = 24; draw(p); }
});

let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; sleep(); } });
