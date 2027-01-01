// The collage of widgets. Take one and the others make room, each in another size and shape. Nothing here runs until somebody touches it.
// At rest the page shows plain pictures. From the first touch on everything is painted on one sheet, which is far less work than moving
// and stretching 28 pictures, and a helper beside the page looks for places and unpacks pictures. The buttons stay where they are seen.
import { settle, shape } from '/mosaic.js?d0211510';

const EDGE = 30, FADE = 180, root = document.documentElement, board = document.querySelector('[data-board]'), still = matchMedia('(prefers-reduced-motion: reduce)');
const widgets = [...board.children];
let GAP = 10, ROUND = 20, pieces = null, W = 0, H = 0, least = 90, held = null, frame = 0, last = 0;
let sheet = null, pen = null, shade = null, scale = 1, side = 0, top = 0, line = '', ring = '', all = true;

/* The helper, and what to do without one. */
const jobs = new Map(), helpers = [];
const here = async (kind, what) => (await import('/helper.js?eda30a66'))[kind](what);
function helper(i) {
  if (helpers[i] !== undefined) return helpers[i];
  try {
    const one = helpers[i] = new Worker(new URL('/helper.js?eda30a66', import.meta.url), { type: 'module' });
    one.onmessage = ({ data }) => { jobs.get(data.id)?.ok(data.done); jobs.delete(data.id); };
    one.onerror = () => { helpers[i] = null; for (const [id, job] of jobs) if (job.i === i) { jobs.delete(id); here(job.kind, job.what).then(job.ok, () => job.ok(null)); } };
  } catch { helpers[i] = null; }
  return helpers[i];
}
let count = 0;
/** One helper looks for places, the other one unpacks pictures, so neither waits for the other. */
const ask = (kind, what) => new Promise(ok => {
  const i = kind === 'room' ? 0 : 1, one = helper(i), id = ++count;
  if (!one) { here(kind, what).then(ok, () => ok(null)); return; }
  jobs.set(id, { ok, kind, what, i }); one.postMessage({ id, kind, what });
});

const address = (el, shape) => `/pictures/b-${el.dataset.name}-${shape}.webp`, sizes = image => [image.naturalWidth || image.width, image.naturalHeight || image.height];
const seen = el => el.querySelector('img'), worn = el => (seen(el).currentSrc || seen(el).src).match(/-([sl]\d)\./)?.[1];
const ratio = () => Math.min(2, devicePixelRatio || 1);
/** Somebody is about to touch the collage, so what it needs is brought a moment before. */
let early = null;
function ready() {
  if (pieces || early) return;
  const mine = early = new Map(); helper(0);
  for (const el of widgets) if (el.offsetWidth && worn(el)) ask('picture', { name: address(el, worn(el)), w: el.offsetWidth * ratio(), h: el.offsetHeight * ratio() }).then(image => { if (image && early === mine) mine.set(el, image); });
}

/** From now on the script places and paints the widgets, starting where the page has put them. */
function wake() {
  if (pieces) return;
  const box = board.getBoundingClientRect(), style = getComputedStyle(board);
  W = box.width; H = box.height; GAP = parseFloat(style.getPropertyValue('--gap')); least = Math.max(84, Math.min(104, H / 9)); ROUND = parseFloat(getComputedStyle(widgets[0]).borderTopLeftRadius);
  // The sheet is a little larger than the board, for the shadow and a widget over the edge, and lies exactly on the pixels of the screen.
  scale = ratio(); sheet = document.createElement('canvas'); pen = sheet.getContext('2d');
  const room = Math.min(48, Math.max(0, box.left)), at = [Math.ceil((box.left - room) * scale) / scale, Math.round((box.top - 48) * scale) / scale];
  side = box.left - at[0]; top = box.top - at[1];
  sheet.width = Math.floor((W + side + room) * scale); sheet.height = Math.round((H + 96) * scale);
  sheet.style.cssText = `position:absolute;pointer-events:none;left:${-side}px;top:${-top}px;width:${sheet.width / scale}px;height:${sheet.height / scale}px`;
  pieces = widgets.filter(el => el.offsetWidth).map((el, id) => {
    const b = el.getBoundingClientRect(), img = seen(el), now = [b.left - box.left - GAP / 2, b.top - box.top - GAP / 2, b.width + GAP, b.height + GAP], shape = worn(el);
    const first = early?.get(el) || (img.complete && img.naturalWidth ? img : null);
    el.setAttribute('aria-label', img.alt);
    return { id, el, now, to: [...now], speed: [0, 0, 0, 0], bare: el.classList.contains('bare'), shape: first ? shape : '', layers: first ? [{ image: first, since: -1e9 }] : [], box: null, force: 210, drag: 23 };
  });
  shade = shadow(); all = true; early = null; tint(); paint(performance.now()); board.prepend(sheet); board.classList.add('live');
}

