// The chart of the first screen: a real, small Daily Curve. Sample numbers live only in this page.
import { Dotty } from '/dotty.js?87ec7123';

const DAY = 86400000;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** A smooth line through every entry that never swings past one (Fritsch and Carlson). */
export function slopes(p) {
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] ?? 0 : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return m;
}
export function trace(p, piece = 3) {
  if (p.length < 2) return p;
  const m = slopes(p), out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1], h = bx - ax, steps = Math.max(1, Math.ceil(h / piece));
    for (let k = i ? 1 : 0; k <= steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      out.push([ax + h * t, (2 * t3 - 3 * t2 + 1) * ay + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * by + (t3 - t2) * h * m[i + 1]]);
    }
  }
  return out;
}
function step(span, count) {
  const rough = span / count, power = 10 ** Math.floor(Math.log10(rough));
  return power * [1, 2, 2.5, 5, 10].find(f => f * power >= rough);
}

export class LiveCurve {
  constructor(canvas, entries) {
    Object.assign(this, { canvas, entries, c: canvas.getContext('2d') });
    this.locale = document.documentElement.lang;
    this.hit = document.querySelector('[data-dot]');
    this.colors();
    this.view = this.want();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([seen]) => { this.seen = seen.isIntersecting; this.run(); }).observe(canvas);
    this.fingers();
    setTimeout(() => this.rouse(), 1600);
  }
  colors() { this.ink = Object.fromEntries(['field', 'start', 'line', 'dot', 'text', 'muted', 'average'].map(k => [k, css('--' + k)])); this.paint?.(); }

  /** The window of time and values that the entries need. */
  want() {
    const all = this.entries, first = all[0].at, last = Math.max(all.at(-1).at, first + DAY);
    const values = all.map(e => e.value);
    let low = Math.min(...values), high = Math.max(...values), pad = (high - low || Math.abs(low) || 1) * .1;
    return { from: first, to: last + (last - first) * .02, low: low - pad, high: high + pad };
  }
  resize() {
    const box = this.canvas.getBoundingClientRect(), dense = Math.min(3, devicePixelRatio || 1);
    if (!box.width) return;
    this.width = box.width; this.height = box.height;
    this.canvas.width = Math.round(box.width * dense); this.canvas.height = Math.round(box.height * dense);
    this.dense = dense;
    const narrow = box.width < 1100, copy = document.querySelector('[data-copy]').getBoundingClientRect(), last = document.querySelector('[data-act]').getBoundingClientRect();
    this.plot = { left: 0, right: this.width - (narrow ? 58 : Math.max(96, this.width * .09)), top: narrow ? 30 : 64, bottom: this.height - 44 };
    // On a wide page the line starts under the words and climbs beside them.
    this.words = narrow ? null : { right: copy.right - box.left + 24, bottom: last.bottom - box.top + 28 };
    this.lay();
  }
  x(at) { const v = this.view, p = this.plot; return p.left + (at - v.from) / (v.to - v.from) * (p.right - p.left); }
  y(value) { const v = this.view, p = this.plot; return p.bottom - (value - v.low) / (v.high - v.low) * (p.bottom - p.top); }
  lay(quiet) {
    if (this.words) this.clear();
    this.points = this.entries.map(e => [this.x(e.at), this.y(e.value)]);
    this.curve = trace(this.points);
    if (quiet) return;
    const bounds = { left: 0, top: 0, right: this.width, bottom: this.height };
    if (this.dot) this.dot.on(this.curve, bounds); else this.dot = new Dotty(this.curve, 6.2, bounds);
    if (!this.glide) this.tag = this.room();
    this.paint();
  }
  /** Where the name and the value fit without touching the curve: beside the dot, else the next free place. */
  room() {
    const { c, plot, points } = this, big = this.words ? 44 : 34, right = points.at(-1)[0] - (this.words ? 40 : 30);
    c.font = `700 ${big}px ${css('--face')}`;
    const width = Math.max(c.measureText(this.number().format(this.entries.at(-1).value)).width, 90);
    for (const top of [plot.top + 8, plot.top - big - 26]) if (top > 24) for (let end = right; end - width > (this.words ? this.words.right + 20 : 20); end -= 12)
      if (this.curve.every(([x, y]) => x < end - width - 14 || x > end + 14 || y > top + big + 26)) return { x: end, y: top, on: 1, width };
    return { x: right, y: plot.top + 8, on: 0, width };
  }
  number() { return new Intl.NumberFormat(this.locale, { maximumFractionDigits: 2 }); }
  /** Lowers the top of the chart until the line does not run into the words. */
  clear() {
    const v = this.view, span = v.high - v.low, at = v.from + (this.words.right - this.plot.left) / (this.plot.right - this.plot.left) * (v.to - v.from);
    const values = this.entries.filter(e => e.at <= at).map(e => e.value);
    const share = Math.max(.05, (Math.max(...values) - v.low) / span);
    this.plot.top = Math.max(64, Math.min(this.plot.bottom - 160, this.plot.bottom - (this.plot.bottom - this.words.bottom) / share));
  }
  /** A new entry: the page of time makes room and the dot moves on. */
  add(value) {
    const last = this.entries.at(-1);
    this.dot.sleep();
    const at = last.at + 2 * DAY;
    this.entries.push({ at, value: last.value });
    this.glide = { t: 0, from: { ...this.view }, start: last.value, value };
    const after = [...this.entries]; after[after.length - 1] = { at, value };
    // The final picture is laid out once to know where the words will stand.
    const held = this.entries, view = this.view, g = this.glide, tag = this.tag;
    this.entries = after; g.to = this.want(); this.view = { ...g.to }; this.lay(true); g.tag = [tag, this.room()];
    this.entries = held; this.view = view; this.lay(true);
    if (calm.matches) this.glide.t = 1;
    this.run();
  }
  scale(share) {
    this.entries = this.entries.map(e => ({ at: e.at, value: e.value * share }));
    this.view.low *= share; this.view.high *= share;
    this.lay();
  }
  rouse() {
    if (!calm.matches && this.seen && this.dot.state === 'asleep') { this.dot.wake(); this.run(); }
    setTimeout(() => this.rouse(), 26000);
  }
  run() { if (!this.running && this.seen) { this.running = true; this.before = 0; requestAnimationFrame(now => this.frame(now)); } }
  frame(now) {
    const seconds = this.before ? Math.min(.05, (now - this.before) / 1000) : 1 / 60;
    this.before = now;
    if (this.glide) {
      const g = this.glide;
      g.t = Math.min(1, g.t + seconds / .75);
      const f = 1 - (1 - g.t) ** 3;
      for (const k of ['from', 'to', 'low', 'high']) this.view[k] = g.from[k] + (g.to[k] - g.from[k]) * f;
      this.entries.at(-1).value = g.start + (g.value - g.start) * f;
      const [a, b] = g.tag;
      this.tag = { width: b.width, x: a.x + (b.x - a.x) * f, y: a.on ? a.y + (b.y - a.y) * f : b.y, on: a.on + (b.on - a.on) * f };
      if (g.t >= 1) { this.entries.at(-1).value = g.value; this.glide = null; }
      this.lay();
    }
    this.dot.step(seconds);
    this.paint();
    if (this.seen && (this.glide || this.dot.state !== 'asleep')) requestAnimationFrame(next => this.frame(next)); else this.running = false;
  }
  paint() {
    if (!this.plot || !this.dot) return;
    const { c, ink, plot, width, height, curve, view } = this;
    c.setTransform(this.dense, 0, 0, this.dense, 0, 0);
    c.clearRect(0, 0, width, height);
    const size = width < 1100 ? 12 : 13;
    c.font = `${size}px ${css('--face')}`;
    c.textBaseline = 'middle';
    // Values: only the lines a person would draw.
    const gap = step(view.high - view.low, height > 420 ? 5 : 4), number = this.number();
    c.lineWidth = 1;
    for (let v = Math.ceil(view.low / gap) * gap; v <= view.high; v += gap) {
      const y = Math.round(this.y(v)) + .5;
      if (y < plot.top - 6) continue;
      c.strokeStyle = ink.muted; c.globalAlpha = .16; c.beginPath();
      c.moveTo(this.words && y < this.words.bottom ? this.words.right : plot.left, y); c.lineTo(plot.right, y); c.stroke();
      c.globalAlpha = 1; c.fillStyle = ink.muted; c.textAlign = 'left'; c.fillText(number.format(Math.round(v * 100) / 100 + 0), plot.right + 14, y);
    }
    const date = new Intl.DateTimeFormat(this.locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }), days = (view.to - view.from) / DAY;
    const every = Math.max(1, Math.ceil(days / Math.max(2, Math.floor(width / (width < 1100 ? 110 : 150)))));
    c.textAlign = 'center';
    for (let i = 1; i < days; i++) if (i % every === 0) {
      const x = this.x(view.from + i * DAY), label = date.format(view.from + i * DAY), half = c.measureText(label).width / 2;
      if (x - half > 12 && x + half < width - 8) c.fillText(label, x, plot.bottom + 24);
    }
    const path = new Path2D(); curve.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
    const under = new Path2D(path); under.lineTo(curve.at(-1)[0], plot.bottom); under.lineTo(curve[0][0], plot.bottom); under.closePath();
    const shade = c.createLinearGradient(0, Math.min(...curve.map(p => p[1])), 0, plot.bottom);
    shade.addColorStop(0, ink.line + '2e'); shade.addColorStop(1, ink.line + '00');
    c.fillStyle = shade; c.fill(under);
    const stroke = c.createLinearGradient(curve[0][0], 0, curve.at(-1)[0], 0);
    stroke.addColorStop(0, ink.start); stroke.addColorStop(.72, ink.line); stroke.addColorStop(1, ink.dot);
    c.strokeStyle = stroke; c.lineWidth = width < 1100 ? 3 : 4; c.lineCap = c.lineJoin = 'round'; c.stroke(path);
    if (this.tag.on > .01) {
      const big = this.words ? 44 : 34, last = this.entries.at(-1).value, places = this.glide ? Math.pow(10, Math.max(0, -Math.floor(Math.log10(Math.abs(last) || 1)) + 1)) : 100;
      c.globalAlpha = this.tag.on; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
      c.fillStyle = ink.field; c.fillRect(this.tag.x - this.tag.width - 8, this.tag.y - 20, this.tag.width + 16, big + 28);
      c.fillStyle = ink.muted; c.font = `${this.words ? 18 : 16}px ${css('--face')}`; c.fillText(this.name ?? '', this.tag.x, this.tag.y);
      c.fillStyle = ink.text; c.font = `700 ${big}px ${css('--face')}`; c.fillText(this.number().format(Math.round(last * places) / places), this.tag.x, this.tag.y + big);
      c.globalAlpha = 1;
    }
    this.dot.draw(c, ink.dot, ink.field, ink.field);
    if (this.hit) this.hit.style.translate = `${this.dot.x}px ${this.dot.y}px`;
  }
  fingers() {
    const place = e => { const box = this.canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
    // Only the dot itself takes the finger. Everywhere else the page scrolls as usual.
    this.hit.addEventListener('pointerdown', e => {
      if (this.glide || calm.matches) return;
      e.preventDefault();
      this.hit.setPointerCapture(e.pointerId);
      this.dot.hold(...place(e));
      document.documentElement.dataset.met = '';
      this.run();
    });
    this.hit.addEventListener('pointermove', e => { if (this.dot.state === 'held') this.dot.move(...place(e)); });
    for (const end of ['pointerup', 'pointercancel']) this.hit.addEventListener(end, () => this.dot.drop());
    this.hit.addEventListener('touchmove', e => { if (this.dot.state === 'held') e.preventDefault(); }, { passive: false });
  }
}
