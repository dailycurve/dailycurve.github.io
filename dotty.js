// The living dot of the app, moved here line by line from core/Dotty.java. Lengths are CSS pixels, y points down.
const RADIUS = 9.7, AT_HOME = RADIUS * .88, HELD = RADIUS * 1.8, WALKING = 5.4, HURRYING = 4;
const GRAVITY = 990, FASTEST = 2400, STEP = 1 / 480, GAP = 1.9, ABOVE = 160, AIR = .05, ROLLING = .85, SLIDING = 28.6;
const clamp = (v, most) => Math.max(-most, Math.min(most, v));
const unit = u => Math.max(0, Math.min(1, u));
const ease = u => (u = unit(u), u * u * (3 - 2 * u));
const smooth = u => (u = unit(u), u * u * u * (10 - 15 * u + 6 * u * u));
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

class Spring {
  constructor(value, pull, damping) { Object.assign(this, { value, pull, damping, speed: 0 }); }
  follow(target) {
    this.speed += (this.pull * this.pull * (target - this.value) - 2 * this.damping * this.pull * this.speed) * STEP;
    this.value += this.speed * STEP;
  }
}

/** How curious, content and tired it is. These drift, so its choices differ and still seem to have a reason. */
class Mind {
  curious = Math.random(); content = Math.random(); tired = 0; looked = '';
  around(middle, spread) { return middle * Math.exp(clamp(spread * gauss(), 1.1)); }
  likely(p) { return Math.random() < p; }
  drift() { for (const k of ['curious', 'content']) this[k] = unit(this[k] + .22 * gauss() + .12 * (.5 - this[k])); }
  tire(by) { this.tired = Math.min(1, this.tired + by); }
}
const LOOKS = { reader: 1.5, along: 1, back: .8, ahead: .8, up: .7, down: .5, homeward: 1 };