/** Another width of the page has another collage, so everything goes back to its place. */
function sleep() {
  if (!pieces) return;
  cancelAnimationFrame(frame); frame = 0; held = null; wish = null; pieces = null; early = null;
  sheet.remove(); board.classList.remove('live');
  for (const el of widgets) { for (const name of ['data-held', 'data-at', 'data-drawn', 'aria-label']) el.removeAttribute(name); for (const key of ['left', 'top', 'width', 'height']) el.style.removeProperty(key); }
}

/** The button of a widget stands where the widget is going to be. Only the one in the hand follows at every step. */
function put({ el }, [x, y, w, h]) {
  const s = el.style;
  s.left = x + GAP / 2 + 'px'; s.top = y + GAP / 2 + 'px'; s.width = Math.max(8, w - GAP) + 'px'; s.height = Math.max(8, h - GAP) + 'px';
}

function tint() { const style = getComputedStyle(root); line = style.getPropertyValue('--muted').trim(); ring = style.getPropertyValue('--text').trim(); }
const path = (x, y, w, h, r) => {
  pen.beginPath();
  if (pen.roundRect) { pen.roundRect(x, y, w, h, r); return; }
  pen.moveTo(x + r, y); pen.arcTo(x + w, y, x + w, y + h, r); pen.arcTo(x + w, y + h, x, y + h, r); pen.arcTo(x, y + h, x, y, r); pen.arcTo(x, y, x + w, y, r); pen.closePath();
};

/** The shadow under the widget in the hand, blurred once and stretched afterwards. */
function shadow() {
  const c = document.createElement('canvas'), p = c.getContext('2d'); c.width = 200; c.height = 150;
  p.shadowColor = '#0009'; p.shadowBlur = 30; p.shadowOffsetX = 400; p.beginPath(); p.rect(-365, 35, 130, 80); p.fill();
  return c;
}

