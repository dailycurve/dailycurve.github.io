// The widget on a home screen: drag the corner and it takes the next size, as on a phone. Its neighbours make room: smaller first, then gone.
for (const bench of document.querySelectorAll('[data-own]')) {
  const piece = bench.querySelector('[data-piece]'), picture = piece.querySelector('img'), corner = bench.querySelector('[data-corner]'), frame = bench.querySelector('[data-frame]');
  const ways = [...bench.querySelectorAll('[data-way]')], still = matchMedia('(prefers-reduced-motion: reduce)');
  const tour = [[4, 2], [2, 2], [3, 3], [4, 1], [2, 1], [4, 4], [1, 1], [3, 2]];
  const label = corner.getAttribute('aria-label'), [left, right] = bench.querySelectorAll('.by');
  let look = 'photo', size = [4, 2], stop = 0;
  const photos = ['photo', 'photo2', 'photo3'];
  const address = (of = size) => `/pictures/o-${look}-${of.join('x')}.webp`, kept = new Map();
  const ready = name => { if (!kept.has(name)) { const one = new Image(); one.src = name; kept.set(name, one); } return kept.get(name); };
  const all = () => { for (let c = 1; c < 5; c++) for (let r = 1; r < 5; r++) ready(address([c, r])); };
  const show = () => {
    const name = address(), next = ready(name);
    // The size and its drawing change together, so nothing is ever cut off or empty in between.
    next.decode().catch(() => {}).then(() => {
      if (name !== address()) return;
      picture.src = name; piece.style.setProperty('--c', size[0]); piece.style.setProperty('--r', size[1]);
      for (const [by, near] of [[left, true], [right, size[0] > 2]]) { by.classList.toggle('low', near && size[1] === 3); by.classList.toggle('gone', near && size[1] > 3); }
    });
    corner.setAttribute('aria-label', `${label}: ${size.join(' × ')}`);
  };
  const fit = (value, low, high) => Math.max(low, Math.min(high, value));
  const take = (columns, rows) => { if (columns !== size[0] || rows !== size[1]) { size = [columns, rows]; show(); } };
  for (const way of ways) way.addEventListener('click', () => {
    for (const other of ways) other.setAttribute('aria-pressed', other === way);
    if (way.dataset.way === 'size') { stop = (stop + 1) % tour.length; take(...tour[stop]); } 
    else { look = way.dataset.way === 'photo' && photos.includes(look) ? photos[(photos.indexOf(look) + 1) % 3] : way.dataset.way; show(); }
  });
  corner.addEventListener('pointerdown', down => {
    down.preventDefault(); corner.setPointerCapture(down.pointerId); all();
    const box = piece.getBoundingClientRect(), unit = box.width / (84 * size[0] - 8), dx = box.right - down.clientX, dy = box.bottom - down.clientY;
    bench.classList.add('pulling');
    const move = e => {
      const w = fit((e.clientX + dx - box.left) / unit, 70, 328), h = fit((e.clientY + dy - box.top) / unit, 78, 360);
      const c = fit(Math.round((w + 8) / 84), 1, 4), r = fit(Math.round((h + 8) / 92), 1, 4), lean = (at, cell, n) => Math.max(-3, Math.min(12, (at - cell * n + 8) * .3)) * unit;
      // The frame stays with the widget and only leans after the finger, like a rubber band, until the next size is near enough.
      frame.style.width = `calc(100% + ${12 + lean(w, 84, c)}px)`; frame.style.height = `calc(100% + ${12 + lean(h, 92, r)}px)`;
      take(c, r);
    };
    const up = () => { bench.classList.remove('pulling'); frame.removeAttribute('style'); corner.removeEventListener('pointermove', move); };
    corner.addEventListener('pointermove', move);
    corner.addEventListener('lostpointercapture', up, { once: true });
  });
  corner.addEventListener('keydown', e => {
    const [x, y] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key] ?? [0, 0];
    if (x || y) { e.preventDefault(); take(fit(size[0] + x, 1, 4), fit(size[1] + y, 1, 4)); }
  });
  // Once, when it comes into view: a small pull that shows what the corner does.
  if (!still.matches) new IntersectionObserver((seen, watch) => {
    if (!seen[0].isIntersecting) return;
    watch.disconnect(); corner.classList.add('hint'); all();
  }, { threshold: .7 }).observe(piece);
}