export class Dotty {
  constructor(curve, asleep, bounds, mind = new Mind()) {
    this.asleep = asleep;
    this.mind = mind;
    this.state = 'asleep';
    this.clock = this.since = this.leftover = 0;
    this.speedX = this.speedY = this.fingerX = this.fingerY = this.grabX = this.grabY = 0;
    this.calm = this.blink = this.restX = this.restY = this.restSince = 0;
    this.stay = this.lookUntil = this.gazeX = this.gazeY = this.dozeFrom = 0;
    this.pace = 1; this.walking = WALKING; this.side = 1; this.stops = 0; this.aside = 0;
    this.size = new Spring(asleep, 22, .55);
    this.lookX = new Spring(0, 46, 1); this.lookY = new Spring(0, 46, 1);
    this.stretchX = new Spring(0, 44, .3); this.stretchY = new Spring(0, 44, .3);
    this.tilt = new Spring(0, 16, .9); this.eyes = new Spring(0, 30, .9); this.lift = new Spring(0, 20, .9);
    this.on(curve, bounds);
    this.x = this.homeX; this.y = this.homeY;
  }
  /** The curve has moved. A dot at home moves with it. */
  on(curve, bounds) {
    const settled = this.away !== undefined && ['asleep', 'waking', 'home', 'landed', 'caught'].includes(this.state);
    this.curve = curve;
    Object.assign(this, bounds);
    this.length = [0];
    for (let i = 1; i < curve.length; i++) this.length[i] = this.length[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]);
    [this.homeX, this.homeY] = curve[curve.length - 1];
    if (settled) { this.x = this.homeX; this.y = this.homeY; }
    this.away ??= 0;
    if (this.state === 'returning') this.goHome(true);
  }
  get end() { return this.length[this.length.length - 1]; }
  get radius() { return this.state === 'lost' ? 0 : Math.max(0, this.size.value); }
  get open() {
    const part = this.clock - this.blink, open = part < 0 || part > .15 ? 1 : Math.abs((part - .07) / .08);
    return Math.max(0, this.eyes.value) * Math.max(.12, Math.min(1, open));
  }
  get loose() { return ['free', 'settled', 'caught'].includes(this.state) || this.state === 'returning' && !this.hurried; }

  go(state) { this.state = state; this.since = this.clock; this.lookUntil = 0; }
  wake() {
    if (this.state !== 'asleep') return;
    this.pace = this.mind.around(1, .3);
    this.go('waking');
    this.blink = this.clock + 1.35 * this.pace;
  }
  sleep() {
    if (['waking', 'home', 'caught'].includes(this.state)) this.go('landed');
    else if (['held', 'free', 'settled'].includes(this.state)) this.goHome(true);
  }
  hold(x, y) {
    if (this.state === 'held' || this.state === 'lost') return;
    this.move(x, y);
    this.grabX = this.x - x; this.grabY = this.y - y;
    if (this.state !== 'free') this.speedX = this.speedY = 0;
    this.mind.tire(.15);
    this.go('held');
  }
  move(x, y) { this.fingerX = x; this.fingerY = y; }
  drop() {
    if (this.state !== 'held') return;
    const n = this.near(this.x, this.y, Infinity);
    this.side = !n || n.distance < RADIUS ? 1 : (this.x - n.x) * n.nx + (this.y - n.y) * n.ny < 0 ? -1 : 1;
    const most = Math.min(1, FASTEST / Math.max(1, Math.hypot(this.speedX, this.speedY)));
    this.speedX *= most; this.speedY *= most;
    this.calm = this.stops = 0;
    this.restX = this.x; this.restY = this.y; this.restSince = this.clock;
    this.go('free');
  }
  step(seconds) {
    this.leftover = Math.min(.1, this.leftover + seconds);
    for (; this.leftover >= STEP; this.leftover -= STEP) this.tick();
    this.mind.tired *= Math.exp(-seconds / 40);
    if (this.clock > this.blink + .17) this.blink = this.clock + (this.mind.likely(.12) ? .1 : this.mind.around(2.8, .4));
  }
  settle(middle, least, most) {
    this.mind.drift();
    this.stay = Math.max(least, Math.min(most, this.mind.around(middle * (.25 + 1.9 * this.mind.content ** 2), .35)));
    this.dozing = this.stay > 3 && this.mind.likely(.15 + .7 * this.mind.tired);
    this.dozeFrom = this.clock + this.stay * (.3 + .3 * Math.random());
    this.leaving = false;
  }
  look(out) {
    const kinds = Object.keys(LOOKS).filter(k => k !== this.mind.looked && (out || k !== 'homeward'));
    let pick = Math.random() * kinds.reduce((sum, k) => sum + LOOKS[k], 0), next = kinds[0];
    for (const k of kinds) { next = k; pick -= LOOKS[k]; if (pick <= 0) break; }
    this.mind.looked = next;
    const far = Math.max(1, Math.hypot(this.homeX - this.x, this.homeY - this.y)), wander = .16 * gauss();
    this.gazeX = clamp(({ along: -.95, back: -.8, ahead: .8, homeward: (this.homeX - this.x) / far }[next] ?? 0) + wander, 1);
    this.gazeY = clamp(({ reader: -.1, along: .45, up: -.9, down: .85, homeward: (this.homeY - this.y) / far }[next] ?? 0) + wander / 2, 1);
    this.lookUntil = this.clock + this.mind.around((next === 'reader' ? out ? 1.1 : 3 : .95) * (1.35 - .6 * this.mind.curious + .5 * this.mind.tired), .4);
  }
  tick() {
    this.clock += STEP;
    const t = this.clock - this.since;
    let touching = false;
    switch (this.state) {
      case 'waking': if (t > .9 * this.pace) { this.go('home'); this.settle(45, 14, 150); } break;
      case 'home': if (t > this.stay) this.go('landed'); break;
      case 'held': {
        const near = 1 - ease(t / .2);
        this.pull(this.fingerX + this.grabX * near, this.fingerY + this.grabY * near, 36, .74);
        break;
      }
      case 'free': touching = this.fly(t); break;
      case 'settled':
        if (t > this.stay) this.goHome(false);
        else if (t > this.stay - .45 && !this.leaving) { this.leaving = true; this.dozing = false; }
        break;
      case 'returning': this.walk(t); break;
      case 'lost':
        if (t > .5) { this.x = this.homeX; this.y = this.homeY; this.size.value = 0; this.size.speed = this.asleep * 34; this.go('landed'); }
        break;
      case 'caught':
        this.pull(this.homeX, this.homeY, 30, .62);
        if (t > .6) { this.x = this.homeX; this.y = this.homeY; this.speedX = this.speedY = 0; this.go('home'); this.settle(4.5, 1.4, 14); }
        break;
      case 'landed':
        this.x = this.homeX; this.y = this.homeY;
        if (t > .7) { this.go('asleep'); this.size.value = this.asleep; this.size.speed = 0; }
    }
    this.body(touching);
  }
  pull(toX, toY, pull, damping) {
    this.speedX += (pull * pull * (toX - this.x) - 2 * damping * pull * this.speedX) * STEP;
    this.speedY += (pull * pull * (toY - this.y) - 2 * damping * pull * this.speedY) * STEP;
    this.x += this.speedX * STEP; this.y += this.speedY * STEP;
  }
  fly(t) {
    this.speedY += GRAVITY * STEP;
    this.speedX *= 1 - AIR * STEP; this.speedY *= 1 - AIR * STEP;
    this.x += this.speedX * STEP; this.y += this.speedY * STEP;
    const radius = this.size.value, n = this.near(this.x, this.y, radius + GAP + 1);
    let touching = false;
    if (n) {
      let outX = this.x - n.x, outY = this.y - n.y;
      const over = outX * n.nx + outY * n.ny;
      if (n.distance >= radius + GAP) {
        if (Math.abs(over) > n.distance * .5) this.side = over < 0 ? -1 : 1;
      } else {
        touching = true;
        if (n.distance < 1e-6) { outX = n.nx * this.side; outY = n.ny * this.side; }
        else { const turn = (over * this.side < 0 ? -1 : 1) / n.distance; outX *= turn; outY *= turn; }
        const push = Math.min(radius + GAP - (over * this.side < 0 ? -n.distance : n.distance), 1.2);
        this.x += outX * push; this.y += outY * push;
        this.hit(outX, outY);
      }
    }
    this.calm = touching && Math.hypot(this.speedX, this.speedY) < 10 ? this.calm + STEP : 0;
    if (Math.hypot(this.x - this.restX, this.y - this.restY) > 5) { this.restX = this.x; this.restY = this.y; this.restSince = this.clock; }
    if (this.x < this.left - radius || this.x > this.right + radius || this.y > this.bottom + radius || this.y < this.top - ABOVE) {
      this.speedX = this.speedY = 0;
      this.go('lost');
    } else if (Math.hypot(this.x - this.homeX, this.y - this.homeY) < radius + 8.4 && t > .25) this.go('caught');
    else if (this.calm > .3 || this.clock - this.restSince > .6) {
      this.speedX = this.speedY = 0;
      this.go('settled');
      this.settle(4.2, .35, 13);
      this.blink = this.clock + this.mind.around(.9, .4);
    } else if (t > 12) this.goHome(false);
    return touching;
  }
  hit(outX, outY) {
    const into = this.speedX * outX + this.speedY * outY;
    let speed = Math.hypot(this.speedX, this.speedY);
    const straight = -into / Math.max(1, speed);
    if (into < -23) {
      const flat = Math.min(.3, -into / 1650), angle = 2 * Math.atan2(outY, outX);
      this.stretchX.speed -= Math.cos(angle) * flat * 62;
      this.stretchY.speed -= Math.sin(angle) * flat * 62;
      this.eyes.speed -= Math.min(26, -into / 28);
      this.mind.tire(Math.min(.02, -into / 60000));
    }
    if (straight <= 0) return;
    const bounce = into * (straight >= .9 && into < -99 ? 1.32 : 1);
    this.speedX -= outX * bounce; this.speedY -= outY * bounce;
    if (straight < .9) {
      const kept = speed * (1 - .45 * straight * straight) / Math.max(.4, Math.hypot(this.speedX, this.speedY));
      this.speedX *= kept; this.speedY *= kept;
    }
    speed = Math.hypot(this.speedX, this.speedY);
    const rest = Math.max(0, speed * (1 - ROLLING * STEP) - SLIDING * STEP) / Math.max(1e-6, speed);
    this.speedX *= rest; this.speedY *= rest;
  }
  goHome(hurry) {
    const n = this.near(this.x, this.y, Infinity);
    this.along = !!n && n.distance < 60;
    this.from = this.along ? n.position : 0;
    this.offsetX = this.x - (this.along ? n.x : this.homeX);
    this.offsetY = this.y - (this.along ? n.y : this.homeY);
    this.hurried = hurry; this.leaving = false;
    this.speedX = this.speedY = 0;
    this.walking = hurry ? HURRYING : Math.min(6.4, this.mind.around(WALKING, .1));
    this.leg(hurry ? 0 : .2);
  }
  leg(pause) {
    const end = this.along ? this.end : 0, far = end - this.from;
    this.to = end;
    if (!this.hurried && this.along && far > 70 && this.stops < 2 && this.mind.likely(.12 + .4 * this.mind.curious)) {
      this.stops++;
      this.to = this.from + far * (.3 + .45 * Math.random());
    }
    this.delay = pause;
    const way = this.to - this.from;
    this.duration = !this.along ? this.hurried ? .3 : .8 : this.hurried ? Math.min(.6, .25 + way / 1400)
      : this.mind.around(Math.min(3.4, .75 + way / 430), .16);
    this.go('returning');
  }
  at(length) {
    let low = 0, high = this.length.length - 1;
    while (low < high) { const m = low + high >> 1; if (this.length[m] < length) low = m + 1; else high = m; }
    if (!low) return this.curve[0];
    const span = this.length[low] - this.length[low - 1], f = span <= 0 ? 1 : (length - this.length[low - 1]) / span;
    const [ax, ay] = this.curve[low - 1], [bx, by] = this.curve[low];
    return [ax + (bx - ax) * f, ay + (by - ay) * f];
  }
  walk(t) {
    const part = Math.max(0, t - this.delay) / this.duration;
    if (this.along) {
      const aside = 1 - ease(t / .24), [x, y] = this.at(this.from + (this.to - this.from) * smooth(part));
      this.x = x + this.offsetX * aside; this.y = y + this.offsetY * aside;
    } else {
      this.x = this.homeX + this.offsetX * (1 - smooth(part)); this.y = this.homeY + this.offsetY * (1 - smooth(part));
    }
    if (part < 1) return;
    if (this.along && this.to < this.end - 1e-6) {
      this.from = this.to; this.offsetX = this.offsetY = 0;
      this.leg(Math.min(2.6, this.mind.around(1, .45)));
      return;
    }
    this.go('landed');
    this.size.speed = 36;
  }
  body(touching) {
    const s = this.state, t = this.clock - this.since, speed = Math.hypot(this.speedX, this.speedY);
    const goX = this.speedX / Math.max(1, speed), goY = this.speedY / Math.max(1, speed), droop = ease((this.mind.tired - .35) / .6);
    const radius = { asleep: this.asleep, landed: this.asleep, waking: AT_HOME, home: AT_HOME, caught: AT_HOME, held: HELD, returning: this.walking }[s] ?? RADIUS;
    const paused = s === 'returning' && t < this.delay && this.delay > .3;
    this.size.follow(radius);
    let seeX = 0, seeY = 0, turn = 0, turnSize = 0, toward = 0;
    if (s === 'held') { const m = Math.min(1, speed / 190); seeX = goX * .9 * m; seeY = goY * .8 * m - .35 * (1 - m); }
    else if (s === 'free') { const m = Math.min(1, speed / 84); seeX = goX * m; seeY = goY * .85 * m; }
    else if (['home', 'settled', 'returning'].includes(s)) {
      if (s === 'returning' && !paused) seeX = this.along ? .9 : clamp((this.homeX - this.x) / 20, .9);
      else if (this.leaving) { const far = Math.max(1, Math.hypot(this.homeX - this.x, this.homeY - this.y)); seeX = (this.homeX - this.x) / far; seeY = (this.homeY - this.y) / far; }
      else { if (this.clock >= this.lookUntil) this.look(s !== 'home'); seeX = this.gazeX; seeY = this.gazeY; }
    }
    const weary = 1 - .5 * droop;
    let open = 1;
    if (['asleep', 'landed', 'lost'].includes(s)) open = 0;
    else if (s === 'waking') open = ease((t / this.pace - .18) / .5) * weary;
    else if (s === 'held') open = 1.14 - .3 * droop;
    else if (s === 'free') open = touching ? 1 : 1.1 + .3 * ease((this.speedY - 160) / 700);
    else if (s === 'settled' || s === 'home') open = this.dozing && this.clock > this.dozeFrom ? .1 : this.leaving ? 1.06 : weary;
    else if (s === 'returning') open = this.hurried ? 0 : paused ? weary
      : this.along && this.end - this.from - (this.to - this.from) * smooth((t - this.delay) / this.duration) < 14 ? 0 : .85;
    this.lookX.follow(seeX); this.lookY.follow(seeY); this.eyes.follow(open);
    if ((s === 'held' || s === 'free') && speed > 1) { turn = 2 * Math.atan2(this.speedY, this.speedX); turnSize = Math.min(.13, speed / 3619); }
    else if (s === 'settled' || s === 'home') turnSize = .07 * droop;
    this.stretchX.follow(Math.cos(turn) * turnSize); this.stretchY.follow(Math.sin(turn) * turnSize);
    if (s === 'held') toward = clamp(this.speedX / 1219, .35);
    else if (s === 'free' || s === 'settled') {
      const n = this.near(this.x, this.y, this.size.value + 3);
      if (n) toward = Math.atan2(n.nx, -n.ny) * .42 * this.side;
    }
    this.tilt.follow(toward);
    this.lift.follow(s === 'held' ? 1 : 0);
    const gone = ['held', 'free', 'settled', 'returning', 'lost'].includes(s);
    this.away += ((gone ? 1 : 0) - this.away) * Math.min(1, STEP * (s === 'caught' ? 30 : 16));
  }
  /** The nearest place on the curve within reach. The curve runs from left to right. */
  near(px, py, reach) {
    let best = null, i = 1;
    if (reach < Infinity) {
      let low = 0, high = this.curve.length;
      while (low < high) { const m = low + high >> 1; if (this.curve[m][0] < px - reach) low = m + 1; else high = m; }
      i = Math.max(1, low);
    }
    for (; i < this.curve.length; i++) {
      const [ax, ay] = this.curve[i - 1], dx = this.curve[i][0] - ax, dy = this.curve[i][1] - ay, square = dx * dx + dy * dy;
      if (ax > px + reach) break;
      if (square <= 0) continue;
      const f = unit(((px - ax) * dx + (py - ay) * dy) / square), x = ax + dx * f, y = ay + dy * f, distance = Math.hypot(px - x, py - y);
      if (distance >= (best ? best.distance : reach)) continue;
      const size = Math.sqrt(square);
      best = { x, y, distance, nx: dy / size, ny: -dx / size, position: this.length[i - 1] + size * f, i, f };
    }
    if (best) {
      const other = best.f <= 0 ? best.i - 1 : best.f >= 1 ? best.i + 1 : 0;
      if (other > 0 && other < this.curve.length) {
        const dx = this.curve[other][0] - this.curve[other - 1][0], dy = this.curve[other][1] - this.curve[other - 1][1], size = Math.hypot(dx, dy);
        if (size > 0) {
          const sumX = best.nx + dy / size, sumY = best.ny - dx / size, sum = Math.hypot(sumX, sumY);
          if (sum > 1e-6) { best.nx = sumX / sum; best.ny = sumY / sum; }
        }
      }
    }
    return best;
  }

  draw(c, color, field, eyes) {
    const rest = this.asleep;
    if (this.away > .003) {
      c.globalAlpha = this.away;
      c.fillStyle = field; c.beginPath(); c.arc(this.homeX, this.homeY, rest + 2, 0, 7); c.fill();
      c.globalAlpha = .7 * this.away;
      c.strokeStyle = color; c.lineWidth = 1.5; c.beginPath(); c.arc(this.homeX, this.homeY, rest - .5, 0, 7); c.stroke();
      c.globalAlpha = 1;
    }
    const r = this.radius;
    if (r <= .3) return;
    c.save();
    c.translate(this.x, this.y);
    if (this.away < .99) { c.globalAlpha = 1 - this.away; c.fillStyle = field; c.beginPath(); c.arc(0, 0, r + 2.5, 0, 7); c.fill(); c.globalAlpha = 1; }
    const lift = Math.max(0, this.lift.value);
    if (lift > .02) {
      const g = c.createRadialGradient(0, 4.2 * lift, 0, 0, 4.2 * lift, r * 1.5);
      g.addColorStop(.5, `rgb(0 0 0 / ${.26 * Math.min(1, lift)})`); g.addColorStop(1, 'rgb(0 0 0 / 0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 4.2 * lift, r * 1.5, 0, 7); c.fill();
    }
    const longer = Math.min(.3, Math.hypot(this.stretchX.value, this.stretchY.value)), turn = Math.atan2(this.stretchY.value, this.stretchX.value) / 2;
    c.fillStyle = color; c.beginPath(); c.ellipse(0, 0, r * (1 + longer), r * (1 - .8 * longer), turn, 0, 7); c.fill();
    const open = this.open;
    if (open > .03) {
      c.rotate(this.tilt.value);
      c.fillStyle = eyes;
      const wide = .17 * r * Math.min(1, open * 6) * Math.max(1, open), high = Math.max(.1 * r, .5 * r * open);
      const look = this.lookX.value, centerY = this.lookY.value * .26 * r - .1 * r;
      for (const side of [-1, 1]) {
        const centerX = side * .23 * r * (1 - .16 * Math.abs(look)) + look * .34 * r;
        c.beginPath(); c.roundRect(centerX - wide / 2, centerY - high / 2, wide, high, Math.min(wide, high) / 2); c.fill();
      }
    }
    c.restore();
  }
}