/** Paints what has changed since the last time. Says whether a picture is still fading in. */
function paint(time) {
  const mine = held?.p ?? pieces.find(p => p.last), list = mine ? [...pieces.filter(q => q !== mine), mine] : pieces, look = [];
  let fading = false, l = 1e9, t = 1e9, r = -1e9, b = -1e9;
  const grow = box => { l = Math.min(l, box[0]); t = Math.min(t, box[1]); r = Math.max(r, box[2]); b = Math.max(b, box[3]); };
  for (const p of list) {
    const lifted = held?.p === p && !p.bare, fresh = p.layers.at(-1), part = fresh ? Math.min(1, (time - fresh.since) / FADE) : 1, pressed = p.el.getAttribute('aria-pressed') === 'true';
    let [x, y, w, h] = [p.now[0] + GAP / 2, p.now[1] + GAP / 2, Math.max(8, p.now[2] - GAP), Math.max(8, p.now[3] - GAP)];
    // What lies still lies on whole pixels, so its letters are sharp.
    if (held?.p !== p && p.speed.every(v => !v)) { const on = v => Math.round(v * scale) / scale, x2 = on(x + side + w), y2 = on(y + top + h); x = on(x + side); y = on(y + top); w = x2 - x; h = y2 - y; x -= side; y -= top; }
    if (part < 1) fading = true; else if (p.layers.length > 1) { for (const old of p.layers.splice(0, p.layers.length - 1)) old.image.close?.(); }
    const edge = lifted ? 64 : 5, box = [x - edge, y - edge, x + w + edge, y + h + edge], state = [x, y, w, h, lifted, part, pressed, fresh?.since].join();
    if (all || state !== p.state) { grow(box); if (p.box) grow(p.box); }
    p.state = state; p.box = box; look.push({ p, x, y, w, h, lifted, fresh, part, pressed, box });
  }
  all = false;
  if (l > r) return fading;
  const device = (v, off, way) => way(Math.max(0, v + off) * scale);
  l = device(l, side, Math.floor); t = device(t, top, Math.floor); r = Math.min(sheet.width, device(r, side, Math.ceil)); b = Math.min(sheet.height, device(b, top, Math.ceil));
  pen.save(); pen.setTransform(1, 0, 0, 1, 0, 0); pen.beginPath(); pen.rect(l, t, r - l, b - t); pen.clip(); pen.clearRect(l, t, r - l, b - t); pen.setTransform(scale, 0, 0, scale, side * scale, top * scale); pen.imageSmoothingQuality = 'low';
  for (const { p, x, y, w, h, lifted, fresh, part, pressed, box } of look) {
    if ((box[2] + side) * scale < l || (box[0] + side) * scale > r || (box[3] + top) * scale < t || (box[1] + top) * scale > b) continue;
    const round = Math.min(ROUND, w / 2, h / 2);
    if (lifted) pen.drawImage(shade, x - 35, y - 18, w + 70, h + 68);
    pen.save(); path(x, y, w, h, round); pen.clip();
    for (const one of p.layers) {
      const [iw, ih] = sizes(one.image), s = Math.max(w / iw, h / ih), cw = Math.min(iw, w / s), ch = Math.min(ih, h / s);
      // A curve without a background would shine through the new one, so it has to leave.
      pen.globalAlpha = one === fresh ? part : p.bare ? 1 - part : 1; pen.drawImage(one.image, (iw - cw) / 2, (ih - ch) / 2, cw, ch, x, y, w, h);
    }
    pen.restore();
    if (pressed) { pen.strokeStyle = ring; pen.lineWidth = 3; path(x - 1.5, y - 1.5, w + 3, h + 3, round + 1.5); pen.stroke(); }
    else if (!p.bare) { pen.globalAlpha = .22; pen.strokeStyle = line; pen.lineWidth = 1; path(x + .5, y + .5, w - 1, h - 1, round - .5); pen.stroke(); pen.globalAlpha = 1; }
  }
  pen.restore();
  return fading;
}

/** How well the picture of a widget fits the place it goes to: 0 is perfect. */
const place = p => held?.p === p ? p.now : p.to;
function misfit(p) {
  const [, , w, h] = place(p).map(v => v - GAP), one = p.layers.at(-1);
  if (!one) return 9;
  const [iw, ih] = sizes(one.image), size = Math.abs(Math.log(Math.max(w / iw, h / ih) * scale));
  // While everything moves, a picture may be a little too large, too small or cut off. At rest it gets exactly its size.
  const moving = held || seeking, off = Math.abs(Math.log(w / h * ih / iw));
  return shape(w, h) !== p.shape && (off > .16 || !moving) ? 1 + off : size > (moving ? .45 : .012) ? size : 0;
}
const order = p => { const [, , w, h] = place(p).map(v => Math.round(v - GAP)); return `${shape(w, h)} ${w} ${h}`; };
/** Brings new pictures, the worst fit first and a few at a time, so a slow computer skips what nobody would see. */
function dress() {
  if (!pieces) return;
  const now = pieces, list = pieces.filter(p => !p.waits && p.asked !== order(p)).map(p => [misfit(p) * (held?.p === p ? 9 : 1), p]).filter(([off]) => off).sort(([a], [b]) => b - a);
  let free = 4 - pieces.filter(p => p.waits).length;
  for (const [, p] of list) {
    if (free-- < 1) return;
    const [, , w, h] = place(p).map(v => v - GAP), next = shape(w, h); p.waits = true; p.asked = order(p);
    ask('picture', { name: address(p.el, next), w: w * scale, h: h * scale }).then(image => {
      p.waits = false;
      if (pieces !== now) { image?.close(); return; }
      if (image) {
        // Only a new shape fades in. The same picture in its right size takes the place of the old one.
        const same = next === p.shape, old = p.layers.pop(); for (const one of same && old ? [old] : p.layers.splice(0)) one.image.close?.();
        p.layers.push(...(same || !old ? [] : [old]), { image, since: still.matches || same ? count - 1e9 : performance.now() });
        p.shape = p.el.dataset.drawn = next; go();
      }
      dress();
    });
  }
}

function step(time) {
  const dt = Math.min(.032, (time - last) / 1000 || .016); last = time;
  let busy = false;
  for (const p of pieces) {
    if (held?.p === p) { put(p, p.now); continue; }
    let moves = false;
    for (let i = 0; i < 4; i++) {
      const off = p.to[i] - p.now[i];
      if (still.matches) { p.now[i] = p.to[i]; p.speed[i] = 0; moves ||= off !== 0; continue; }
      // Two halves of a step keep a stiff spring calm on a slow screen.
      for (let n = 0; n < 2; n++) { p.speed[i] += ((p.to[i] - p.now[i]) * p.force - p.speed[i] * p.drag) * dt / 2; p.now[i] += p.speed[i] * dt / 2; }
      if (Math.abs(off) > .2 || Math.abs(p.speed[i]) > 3) moves = true; else { p.now[i] = p.to[i]; p.speed[i] = 0; }
    }
    if (p.last) { put(p, p.now); if (!moves) p.last = false; }
    busy ||= moves;
  }
  const fading = paint(time);
  // A hand that rests costs nothing: the next move of it starts the steps again.
  frame = busy || fading ? requestAnimationFrame(step) : 0;
}
const go = () => { if (!frame && pieces) { last = performance.now(); frame = requestAnimationFrame(step); } };
const colors = () => { if (pieces) { tint(); all = true; go(); } };
new MutationObserver(colors).observe(root, { attributes: true, attributeFilter: ['style'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => requestAnimationFrame(colors));

/** Everybody else finds a new place around the held widget. */
async function part(p, slot) {
  const all = pieces, found = await ask('room', { who: pieces.filter(q => q !== p).map(({ id, to: [x, y, w, h] }) => ({ id, x, y, w, h })), W, H, slot, gap: GAP, least });
  if (!found || pieces !== all) return false;
  for (const { id, x, y, w, h } of found.places) {
    const q = pieces[id];
    q.to = [x, y, w, h]; q.force = 150 + Math.random() * 130; q.drag = Math.sqrt(q.force) * (1.45 + Math.random() * .3); put(q, q.to);
  }
  const s = found.hold; p.to = [s.x, s.y, s.w, s.h];
  dress(); go();
  return true;
}
let wish = null, seeking = false;
/** One search at a time, always for the newest wish. */
async function seek() {
  if (seeking) return;
  seeking = true;
  while (wish) {
    const { p, slot, before, mine } = wish, start = performance.now(); wish = null;
    if (!await part(p, slot) && mine === held) held.slot = before;
    if (held) await new Promise(ok => setTimeout(ok, 150 - performance.now() + start));
  }
  seeking = false; dress();
}

/** The widget under a point. A round corner does not feel the pointer itself, and a corner is exactly what people take. */
const under = (target, x, y) => target.closest('[data-board] > button') || widgets.find(el => { const b = el.getBoundingClientRect(), g = GAP / 2; return b.width && x >= b.left - g && x <= b.right + g && y >= b.top - g && y <= b.bottom + g; });
const corner = (el, x, y) => {
  const b = el.getBoundingClientRect(), near = Math.min(EDGE, b.width / 4, b.height / 3), dx = x - b.left < near ? 'w' : b.right - x < near ? 'e' : '', dy = y - b.top < near ? 'n' : b.bottom - y < near ? 's' : '';
  return dx && dy ? dy + dx : '';
};

function take(el, x, y, at) {
  wake();
  const p = pieces.find(q => q.el === el);
  if (!p) return;
  for (const q of widgets) q.removeAttribute('data-held');
  for (const q of pieces) q.last = false;
  held = { p, at, x, y, from: [...p.now], slot: [...p.to] };
  el.dataset.held = ''; if (at) el.dataset.at = at;
  board.dataset.pull = at || 'move';
  go();
}

function pull(x, y) {
  const { p, at, from } = held, dx = x - held.x, dy = y - held.y;
  let [l, t, w, h] = from;
  if (at) {
    // By itself no widget gets taller than wide. Who wants a tall one pulls it, up to twice as high as wide.
    const fit = (w, h) => [w, Math.max(w / 2.85, Math.min(w * 2.1, h))];
    w = Math.max(least, Math.min(W > 600 ? W * .5 : W, w + (at[1] === 'e' ? dx : -dx))); h = Math.max(least, Math.min(H * .6, h + (at[0] === 's' ? dy : -dy)));
    if (at[1] === 'w') { w = Math.min(w, l + from[2]); l += from[2] - w; } else w = Math.min(w, W - l);
    [w, h] = fit(w, h);
    if (at[0] === 'n') { h = Math.min(h, t + from[3]); t += from[3] - h; } else h = Math.min(h, H - t);
  } else {
    const over = (size, room) => Math.min(size * .2, room);
    l = Math.max(-over(w, side), Math.min(W - w + over(w, side), l + dx)); t = Math.max(-over(h, 40), Math.min(H - h + over(h, 40), t + dy));
  }
  p.now = [l, t, w, h];
  hope(least * .42);
  if (at) dress();
  go();
}

/** Asks for room where the widget is now, when it has gone far enough since the last time. */
function hope(far) {
  const { p } = held, [x, y, w, h] = p.now, slot = settle({ x, y, w, h }, W, H, least), want = [slot.x, slot.y, slot.w, slot.h];
  if (Math.max(...want.map((v, i) => Math.abs(v - held.slot[i]))) > far) { wish = { p, slot, before: wish?.before ?? held.slot, mine: held }; held.slot = want; seek(); }
}

function drop() {
  const { p, at } = held;
  // A size was chosen on purpose, so it counts to the last step. A place is the one that has opened already.
  if (at) hope(8);
  p.force = 260; p.drag = 24; p.speed = [0, 0, 0, 0]; p.last = true;
  held = null; delete board.dataset.pull; dress(); go();
}

// A mouse pulls at once. A finger scrolls the page, so it has to rest on a widget first, as on a home screen.
let quiet = false, touch = null;
board.addEventListener('pointerenter', ready); board.addEventListener('focusin', ready); board.addEventListener('touchstart', ready, { passive: true });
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
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], el = e.target.closest('[data-board] > button');
  if (!by || !el) return;
  e.preventDefault(); wake();
  const p = pieces.find(q => q.el === el), [x, y, w, h] = p.to, far = least * .6;
  let slot = e.shiftKey ? { x, y, w: w + by[0] * far, h: h + by[1] * far * .7 } : { x: x + by[0] * far, y: y + by[1] * far, w, h };
  slot.w = Math.max(least, slot.w); slot.h = Math.max(least, slot.w / 2.85, Math.min(slot.h, slot.w * 2.1, H * .6));
  slot = settle({ ...slot, x: Math.max(0, slot.x), y: Math.max(0, slot.y) }, W, H, least);
  p.force = 260; p.drag = 24; for (const q of pieces) q.last = q === p;
  wish = { p, slot }; seek();
});

let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; sleep(); } });
