// Motion toolkit for the dashboard. app.js decides what changes; this file decides how it moves.
//
// The finished state is always written to the page first and effects only animate *from* somewhere,
// so a skipped, interrupted or unsupported animation still leaves the right content on screen.
// With "reduce motion" switched on, nothing in here runs.
window.fx = (() => {
  'use strict';

  /* =============================================================== basics */

  const root = document.documentElement;
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches;
  const syncStill = () => root.classList.toggle('fx', !still());
  reduced.addEventListener('change', syncStill);
  syncStill();

  // The curves live in motion.css, so styles and scripts share one feel.
  const curve = (name) => {
    const value = getComputedStyle(root).getPropertyValue(name).trim();
    return value && CSS.supports('transition-timing-function', value) ? value : 'ease-out';
  };
  const EASE = { out: curve('--ease-out'), in: curve('--ease-in'), inOut: curve('--ease-in-out'), spring: curve('--spring'), pop: curve('--spring-pop') };

  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const between = (lo, hi) => lo + Math.random() * (hi - lo);
  const shown = (node) => node.getClientRects().length > 0;
  const onScreen = (r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight;

  const make = (tag, cls = '') => Object.assign(document.createElement(tag), { className: cls });
  // Decoration only: never focusable, clickable or read out.
  function ghost(tag, cls) {
    const node = make(tag, cls);
    node.setAttribute('aria-hidden', 'true');
    node.inert = true;
    return node;
  }

  function play(node, frames, { duration = 700, delay = 0, easing = EASE.out, fill = 'backwards', ...rest } = {}) {
    return node && !still() ? node.animate(frames, { duration, delay, easing, fill, ...rest }) : null;
  }

  // Settles when the animation ends, or shortly after it should have: hidden tabs stop ticking.
  function ended(anim) {
    if (!anim) return Promise.resolve();
    const { duration, delay } = anim.effect.getTiming();
    return Promise.race([anim.finished.catch(() => {}), wait(duration + delay + 150)]);
  }

  const rise = (y = 14, blur = 0) => [
    { opacity: 0, transform: `translateY(${y}px)`, ...(blur && { filter: `blur(${blur}px)` }) },
    { opacity: 1, transform: 'none', ...(blur && { filter: 'blur(0)' }) },
  ];
  const POP = [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }];

  function stagger(nodes, frames, { step = 40, delay = 0, ...options } = {}) {
    nodes.forEach((node, i) => play(node, frames, { ...options, delay: delay + i * step }));
  }

  // One shared frame loop for whatever chases the pointer. It stops as soon as everything is at rest.
  const chasers = new Set();
  let looping = false;
  function chase(step) {
    chasers.add(step);
    if (looping) return;
    looping = true;
    let last = performance.now();
    requestAnimationFrame(function frame(now) {
      const dt = clamp(now - last, 1, 50);
      last = now;
      for (const s of chasers) if (!s(dt)) chasers.delete(s);
      looping = chasers.size > 0;
      if (looping) requestAnimationFrame(frame);
    });
  }
  // Frame-rate independent smoothing: the share of the remaining distance to cover this frame.
  const pull = (dt, ms) => 1 - Math.exp(-dt / ms);

  /* ================================================================ icons */

  // Icons are <use> references, whose strokes can't be reached from outside the sprite. While one
  // plays, its strokes are copied in and animated, then the reference takes over again.
  const SVG = 'http://www.w3.org/2000/svg';
  const turn = (...deg) => deg.map((d) => ({ transform: `rotate(${d}deg)` }));
  const move = (...points) => points.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` }));
  const size = (...factors) => factors.map((f) => ({ transform: `scale(${f})` }));
  // Leaves on one side and comes back from the other.
  const through = (x, y) => [
    { transform: 'none', opacity: 1 },
    { transform: `translate(${x}px, ${y}px)`, opacity: 0, offset: 0.42, easing: 'steps(1, end)' },
    { transform: `translate(${-x}px, ${-y}px)`, opacity: 0, offset: 0.43 },
    { transform: 'none', opacity: 1 },
  ];
  const DRAW = 'draw';
  const FOOT = '12px 21px';

  // name: [stroke index or '*', frames, { duration, delay, easing, origin }]
  const ICONS = {
    activity: [[0, DRAW, { duration: 1000 }]],
    alert: [['*', turn(0, -9, 8, -5, 3, 0), { origin: FOOT }]],
    arrow: [[0, through(9, 0)]],
    book: [['*', [{ transform: 'none' }, { transform: 'scaleX(0.72)' }, { transform: 'scaleX(1.05)' }, { transform: 'none' }], { origin: '4px 12px' }]],
    braces: [[0, move([0, 0], [-2.4, 0], [0, 0])], [1, move([0, 0], [2.4, 0], [0, 0])]],
    calendar: [[1, DRAW], [0, size(1, 0.95, 1)]],
    check: [[1, DRAW, { delay: 90 }], [0, size(1, 0.9, 1)]],
    clock: [[1, turn(0, 360), { duration: 900 }]],
    copy: [[0, move([0, 0], [1.6, 1.6], [0, 0])], [1, move([0, 0], [-1.6, -1.6], [0, 0])]],
    deploy: [[0, through(0, -13)]],
    download: [[0, through(0, 9)], [1, move([0, 0], [0, 1], [0, 0]), { delay: 120 }]],
    edit: [[1, move([0, 0], [1.6, -1.6], [-1.2, 0.6], [1, -1], [0, 0]), { duration: 800 }], [0, DRAW, { delay: 160 }]],
    external: [[0, through(7, -7)]],
    eye: [[0, [{ transform: 'none' }, { transform: 'scaleY(0.1)' }, { transform: 'none' }], { duration: 460 }], [1, [{ transform: 'none' }, { transform: 'scale(0.2)' }, { transform: 'none' }], { duration: 460 }]],
    'eye-off': [['*', [{ transform: 'none' }, { transform: 'scaleY(0.25)' }, { transform: 'none' }], { duration: 460 }]],
    file: [[1, DRAW], [0, size(1, 0.95, 1)]],
    filter: [[0, move([0, 0], [0, 2.4], [0, 0])]],
    folder: [[0, [{ transform: 'none' }, { transform: 'translateY(-1.5px) rotate(-5deg)' }, { transform: 'none' }], { origin: '4px 20px' }]],
    github: [[1, turn(0, 18, -12, 10, 0), { origin: '9px 18px', duration: 900 }], [0, move([0, 0], [0, -1], [0, 0])]],
    globe: [[2, [{ transform: 'none' }, { transform: 'scaleX(-1)' }], { duration: 1000 }]],
    grid: [[0, size(1, 0.5, 1), { origin: '6.5px 6.5px' }], [1, size(1, 0.5, 1), { origin: '17.5px 6.5px', delay: 70 }], [3, size(1, 0.5, 1), { origin: '17.5px 17.5px', delay: 140 }], [2, size(1, 0.5, 1), { origin: '6.5px 17.5px', delay: 210 }]],
    inbox: [[0, move([0, 0], [0, 2], [0, 0])]],
    info: [[1, move([0, 0], [0, -1.8], [0, 0.8], [0, 0])]],
    layers: [[0, move([0, 0], [0, -2.6], [0, 0])], [2, move([0, 0], [0, 2.2], [0, 0]), { delay: 40 }]],
    linkedin: [[2, move([0, 0], [0, -2.4], [0, 0])], [1, [{ transform: 'none' }, { transform: 'scaleY(0.35)' }, { transform: 'none' }], { origin: '4px 21px', delay: 60 }], [0, [{ transform: 'none' }, { transform: 'scaleY(0.6)' }, { transform: 'none' }], { origin: FOOT, delay: 120 }]],
    lock: [[1, move([0, 0], [0, -2.6], [0, 0])], [0, move([0, 0], [0, 0.8], [0, 0]), { delay: 80 }]],
    logout: [[1, through(7, 0)]],
    megaphone: [['*', turn(0, -14, 9, -6, 3, 0), { origin: '5px 14px', duration: 850 }]],
    message: [['*', size(1, 0.86, 1.08, 1), { origin: '12px 20px' }]],
    monitor: [[0, size(1, 0.88, 1), { origin: '12px 11px' }]],
    moon: [[0, turn(0, -24, 9, 0), { duration: 850 }]],
    phone: [['*', turn(0, -12, 10, -8, 6, 0), { duration: 750 }]],
    plus: [[0, turn(0, 90), { easing: 'pop', duration: 900 }]],
    refresh: [['*', turn(0, 360), { duration: 950 }]],
    rows: [[1, DRAW], [0, size(1, 0.95, 1)]],
    search: [['*', move([0, 0], [2, -1], [1, -3], [-1.4, -1.4], [0, 0]), { duration: 850 }]],
    shield: [[1, DRAW, { delay: 90 }], [0, size(1, 0.92, 1)]],
    sliders: [[1, move([0, 0], [0, -4], [0, 0]), { duration: 800 }], [2, move([0, 0], [0, 5], [0, 0]), { duration: 800, delay: 60 }], [3, move([0, 0], [0, -6], [0, 0]), { duration: 800, delay: 120 }]],
    star: [[0, turn(0, 72), { origin: '12px 12.5px', easing: 'pop', duration: 1000 }]],
    sun: [[1, turn(0, 90), { duration: 900 }], [0, size(1, 0.72, 1)]],
    table: [[1, DRAW], [0, size(1, 0.95, 1)]],
    tablet: [['*', turn(0, -14, 6, 0)]],
    trash: [[0, [{ transform: 'none' }, { transform: 'translateY(-2.4px) rotate(-12deg)' }, { transform: 'none' }], { origin: '5px 6px' }], [2, move([0, 0], [0, 1], [0, 0])]],
    trophy: [['*', turn(0, -10, 8, -4, 0), { origin: FOOT, duration: 850 }]],
    users: [[0, move([0, 0], [0, -1.6], [0, 0])], [1, move([0, 0], [0, -1.6], [0, 0])], [2, move([0, 0], [1.8, 0], [0, 0]), { delay: 90 }]],
    video: [[1, move([0, 0], [2.2, 0], [0, 0])], [0, size(1, 0.93, 1), { origin: '9px 12px' }]],
    x: [['*', turn(0, 90), { easing: 'pop', duration: 800 }]],
  };

  function icon(svg, delay = 0) {
    const use = svg?.querySelector(':scope > use');
    const name = use?.getAttribute('href')?.replace('#i-', '');
    if (!ICONS[name] || still() || svg.dataset.playing !== undefined) return;

    const stage = document.createElementNS(SVG, 'svg');
    stage.setAttribute('viewBox', '0 0 24 24');
    stage.classList.add('fx-icon');
    const strokes = [...document.getElementById(`i-${name}`).children].map((n) => stage.appendChild(n.cloneNode(true)));
    use.style.display = 'none';
    svg.dataset.playing = '';
    svg.append(stage);

    const runs = ICONS[name].flatMap(([index, frames, options = {}]) =>
      (index === '*' ? strokes : [strokes[index]]).map((stroke) => {
        if (frames === DRAW) {
          stroke.setAttribute('pathLength', 1);
          stroke.style.strokeDasharray = '1 1';
        }
        stroke.style.transformOrigin = options.origin || '12px 12px';
        return play(stroke, frames === DRAW ? [{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }] : frames, {
          duration: options.duration || 650,
          delay: delay + (options.delay || 0),
          easing: EASE[options.easing || 'inOut'],
        });
      }));
    Promise.all(runs.map(ended)).then(() => {
      stage.remove();
      use.style.display = '';
      delete svg.dataset.playing;
    });
  }

  const playIcons = (scope, delay = 0) =>
    $$('.i:not(.chev, .arrow)', scope).filter(shown).slice(0, 3).forEach((svg) => icon(svg, delay));

  // Hovering, focusing or tapping a control plays the icons inside it.
  const ICON_HOSTS = 'button, a, label, summary, .stat, .ov-card, .meta-chip, .hero-program, .eyebrow, .callout, .side-hint, .empty-state, .login-hero, .confirm-icon';
  function watchIcons() {
    const run = (e) => {
      const host = e.target.closest?.(ICON_HOSTS);
      if (!host || host.disabled || (e.type === 'pointerover' && host.contains(e.relatedTarget))) return;
      playIcons(host);
      // A selected tab is covered by its copy in active colours (see ink), which has to play along.
      const layer = host.classList.contains('active') && $(':scope > .fx-ink', host.parentNode);
      if (layer) playIcons(layer.children[[...host.parentNode.children].indexOf(host)]);
    };
    document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') run(e); });
    document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') run(e); });
    document.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) run(e); });
  }

  /* ================================================================= type */

  // Letters ride up out of a hidden baseline. They're laid over the real heading at its own glyph
  // positions, so removing them at the end leaves the original text without a nudge.
  function letters(node, { delay = 0, step = 26, duration = 1150 } = {}) {
    if (!node || still()) return Promise.resolve();
    const box = node.getBoundingClientRect();
    const layer = ghost('span', 'fx-letters');
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let last;
    let count = 0;
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const { color } = getComputedStyle(text.parentElement);
      let at = 0;
      for (const char of text.data) {
        range.setStart(text, at);
        range.setEnd(text, at += char.length);
        if (!char.trim()) continue;
        const r = range.getBoundingClientRect();
        const cell = make('span');
        const glyph = make('span');
        glyph.textContent = char;
        cell.style.cssText = `left:${r.left - box.left}px;top:${r.top - box.top}px;height:${r.height}px;line-height:${r.height}px;color:${color}`;
        cell.append(glyph);
        layer.append(cell);
        last = play(glyph, [{ transform: 'translateY(104%) rotate(8deg)' }, { transform: 'none' }], { duration, delay: delay + count++ * step });
      }
    }
    node.classList.add('fx-lettering');
    node.append(layer);
    return ended(last).then(() => {
      layer.remove();
      node.classList.remove('fx-lettering');
    });
  }

  // Words come into focus one after another.
  function words(node, { delay = 0, step = 22 } = {}) {
    if (!node || still()) return;
    const text = node.textContent;
    const spans = [];
    node.replaceChildren(...text.split(/(\s+)/).map((part) => {
      if (!part.trim()) return part;
      const span = make('span', 'fx-word');
      span.textContent = part;
      spans.push(span);
      return span;
    }));
    let last;
    spans.forEach((span, i) => { last = play(span, rise(10, 6), { delay: delay + i * step, duration: 800 }); });
    ended(last).then(() => { if (spans[0]?.parentNode === node) node.textContent = text; });
  }

  function glint(node) {
    if (!node || still() || node.classList.contains('fx-glint')) return;
    node.classList.add('fx-glint');
    node.addEventListener('animationend', () => node.classList.remove('fx-glint'), { once: true });
  }

  function shine(node) {
    if (!node || still() || node.classList.contains('fx-shine')) return;
    node.classList.add('fx-shine');
    node.addEventListener('animationend', () => node.classList.remove('fx-shine'), { once: true });
  }

  // Replaces a short label; the new text settles in instead of blinking over.
  function swap(node, text) {
    if (!node || node.textContent === String(text)) return;
    node.textContent = text;
    play(node, rise(6, 3), { duration: 450 });
  }

  // Digits roll like a counter. The real number stays underneath, transparent, so it can still be
  // read and copied. Each column gets its width from a transparent digit and its height from the
  // line, so nothing has to be measured however many numbers roll at once.
  function roll(node, from = 0, { delay = 0, duration = 1300, spin = false } = {}) {
    const text = node?.firstChild?.data;
    const to = Number(text);
    if (still() || !text?.trim() || !Number.isFinite(to) || (from === to && !spin)) return;
    $(':scope > .fx-digits', node)?.remove();

    const old = Math.abs(from).toFixed((text.split('.')[1] || '').length).padStart(text.length).slice(-text.length);
    const up = to >= from;
    const layer = ghost('span', 'fx-digits');
    let last = null;
    [...text].forEach((char, i) => {
      const cell = make('span', 'fx-digit');
      cell.textContent = char;
      layer.append(cell);
      if (!/\d/.test(char)) return cell.classList.add('is-still');
      const start = Number(old[i]) || 0;
      const steps = (((up ? Number(char) - start : start - Number(char)) % 10) + 10) % 10 + (spin ? 10 * (1 + Math.min(i, 1)) : 0);
      const digits = Array.from({ length: steps + 1 }, (_, k) => (((start + (up ? k : -k)) % 10) + 10) % 10);
      if (old[i] === ' ') digits[0] = '&nbsp;';
      if (!up) digits.reverse();
      const slot = make('span', 'fx-slot');
      const strip = make('span');
      strip.innerHTML = digits.map((d) => `<b>${d}</b>`).join('');
      slot.append(strip);
      cell.append(slot);
      const far = { transform: `translateY(calc(${-steps} * 1lh))` };
      const near = { transform: 'none' };
      last = play(strip, up ? [near, far] : [far, near], { delay, duration: duration + i * 180, fill: 'both' });
      return undefined;
    });
    node.classList.add('fx-rolling');
    node.append(layer);
    ended(last).then(() => {
      if (layer.parentNode !== node) return;
      layer.remove();
      node.classList.remove('fx-rolling');
    });
  }

  // Splits the footer wordmark into letters that keep the kerning of the unsplit text.
  function wordmark(node) {
    if (!node || still()) return;
    const text = node.textContent;
    node.classList.remove('fx-split');
    node.textContent = text;
    const range = document.createRange();
    const edge = (n, i) => {
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      return range.getBoundingClientRect().left;
    };
    const em = parseFloat(getComputedStyle(node).fontSize);
    const whole = [...text].map((_, i) => edge(node.firstChild, i));
    node.replaceChildren(...[...text].map((char) => {
      const letter = make('i');
      letter.textContent = char;
      return letter;
    }));
    node.classList.add('fx-split');
    const glyphs = [...node.children];
    const apart = glyphs.map((glyph) => edge(glyph.firstChild, 0));
    const off = whole.map((x, i) => x - whole[0] - (apart[i] - apart[0]));
    glyphs.forEach((glyph, i) => {
      const kern = i ? (off[i] - off[i - 1]) / em : 0;
      if (Math.abs(kern) > 0.0005) glyph.style.marginLeft = `calc(-0.09em + ${kern.toFixed(4)}em)`;
    });
  }

  /* ============================================================== pointer */

  // Cards lean towards the pointer. The angle is eased, so leaving lets them fall back slowly.
  const leaning = new WeakMap();
  function lean(card, x, y) {
    let s = leaning.get(card);
    if (!s) {
      s = { x: 0, y: 0, tx: 0, ty: 0, max: Number(card.dataset.tilt) || 5 };
      s.step = (dt) => {
        const k = pull(dt, 110);
        s.x += (s.tx - s.x) * k;
        s.y += (s.ty - s.y) * k;
        const moving = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 0.002;
        const flat = !moving && !s.tx && !s.ty;
        card.style.transform = flat ? '' : `perspective(1100px) rotateX(${(-s.y * s.max).toFixed(3)}deg) rotateY(${(s.x * s.max).toFixed(3)}deg)`;
        return moving && card.isConnected;
      };
      leaning.set(card, s);
    }
    s.tx = x;
    s.ty = y;
    chase(s.step);
  }

  // Marked buttons drift a few pixels towards the pointer.
  const drifting = new WeakMap();
  function drift(node, x, y) {
    let s = drifting.get(node);
    if (!s) {
      s = { x: 0, y: 0, tx: 0, ty: 0 };
      s.step = (dt) => {
        const k = pull(dt, 80);
        s.x += (s.tx - s.x) * k;
        s.y += (s.ty - s.y) * k;
        const moving = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 0.05;
        node.style.translate = !moving && !s.tx && !s.ty ? '' : `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px`;
        return moving && node.isConnected;
      };
      drifting.set(node, s);
    }
    s.tx = x;
    s.ty = y;
    chase(s.step);
  }

  // Seats near the pointer glow.
  function litSeats(board, e) {
    const seats = [...board.children];
    const cols = Number(board.dataset.cols);
    const r = board.getBoundingClientRect();
    const cell = r.width / cols;
    const px = e ? (e.clientX - r.left) / cell - 0.5 : 0;
    const py = e ? (e.clientY - r.top) / cell - 0.5 : 0;
    seats.forEach((seat, i) => {
      const d = Math.hypot(px - (i % cols), py - Math.floor(i / cols));
      const lit = e ? Math.max(0, 1 - d / 3.4) ** 1.6 : 0;
      const was = seat.lit || 0;
      if (lit === was || (lit && Math.abs(lit - was) < 0.02)) return;
      seat.lit = lit;
      seat.style.setProperty('--lit', lit.toFixed(2));
    });
  }

  function watchPointer() {
    let tilted = null;
    let magnet = null;
    let board = null;
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || still()) return;
      const over = (sel) => e.target.closest?.(sel) || null;

      const card = over('[data-tilt]');
      if (tilted && tilted !== card) lean(tilted, 0, 0);
      tilted = card;
      const lit = card || over('[data-spot]');
      if (lit) {
        const r = lit.getBoundingClientRect();
        lit.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        lit.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
        if (card) lean(card, clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5), clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5));
      }

      const button = over('[data-magnet]');
      if (magnet && magnet !== button) drift(magnet, 0, 0);
      magnet = button;
      if (button) {
        const r = button.getBoundingClientRect();
        const s = drifting.get(button) || { x: 0, y: 0 };
        drift(button, clamp((e.clientX - (r.left - s.x + r.width / 2)) * 0.16, -7, 7), clamp((e.clientY - (r.top - s.y + r.height / 2)) * 0.22, -5, 5));
      }

      const seats = over('.cohort') && $('.seats', over('.cohort'));
      if (board && board !== seats) litSeats(board, null);
      board = seats;
      if (seats) litSeats(seats, e);
    }, { passive: true });
    root.addEventListener('pointerleave', () => {
      if (tilted) lean(tilted, 0, 0);
      if (magnet) drift(magnet, 0, 0);
      if (board) litSeats(board, null);
      tilted = magnet = board = null;
    });

    // Pressing a seat sends a ripple through the whole board.
    document.addEventListener('click', (e) => {
      const seat = e.target.closest?.('.seats > i');
      if (!seat) return;
      const seats = [...seat.parentNode.children];
      const cols = Number(seat.parentNode.dataset.cols);
      const at = seats.indexOf(seat);
      seats.forEach((s, i) => {
        const d = Math.hypot((i % cols) - (at % cols), Math.floor(i / cols) - Math.floor(at / cols));
        play(s, [{ scale: 1 }, { scale: 0.45, offset: 0.35 }, { scale: 1.14, offset: 0.68 }, { scale: 1 }], { duration: 640, delay: d * 38, easing: 'ease-out' });
      });
    });

    // Display type catches the light when the pointer passes over it.
    $('.hero h1')?.addEventListener('pointerenter', () => glint($('.hero h1 .grad-text')));
    $('.hero-program')?.addEventListener('pointerenter', (e) => shine(e.currentTarget));

    // Footer wordmark: letters lift and brighten near the pointer.
    const mark = $('.footer-mark');
    mark?.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      $$('.fx-split > i', mark).forEach((letter) => {
        const r = letter.getBoundingClientRect();
        letter.style.setProperty('--lit', (Math.max(0, 1 - Math.abs(e.clientX - (r.left + r.width / 2)) / (r.height * 1.1)) ** 1.4).toFixed(2));
      });
    }, { passive: true });
    mark?.addEventListener('pointerleave', () => $$('.fx-split > i', mark).forEach((letter) => letter.style.removeProperty('--lit')));
  }

  // Hovering a list slides one highlight from row to row, instead of each row switching its own.
  const GLIDES = [['.table-scroll', 'tbody tr'], ['.rank-list', '.rank-row:not(.rank-head)'], ['.submit-menu', 'button']];
  function watchRows() {
    let current = null;
    const hide = () => { current?.classList.remove('on'); current = null; };
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || still()) return;
      let box = null;
      let row = null;
      for (const [boxSel, rowSel] of GLIDES) {
        box = e.target.closest?.(boxSel);
        if (box) { row = e.target.closest(rowSel); break; }
      }
      if (!box || !row) return hide();
      let bar = $(':scope > .fx-glide', box);
      if (!bar) {
        bar = ghost('span', 'fx-glide');
        box.prepend(bar);
      }
      const fresh = !bar.classList.contains('on');
      if (current && current !== bar) hide();
      current = bar;
      if (fresh) bar.style.transition = 'none';
      // Offsets ignore transforms, so rows still gliding into place are measured where they'll land.
      let x = 0;
      let y = 0;
      for (let n = row; n && n !== box && box.contains(n); n = n.offsetParent) {
        x += n.offsetLeft;
        y += n.offsetTop;
      }
      bar.style.transform = `translate(${x}px, ${y}px)`;
      bar.style.width = `${row.offsetWidth}px`;
      bar.style.height = `${row.offsetHeight}px`;
      if (fresh) {
        void bar.offsetWidth;
        bar.style.transition = '';
        bar.classList.add('on');
      }
    });
    root.addEventListener('pointerleave', hide);
  }

  /* ======================================================= sliding markers */

  // Re-runs `sync` whenever the selection, the labels or the layout of `group` change.
  // `sync(true)` places the marker without animating: first layout, resizes, dialogs opening.
  function keepSynced(group, own, sync) {
    const inIcon = (n) => (n.closest ? n : n.parentElement)?.closest('svg');
    new MutationObserver((records) => {
      if (records.some((r) => !own.contains(r.target) && !inIcon(r.target))) sync(false);
    }).observe(group, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(() => sync(true)).observe(group);
    group.addEventListener('change', () => sync(false));
  }

  function place(node, jump, write) {
    if (jump) node.style.transition = 'none';
    write();
    if (!jump) return;
    void node.offsetWidth;
    node.style.transition = '';
  }

  // Position of `node` inside `frame` in layout pixels, even while a parent is being scaled.
  function boxIn(node, frame) {
    const a = node.getBoundingClientRect();
    const b = frame.getBoundingClientRect();
    const k = b.width ? frame.offsetWidth / b.width : 1;
    return { x: (a.left - b.left) * k, y: (a.top - b.top) * k, w: a.width * k, h: a.height * k, W: b.width * k, H: b.height * k };
  }

  // Chips and tabs whose active style inverts: the row is copied in active colours and clipped to
  // the selected item. Moving the clip slides the ink and flips every label exactly at its edge.
  function ink(row, item) {
    if (!row || still()) return;
    const layer = ghost('div', 'fx-ink');
    let copied = '';
    const sync = (jump) => {
      const items = $$(`:scope > ${item}`, row);
      if (!items.length) return;
      const markup = items.map((n) => n.className.replace(/\bactive\b/, '') + n.innerHTML).join('|');
      if (markup !== copied) {
        copied = markup;
        layer.replaceChildren(...items.map((n) => {
          const copy = make(n.tagName, `${n.className} active`);
          copy.innerHTML = n.innerHTML;
          copy.type = 'button'; // or Enter in the form around it would press it
          return copy;
        }));
      }
      if (layer.parentNode !== row) row.append(layer);
      const at = items.findIndex((n) => n.classList.contains('active'));
      layer.style.opacity = at < 0 ? '0' : '';
      if (at < 0 || !layer.offsetWidth) return;
      const b = boxIn(layer.children[at], layer);
      const radius = getComputedStyle(layer.children[at]).borderRadius;
      place(layer, jump, () => {
        layer.style.clipPath = `inset(${b.y - 1}px ${b.W - b.x - b.w - 1}px ${b.H - b.y - b.h - 1}px ${b.x - 1}px round ${radius})`;
      });
    };
    row.classList.add('fx-inked');
    sync(true);
    keepSynced(row, layer, sync);
  }

  // Segmented controls: one raised surface slides under the labels.
  function thumb(group) {
    if (!group || still()) return;
    const surface = ghost('span', 'fx-thumb');
    const sync = (jump) => {
      const active = $(':scope > button.active', group);
      surface.style.opacity = active ? '' : '0';
      if (!active || !group.offsetWidth) return;
      const b = boxIn(active, group);
      const s = getComputedStyle(group);
      place(surface, jump || !surface.style.width, () => {
        surface.style.transform = `translate(${b.x - parseFloat(s.borderLeftWidth)}px, ${b.y - parseFloat(s.borderTopWidth)}px)`;
        surface.style.width = `${b.w}px`;
        surface.style.height = `${b.h}px`;
      });
    };
    group.prepend(surface);
    group.classList.add('fx-thumbed');
    sync(true);
    keepSynced(group, surface, sync);
  }

  // Option cards: the selection ring travels to the chosen card.
  function halo(group) {
    if (!group || still()) return;
    const ring = ghost('span', 'fx-halo');
    const sync = (jump) => {
      const card = $('input:checked + .type-card', group);
      if (!card || !group.offsetWidth) return;
      const b = boxIn(card, group);
      place(ring, jump || !ring.style.width, () => {
        ring.style.transform = `translate(${b.x}px, ${b.y}px)`;
        ring.style.width = `${b.w}px`;
        ring.style.height = `${b.h}px`;
      });
    };
    group.append(ring);
    group.classList.add('fx-haloed');
    sync(true);
    keepSynced(group, ring, sync);
  }

  /* ================================================================ lists */

  // Runs once `node` scrolls into view; `i` is its position among those that arrived together.
  const waiting = new WeakMap();
  const gate = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      gate.unobserve(e.target);
      e.target.removeAttribute('data-await');
      waiting.get(e.target)?.(i);
    });
  }, { rootMargin: '0px 0px -20px 0px' });
  function onView(node, run) {
    if (!node || still()) return;
    node.setAttribute('data-await', '');
    waiting.set(node, run);
    gate.observe(node);
  }

  // Scores arrive a beat after their card: rings sweep round, bars run out, digits roll.
  function bloom(node, delay = 0) {
    $$('.ring > span, .score-bar .score', node).forEach((n) => roll(n, 0, { delay, duration: 1000, spin: true }));
    $$('.ring .fill', node).forEach((arc) => play(arc, [
      { strokeDashoffset: arc.getAttribute('stroke-dasharray') }, { strokeDashoffset: arc.getAttribute('stroke-dashoffset') },
    ], { delay, duration: 1500 }));
    $$('.bar > i', node).forEach((bar) => play(bar, [{ transform: 'translateX(-101%)' }, { transform: 'none' }], { delay, duration: 1300 }));
  }

  // The same team after an edit: its ring, bar and score carry on from the old value.
  function evolve(before, after) {
    const pairs = (sel) => { const old = $$(sel, before); return $$(sel, after).map((n, i) => [old[i], n]).filter(([a]) => a); };
    pairs('.ring .fill').forEach(([a, b]) => {
      const [from, to] = [a, b].map((n) => n.getAttribute('stroke-dashoffset'));
      if (from !== to) play(b, [{ strokeDashoffset: from }, { strokeDashoffset: to }], { duration: 1200 });
    });
    pairs('.bar > i, .progress > span').forEach(([a, b]) => { if (a.style.width !== b.style.width) play(b, [{ width: a.style.width }, { width: b.style.width }], { duration: 1200 }); });
    pairs('.ring > span, .score').forEach(([a, b]) => { if (a.firstChild?.data !== b.firstChild?.data) roll(b, Number(a.firstChild?.data) || 0); });
    const badge = $('.badge', after);
    if (badge && badge.textContent !== $('.badge', before)?.textContent) play(badge, POP, { duration: 700, easing: EASE.pop });
  }

  function enter(node, i = 0, base = 0) {
    if (node.matches('.podium-card')) return climb(node, base);
    const card = node.matches('.p-card');
    const delay = base + Math.min(i, 14) * (card ? 75 : 38);
    bloom(node, delay + 180);
    play(node, card ? [{ opacity: 0, transform: 'translateY(38px) scale(0.96)' }, { opacity: 1, transform: 'none' }] : rise(16), { delay, duration: card ? 1000 : 720 });
  }

  // The podium builds up to the winner: third, second, first. Medals drop in once their step stands.
  function climb(card, base = 0) {
    const delay = base + Number(card.dataset.step) * 210;
    bloom(card, delay + 430);
    play(card, [{ opacity: 0, transform: 'translateY(76px) scale(0.92)' }, { opacity: 1, transform: 'none' }], { delay, duration: 1250, easing: EASE.spring });
    play($('.medal', card), [{ opacity: 0, transform: 'translateY(-48px) rotate(-34deg) scale(0.5)' }, { opacity: 1, transform: 'none' }], { delay: delay + 360, duration: 1200, easing: EASE.pop });
    stagger($$('.place, h3, p, .badge', card), rise(10), { delay: delay + 260, step: 55 });
    stagger($$('.avatar', card), POP, { delay: delay + 640, step: 45, duration: 800, easing: EASE.pop });
  }

  // First appearance of a view. Teams below the fold wait until they're scrolled to.
  function arrive(view, base = 0) {
    const empty = $('.empty-state', view);
    if (empty) {
      const run = () => {
        play(empty, rise(24), { delay: base, duration: 900 });
        play($('.empty-icon', empty), [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], { delay: base + 140, duration: 1100, easing: EASE.pop });
        icon($('.empty-icon .i', empty), base + 420);
        stagger($$('h3, p, .btn', empty), rise(12, 4), { delay: base + 220, step: 80, duration: 850 });
      };
      return onScreen(empty.getBoundingClientRect()) ? run() : onView(empty, run);
    }
    const shell = $('[data-shell]', view);
    const nodes = $$('[data-key]', view);
    const visible = nodes.map((n) => onScreen(n.getBoundingClientRect()));
    if (shell && onScreen(shell.getBoundingClientRect())) play(shell, rise(20), { delay: base, duration: 800 });
    let i = 0;
    nodes.forEach((node, n) => (visible[n] ? enter(node, i++, base + 60) : onView(node, (at) => enter(node, at))));
    return undefined;
  }

  // Content on its way out: lifted off the page so the new content can take its place at once.
  function leave(view, nodes, rect) {
    const box = view.getBoundingClientRect();
    const layer = ghost('div', 'fx-leaving');
    layer.append(...nodes);
    if (rect) {
      // A row of a table that scrolls sideways is wider than the page, so it's cropped to the view.
      const left = Math.max(rect.left, box.left);
      const width = Math.min(rect.right, box.right) - left;
      layer.style.cssText = `left:${left - box.left}px;top:${rect.top - box.top}px;width:${width}px;right:auto;overflow-x:clip`;
      nodes[0].style.width = `${rect.width}px`;
      if (left > rect.left) nodes[0].style.marginLeft = `${rect.left - left}px`;
    }
    view.append(layer);
    ended(play(layer, [{ opacity: 1 }, { opacity: 0, ...(rect && { transform: 'scale(0.97)', filter: 'blur(3px)' }) }], { duration: 240, easing: 'ease-out', fill: 'both' }))
      .then(() => layer.remove());
  }

  // A detached table row needs a table around it, with the column widths it used to have.
  function asRow(node, cols) {
    if (node.tagName !== 'TR') return node;
    const table = make('table', 'data-table');
    const body = make('tbody');
    if (cols.length && cols.every(Boolean)) [...node.children].forEach((td, i) => { td.style.width = `${cols[i]}px`; });
    body.append(node);
    table.append(body);
    return table;
  }

  // Views are re-rendered whole. Call `track` before and the function it returns afterwards: teams
  // that are still there glide to their new place, new ones come in and the rest fade out.
  let arrivals = 0;
  function track(view) {
    if (still()) return () => {};
    const teams = new Map($$('[data-key]', view).map((node) => [node.dataset.key, {
      node,
      rect: node.getBoundingClientRect(),
      waiting: node.hasAttribute('data-await'),
      // Animations still running are picked up by the replacement.
      runs: node.getAnimations().map((a) => ({ frames: a.effect.getKeyframes(), timing: a.effect.getTiming(), at: a.currentTime })),
    }]));
    const was = {
      kind: view.dataset.kind,
      height: view.offsetHeight,
      shell: $('[data-shell]', view)?.offsetHeight || 0,
      cols: $$('.data-table th', view).filter(shown).map((th) => th.getBoundingClientRect().width),
      children: [...view.children].filter((n) => !n.classList.contains('fx-leaving')),
    };

    return ({ glow = false, morphing = false } = {}) => {
      const kind = view.dataset.kind;
      const nodes = $$('[data-key]', view);
      const rects = nodes.map((n) => n.getBoundingClientRect());

      if (morphing) {
        if (!nodes.length) arrive(view, 160);
        nodes.forEach((node, i) => (onScreen(rects[i]) ? bloom(node, 260) : onView(node, (at) => enter(node, at))));
        return;
      }
      if (kind !== was.kind) {
        if (was.children.length && onScreen(view.getBoundingClientRect())) leave(view, was.children);
        const turnNo = ++arrivals;
        whenOpen((early) => { if (turnNo === arrivals) arrive(view, early ? 480 : 60); });
        return;
      }

      let fresh = 0;
      nodes.forEach((node, i) => {
        const old = teams.get(node.dataset.key);
        teams.delete(node.dataset.key);
        if (old?.node === node) return undefined; // nothing was redrawn
        const rect = rects[i];
        if (!old) {
          if (!onScreen(rect)) return onView(node, (at) => enter(node, at));
          enter(node, fresh++, 60);
          if (glow) play(node, [{ backgroundColor: 'color-mix(in srgb, var(--text) 12%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 2600, delay: 300, easing: 'ease-out' });
          return undefined;
        }
        if (old.waiting && !onScreen(rect)) return onView(node, (at) => enter(node, at));
        old.runs.forEach((run) => { const again = node.animate(run.frames, run.timing); again.currentTime = run.at; });
        evolve(old.node, node);
        const x = old.rect.left - rect.left;
        const y = old.rect.top - rect.top;
        if (Math.abs(x) + Math.abs(y) < 1 || !(onScreen(rect) || onScreen(old.rect))) return undefined;
        // Teams coming from far off screen fade in nearby rather than shooting across the page.
        const far = Math.abs(y) > innerHeight;
        // Rows have no background of their own; gliding ones get one so they pass over the others.
        const solid = node.matches('.p-card, .podium-card, .ov-card') ? { zIndex: 1 } : { zIndex: 1, backgroundColor: 'var(--surface-solid)' };
        play(node, far ? rise(24) : [{ transform: `translate(${x}px, ${y}px)`, ...solid }, { transform: 'none', ...solid }], { duration: 700, easing: far ? EASE.out : EASE.spring });
        return undefined;
      });
      for (const { node, rect } of teams.values()) if (onScreen(rect)) leave(view, [asRow(node, was.cols)], rect);

      const shell = $('[data-shell]', view);
      const target = shell || view;
      const [from, to] = shell ? [was.shell, shell.offsetHeight] : [was.height, view.offsetHeight];
      if (nodes.length && from && (shell ? Math.abs(from - to) > 2 : from > to + 2)) play(target, [{ height: `${from}px` }, { height: `${to}px` }], { duration: 700, easing: EASE.spring });
    };
  }

  // Table, Showcase and Leaderboard are three layouts of the same teams, so switching between them
  // turns every visible team from one shape into the other.
  let morphs = 0;
  function morph(view, paint) {
    if (still() || document.hidden || !document.startViewTransition) return paint(false);
    const name = (on) => {
      const nodes = $$('[data-team]', view);
      const visible = nodes.map((node) => on && onScreen(node.getBoundingClientRect()));
      const named = new Set();
      nodes.forEach((node, i) => {
        const id = node.dataset.team;
        const take = visible[i] && named.size < 18 && !named.has(id);
        node.style.viewTransitionName = take ? `team-${id}` : '';
        node.style.viewTransitionClass = take ? 'fx-team' : '';
        if (take) named.add(id);
      });
      return named.size;
    };
    if (!name(true)) return paint(false);
    const run = ++morphs;
    root.classList.add('fx-morph');
    const transition = document.startViewTransition(() => {
      paint(true);
      name(true);
      // Whatever has no counterpart in the old view fades in underneath.
      const rest = $$('[data-shell], [data-key]', view).filter((n) => !n.style.viewTransitionName && !n.hasAttribute('data-await'));
      rest.forEach((n) => play(n, [{ opacity: 0 }, { opacity: 1 }], { delay: 180, duration: 420, easing: 'ease-out' }));
    });
    transition.ready.catch(() => { /* skipped: the new view is simply there */ });
    transition.finished.catch(() => {}).then(() => {
      if (run !== morphs) return;
      root.classList.remove('fx-morph');
      name(false);
    });
    return undefined;
  }

  // Runs `change`, then glides whatever moved and pops in whatever is new.
  function reflow(list, change, { key = (n) => n, frames = POP, easing = EASE.pop, duration = 650 } = {}) {
    if (still()) return change();
    const read = () => new Map(list().filter(shown).map((n) => [key(n), [n, n.getBoundingClientRect()]]));
    const before = read();
    const result = change();
    for (const [id, [node, r]] of read()) {
      const old = before.get(id)?.[1];
      if (!old) play(node, frames, { duration, easing });
      else if (Math.abs(old.left - r.left) + Math.abs(old.top - r.top) > 1) play(node, [{ transform: `translate(${old.left - r.left}px, ${old.top - r.top}px)` }, { transform: 'none' }], { duration: 600, easing: EASE.spring });
    }
    return result;
  }

  // Runs `change`, then eases `node` from its old width to the new one.
  function resize(node, change) {
    if (still() || !shown(node)) return void change();
    const from = node.getBoundingClientRect().width;
    change();
    const to = node.getBoundingClientRect().width;
    if (Math.abs(from - to) > 1) play(node, [{ width: `${from}px`, overflow: 'clip' }, { width: `${to}px`, overflow: 'clip' }], { duration: 550, easing: EASE.spring });
  }

  // Slides a block open from nothing, pushing the page down instead of jumping it.
  function unroll(node) {
    if (!node || still() || !shown(node)) return;
    const h = node.offsetHeight;
    play(node, [{ height: '0px', opacity: 0, overflow: 'clip' }, { height: `${h}px`, opacity: 1, overflow: 'clip' }], { duration: 800 });
    stagger([...node.firstElementChild.children], rise(10, 4), { delay: 220, step: 90 });
    playIcons(node, 500);
  }

  // Fills the board up to `count`. Newly taken seats light up one after another with a small hop;
  // seats that were given back go dark.
  const DARK_SEAT = 'color-mix(in srgb, var(--bg) 13%, transparent)';
  function seats(board, count, { delay = 0 } = {}) {
    const all = [...board.children];
    const before = all.filter((seat) => seat.classList.contains('on')).length;
    if (before === count) return;
    board.classList.add('is-setting');
    all.forEach((seat, i) => seat.classList.toggle('on', i < count));
    void board.offsetWidth;
    board.classList.remove('is-setting');
    const step = count - before > 12 ? 18 : 90;
    for (let i = before; i < count; i++) {
      const at = delay + (i - before) * step;
      play(all[i], [{ backgroundColor: DARK_SEAT }, { backgroundColor: 'var(--bg)' }], { delay: at, duration: 420, easing: 'ease-out' });
      play(all[i], [{ scale: 1 }, { scale: step > 20 ? 1.45 : 1.2, offset: 0.3 }, { scale: 1 }], { delay: at, duration: 700 });
    }
    for (let i = count; i < before; i++) play(all[i], [{ backgroundColor: 'var(--bg)' }, { backgroundColor: DARK_SEAT }], { duration: 500, easing: 'ease-out' });
  }

  // Drops a menu open and folds it away. `fold` settles when it's safe to hide.
  function unfold(menu) {
    if (still()) return;
    menu.getAnimations().forEach((a) => a.cancel());
    play(menu, [{ opacity: 0, transform: 'translateY(-10px) scale(0.92)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: EASE.spring });
    stagger($$(':scope > :not(.fx-glide)', menu), rise(-8, 3), { delay: 50, step: 45, duration: 550 });
    $$('.i', menu).forEach((svg, i) => icon(svg, 220 + i * 90));
  }
  function fold(menu) {
    const anim = play(menu, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px) scale(0.96)' }], { duration: 150, easing: EASE.in, fill: 'both' });
    return ended(anim).then(() => anim?.cancel());
  }

  // Control Center section: contents follow the direction the tab ink travelled.
  function panel(node, down = true) {
    const parts = $$(':scope > *', node).flatMap((n) => (n.matches('.overview-grid, .danger-list, .course-details, .pw-form') ? [...n.children] : [n])).filter(shown);
    stagger(parts, rise(down ? 18 : -18), { step: 38, duration: 650 });
    $$('.progress > span', node).forEach((bar) => play(bar, [{ transform: 'translateX(-101%)' }, { transform: 'none' }], { delay: 260, duration: 1200 }));
  }

  /* ============================================================== dialogs */

  // Which parts of each dialog come in one after another (heads and feet always do).
  const PARTS = {
    submitDialog: '.form-grid > *',
    rubricDialog: '.rubric-intro, .rubric > *',
    previewDialog: '.preview-head > *, .side-block',
    controlDialog: '.control-nav > button, .panel:not([hidden]) > :not(.overview-grid), .overview-grid > *',
    exportDialog: '.modal-body > .field-label, .export-formats > .type-option, .export-option, .export-hint',
    confirmDialog: '.confirm-body > *',
  };
  const openDialogs = [];

  // Opening and closing are CSS transitions on [open], so app.js simply calls showModal() and
  // close(). This adds what CSS can't know: where the dialog was opened from, what's stacked
  // underneath, and the contents arriving one by one.
  function watchDialogs() {
    const all = $$('dialog.modal');
    const measure = () => { if (!$('dialog[open]')) root.style.setProperty('--scrollbar', `${innerWidth - root.clientWidth}px`); };
    measure();
    window.addEventListener('resize', measure);

    // Runs before the click reaches the button's own handler. Keyboard clicks carry no position.
    document.addEventListener('click', (e) => {
      measure();
      const r = e.detail ? null : e.target.getBoundingClientRect?.();
      const x = r ? r.left + r.width / 2 : e.clientX;
      const y = r ? r.top + r.height / 2 : e.clientY;
      for (const dlg of all) {
        if (dlg.open || shown(dlg)) continue;
        dlg.style.setProperty('--from-x', `${clamp((x - innerWidth / 2) * 0.14, -90, 90).toFixed(1)}px`);
        dlg.style.setProperty('--from-y', `${clamp((y - innerHeight / 2) * 0.14, -60, 60).toFixed(1)}px`);
      }
    }, true);

    const changed = (dlg) => {
      const at = openDialogs.indexOf(dlg);
      if (dlg.open && at < 0) {
        openDialogs.push(dlg);
        root.classList.add('fx-locked');
        parts(dlg);
        toasts.surface();
      } else if (!dlg.open && at >= 0) {
        openDialogs.splice(at, 1);
        // The page unlocks once the dialog has left, so nothing shifts behind it.
        wait(still() ? 0 : 240).then(() => { if (!openDialogs.length) root.classList.remove('fx-locked'); });
      }
      all.forEach((d) => d.classList.toggle('is-under', d.open && d !== openDialogs.at(-1)));
    };
    const observer = new MutationObserver((records) => records.forEach((r) => changed(r.target)));
    all.forEach((dlg) => observer.observe(dlg, { attributes: true, attributeFilter: ['open'] }));

    easeHeights(all.filter((dlg) => !dlg.matches('.modal-xl, .modal-lg')));
  }

  function parts(dlg) {
    if (still()) return;
    const list = $$(`.modal-head > *, ${PARTS[dlg.id] || '.modal-body > *'}, .modal-foot > *`, dlg).filter(shown);
    stagger(list, rise(16), { delay: 70, step: Math.min(34, 460 / list.length), duration: 750 });
    icon($('[data-close] .i', dlg), 260);
    const badge = $('.login-badge, .confirm-icon', dlg);
    if (badge) {
      play(badge, [{ scale: 0.4 }, { scale: 1 }], { delay: 120, duration: 1000, easing: EASE.pop });
      icon($('.i', badge), 380);
    }
    bloom(dlg, 240);
    if (dlg.id === 'rubricDialog') stagger($$('.r-emoji', dlg), [{ scale: 0.3, rotate: '-30deg' }, { scale: 1, rotate: '0deg' }], { delay: 200, step: 60, duration: 1000, easing: EASE.pop });
    if (dlg.id === 'controlDialog') $$('.progress > span', dlg).forEach((bar) => play(bar, [{ transform: 'translateX(-101%)' }, { transform: 'none' }], { delay: 420, duration: 1200 }));
    if (dlg.id === 'previewDialog') play($('.device', dlg), [{ opacity: 0, transform: 'perspective(1600px) rotateX(14deg) translateY(70px) scale(0.94)' }, { opacity: 1, transform: 'none' }], { delay: 90, duration: 1200 });
  }

  // Content that grows or shrinks an open dialog (another field, a second row of names) eases its height.
  function easeHeights(all) {
    const heights = new WeakMap();
    const watcher = new ResizeObserver((entries) => {
      for (const { target: dlg } of entries) {
        if (dlg.dataset.sizing) continue;
        const from = heights.get(dlg) || 0;
        const to = dlg.open ? dlg.offsetHeight : 0;
        heights.set(dlg, to);
        if (still() || !from || !to || Math.abs(from - to) < 2) continue;
        // A scrollbar that isn't there at either end mustn't flash up in between.
        const body = $('.modal-body', dlg);
        dlg.dataset.sizing = body && body.scrollHeight <= body.clientHeight + 1 ? 'clip' : 'scroll';
        ended(play(dlg, [{ height: `${from}px` }, { height: `${to}px` }], { duration: 520, easing: EASE.spring })).then(() => { delete dlg.dataset.sizing; });
      }
    });
    all.forEach((dlg) => watcher.observe(dlg));
  }

  // The next project slides in while the preview stays open.
  function nextProject(dlg) {
    stagger($$('.preview-title > *, .side-block > *', dlg).filter(shown), [{ opacity: 0, transform: 'translateX(26px)' }, { opacity: 1, transform: 'none' }], { step: 28, duration: 700 });
    play($('.device', dlg), [{ opacity: 0.2, transform: 'translateX(46px) scale(0.97)' }, { opacity: 1, transform: 'none' }], { duration: 850 });
  }

  /* =============================================================== toasts */

  const toasts = (() => {
    const dock = $('#toasts');
    const cards = () => [...dock.children].filter((n) => !n.dataset.leaving);

    // Re-opening the popover lifts it above any dialog opened since.
    function surface() {
      if (!dock?.showPopover) return;
      if (dock.matches(':popover-open')) dock.hidePopover();
      dock.showPopover();
    }

    function add(node) {
      surface();
      reflow(cards, () => dock.append(node), {
        frames: [{ opacity: 0, transform: 'translateX(56px) scale(0.9)' }, { opacity: 1, transform: 'none' }], easing: EASE.spring, duration: 850,
      });
      play($('.t-icon', node), POP, { delay: 120, duration: 900, easing: EASE.pop });
      icon($('.t-icon .i', node), 260);
      stagger($$('.t-body > *', node), rise(8), { delay: 130, step: 60 });
    }

    // `x` is how far it was already swiped; it carries on in that direction.
    function remove(node, x = 0) {
      if (node.dataset.leaving) return;
      if (still()) return void node.remove();
      reflow(cards, () => {
        const top = node.offsetTop;
        node.dataset.leaving = '1';
        node.style.cssText += `;position:absolute;top:${top}px;left:0;right:0`;
      });
      const out = x < 0 ? -1 : 1;
      ended(play(node, [{ opacity: 1, transform: `translateX(${x}px)` }, { opacity: 0, transform: `translateX(${x + out * 90}px) scale(0.94)` }], { duration: 280, easing: EASE.in, fill: 'both' }))
        .then(() => node.remove());
    }

    // Swipe sideways to dismiss.
    function swipe(node, dismiss) {
      let start = null;
      let x = 0;
      node.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || e.button) return;
        start = e.clientX;
        x = 0;
        node.setPointerCapture(e.pointerId);
      });
      node.addEventListener('pointermove', (e) => {
        if (start === null) return;
        x = e.clientX - start;
        // The left edge resists: messages leave to the right.
        if (x < 0) x /= 5;
        node.style.transform = `translateX(${x}px)`;
        node.style.opacity = String(1 - Math.min(0.6, Math.abs(x) / 320));
      });
      const end = () => {
        if (start === null) return;
        start = null;
        node.style.transform = node.style.opacity = '';
        if (x > 90) dismiss(x);
        else if (x) play(node, [{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: 600, easing: EASE.spring });
      };
      node.addEventListener('pointerup', end);
      node.addEventListener('pointercancel', end);
    }

    // The bar runs down with the time left. Hovering pauses both (app.js holds the timer).
    const timer = (node, ms) => play($('.t-progress', node), [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear', fill: 'both' });

    // An open dialog makes the page behind it inert, messages included, so clicks are matched by position.
    const at = (x, y) => cards().find((n) => {
      const r = n.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }) || null;

    return { add, remove, swipe, timer, at, surface };
  })();

  /* ========================================================== celebration */

  // Confetti in the dashboard's own shape: the rounded seats of the cohort card, in the theme's greys.
  function confetti({ x = innerWidth / 2, y = innerHeight * 0.42, count = 110, power = 1 } = {}) {
    if (still() || document.hidden) return;
    const canvas = ghost('canvas', 'fx-confetti');
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * scale;
    canvas.height = innerHeight * scale;
    if ('popover' in canvas) canvas.popover = 'manual';
    document.body.append(canvas);
    canvas.showPopover?.();
    const ctx = canvas.getContext('2d');
    const css = getComputedStyle(root);
    const inks = ['--text', '--text', '--text-2', '--text-3', '--border-strong'].map((v) => css.getPropertyValue(v).trim());
    const bits = Array.from({ length: count }, (_, i) => {
      const angle = -Math.PI / 2 + between(-1.15, 1.15);
      const speed = between(420, 1180) * power;
      return {
        x: x + between(-14, 14), y: y + between(-8, 8), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: between(5, 11), spin: between(-7, 7), angle: between(0, 6.3), flip: between(0, 6.3), flutter: between(5, 12),
        life: between(1.7, 2.8), age: 0, ink: inks[i % inks.length],
      };
    });
    let last = performance.now();
    const started = last;
    requestAnimationFrame(function frame(now) {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let alive = false;
      for (const b of bits) {
        b.age += dt;
        if (b.age > b.life || b.y > innerHeight + 20) continue;
        alive = true;
        // Air drag slows the burst quickly; gravity then takes the pieces down at a drift.
        const drag = Math.exp(-2.1 * dt);
        b.vx = b.vx * drag + Math.sin(b.age * b.flutter * 0.6) * 26 * dt * 10;
        b.vy = b.vy * drag + 880 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.spin * dt;
        b.flip += b.flutter * dt;
        ctx.save();
        ctx.globalAlpha = clamp((b.life - b.age) / 0.6, 0, 1);
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.scale(1, Math.cos(b.flip));
        ctx.fillStyle = b.ink;
        ctx.beginPath();
        ctx.roundRect(-b.size / 2, -b.size / 2, b.size, b.size, b.size * 0.34);
        ctx.fill();
        ctx.restore();
      }
      if (alive && now - started < 5000) requestAnimationFrame(frame);
      else canvas.remove();
    });
  }

  // A soft ring of light that spreads over the page from a control.
  function wave(node) {
    if (!node || still()) return;
    const r = node.getBoundingClientRect();
    const ring = ghost('div', 'fx-wave');
    ring.style.left = `${r.left + r.width / 2}px`;
    ring.style.top = `${r.top + r.height / 2}px`;
    document.body.append(ring);
    ended(play(ring, [{ opacity: 1, transform: 'scale(0)' }, { opacity: 0, transform: 'scale(1.1)' }], { duration: 1500, easing: 'cubic-bezier(0.2, 0.6, 0.35, 1)', fill: 'both' })).then(() => ring.remove());
  }

  // A short shake for a field that needs attention.
  const nudge = (node, delay = 0) => play(node, [0, -6, 5, -3, 2, 0].map((x) => ({ translate: `${x}px 0` })), { delay, duration: 480, easing: 'ease-out' });
  const bump = (node, by = 1.12) => play(node, [{ scale: 1 }, { scale: by, offset: 0.3 }, { scale: 1 }], { duration: 600, easing: 'ease-out' });

  /* =========================================================== background */

  // The page grid answers the pointer: its lines brighten in a soft disc around it, cells it
  // crosses glow and fade, and now and then a pulse of light runs along a line.
  function ambience() {
    const sky = $('.aurora');
    if (!sky || still()) return;
    const CELL = 56; // grid size in styles.css

    const torch = make('div', 'fx-torch');
    const lines = make('i');
    torch.append(lines);
    sky.append(torch);
    const RADIUS = 280;
    const p = { x: innerWidth / 2, y: 200, tx: 0, ty: 0, cell: '' };
    const wrap = (v) => ((v % CELL) + CELL) % CELL;
    const follow = (dt) => {
      const k = pull(dt, 120);
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      const left = p.x - RADIUS;
      const top = p.y - RADIUS;
      torch.style.transform = `translate(${left}px, ${top}px)`;
      lines.style.transform = `translate(${-wrap(left)}px, ${-wrap(top)}px)`;
      return Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > 0.3;
    };
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || still()) return;
      p.tx = e.clientX;
      p.ty = e.clientY;
      if (!torch.classList.contains('on')) {
        p.x = p.tx;
        p.y = p.ty;
        torch.classList.add('on');
      }
      chase(follow);
      const cx = Math.floor(e.clientX / CELL);
      const cy = Math.floor(e.clientY / CELL);
      if (p.cell === `${cx},${cy}`) return;
      p.cell = `${cx},${cy}`;
      const cell = make('i', 'fx-cell');
      cell.style.transform = `translate(${cx * CELL}px, ${cy * CELL}px)`;
      sky.append(cell);
      ended(play(cell, [{ opacity: 1 }, { opacity: 0 }], { duration: 1400, easing: 'ease-out' })).then(() => cell.remove());
    }, { passive: true });
    root.addEventListener('pointerleave', () => { torch.classList.remove('on'); p.cell = ''; });

    // Beams only run while the top of the page, where the grid shows, is on screen.
    const beam = () => {
      if (document.hidden || still() || scrollY > innerHeight || $('dialog[open]')) return;
      const across = Math.random() < 0.6;
      const node = make('i', `fx-beam ${across ? 'is-x' : 'is-y'}`);
      const line = CELL * Math.round(across ? between(1, Math.min(9, innerHeight / CELL)) : between(1, innerWidth / CELL - 1));
      const start = across ? between(-0.1, 0.45) * innerWidth : -240;
      const run = across ? between(0.35, 0.6) * innerWidth : between(0.45, 0.8) * innerHeight;
      const at = (d) => (across ? `translate(${start + d}px, ${line}px)` : `translate(${line}px, ${start + d}px)`);
      sky.append(node);
      ended(play(node, [
        { opacity: 0, transform: at(0) }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.65 }, { opacity: 0, transform: at(run) },
      ], { duration: between(2400, 4200), easing: 'cubic-bezier(0.4, 0.1, 0.5, 1)' })).then(() => node.remove());
    };
    (function next() { setTimeout(() => { beam(); next(); }, between(900, 2600)); })();

    // Every few seconds a ripple of light crosses the seats, then the top badges catch it in turn.
    const quiet = () => document.hidden || still() || $('dialog[open]');
    const lightSeats = () => {
      const board = $('.seats');
      if (quiet() || !board || !onScreen(board.getBoundingClientRect())) return;
      [...board.children].forEach((seat) => play(seat, [{ opacity: 0 }, { opacity: 0.3 }, { opacity: 0 }], {
        pseudoElement: '::after', delay: Number(seat.style.getPropertyValue('--n')) * 55, duration: 650, easing: 'ease-in-out',
      }));
    };
    const lightBadges = () => {
      if (quiet()) return;
      $$('#view .badge.tier-excellent').filter((n) => onScreen(n.getBoundingClientRect())).slice(0, 6).forEach((badge, i) => play(badge, [{ transform: 'translateX(-110%)' }, { transform: 'translateX(110%)' }], {
        pseudoElement: '::after', delay: i * 140, duration: 1200, easing: EASE.inOut,
      }));
    };
    setTimeout(lightSeats, 3400);
    setInterval(lightSeats, 7500);
    setTimeout(() => setInterval(lightBadges, 7500), 3700);
  }

  /* ============================================================= entrance */

  let open;
  let openedAt = 0;
  const opened = new Promise((resolve) => { open = resolve; });
  // `early` tells callers that the page is still making its entrance, so they can fall in behind it.
  const whenOpen = (run) => opened.then(() => run(performance.now() - openedAt < 1200));

  // The logo is one stroke, so it can be drawn from its first point to its last.
  const drawLogo = (path, options) => play(path, [{ strokeDasharray: '1 1.2', strokeDashoffset: 1.08 }, { strokeDasharray: '1 1.2', strokeDashoffset: 0 }], { duration: 950, easing: EASE.inOut, ...options });

  // First visit in a tab: the logo draws itself in one line, then flies to its place in the top bar.
  async function logoIntro() {
    const home = $('.topbar .brand-mark');
    const cover = ghost('div', 'fx-cover');
    const tile = home.cloneNode(true);
    cover.append(tile);
    document.body.append(cover);
    const skipped = new Promise((resolve) => {
      ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, resolve, { once: true, passive: true, capture: true }));
    });

    // Laid out large and scaled down in flight, so the line stays sharp.
    const BIG = 2.6;
    tile.style.cssText = `width:${home.offsetWidth * BIG}px;height:${home.offsetHeight * BIG}px;border-radius:${12 * BIG}px`;
    play(tile, [{ opacity: 0, transform: 'scale(0.72)' }, { opacity: 1, transform: 'none' }], { duration: 850, easing: EASE.spring });
    const line = drawLogo($('path', tile), { delay: 140, duration: 820 });
    await Promise.race([ended(line).then(() => wait(130)), skipped]);

    try { sessionStorage.setItem('mdc-intro', '1'); } catch { /* plays again next time */ }
    const from = cover.getBoundingClientRect();
    const to = home.getBoundingClientRect();
    const x = to.left + to.width / 2 - (from.left + from.width / 2);
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    home.style.visibility = 'hidden';
    // Two curves, one per axis, bend the flight into an arc.
    play(tile, [{ translate: '0 0' }, { translate: `${x}px 0` }], { duration: 950, easing: 'cubic-bezier(0.6, 0, 0.15, 1)', fill: 'both' });
    const land = play(tile, [{ transform: 'none' }, { transform: `translateY(${y}px) scale(${1 / BIG})` }], { duration: 950, easing: 'cubic-bezier(0.75, 0, 0.2, 1)', fill: 'both' });
    play(cover, [{ backgroundColor: 'var(--bg)' }, { backgroundColor: 'transparent' }], { duration: 700, easing: 'ease-in-out', fill: 'both' });
    ended(land).then(() => {
      home.style.visibility = '';
      cover.remove();
      bump(home, 1.08);
    });
    await wait(400);
  }

  function hero(flown) {
    const soft = { duration: 950 };
    if (!flown) drawLogo($('.topbar .brand-mark path'), { delay: 80 });
    play($('.topbar .brand-text'), [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { delay: flown ? 380 : 80, ...soft });
    play($('.topbar .search'), [{ opacity: 0, transform: 'scaleX(0.9)' }, { opacity: 1, transform: 'none' }], { delay: 120, ...soft });
    stagger($$('.topbar-actions > *').filter(shown), rise(-14), { delay: 140, step: 55, ...soft });

    stagger($$('#statusPills > *'), rise(14, 6), { delay: 60, step: 70, ...soft });
    const badge = $('#heroProgram');
    play(badge, [{ opacity: 0, clipPath: 'inset(0 100% 0 0 round 999px)' }, { opacity: 1, clipPath: 'inset(-12px -24px -40px -24px round 999px)' }], { delay: 120, duration: 1100 });
    wait(800).then(() => { shine(badge); icon($('.i', badge)); });
    const title = $('.hero h1');
    letters(title, { delay: 160, step: 23 }).then(() => glint($('.grad-text', title)));
    stagger($$('#heroMeta > *'), [{ opacity: 0, transform: 'translateY(14px) scale(0.86)' }, { opacity: 1, transform: 'none' }], { delay: 460, step: 65, duration: 900, easing: EASE.spring });
    words($('#lede'), { delay: 420, step: 18 });
    stagger($$('.hero-actions > *'), rise(18), { delay: 590, step: 65, ...soft });

    play($('#cohort'), [{ opacity: 0, transform: 'perspective(1400px) rotateX(18deg) rotateY(-12deg) translateY(64px) scale(0.92)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'perspective(1400px)' }], { delay: 180, duration: 1500 });
    stagger($$('.cohort-top > *, .cohort-count > *, .cohort-foot > *'), rise(14), { delay: 430, step: 55, ...soft });
    play($('#cohort .kicker'), [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: 520, pseudoElement: '::before', duration: 900 });
    const board = $('.seats');
    if (board) [...board.children].forEach((seat) => play(seat, [{ opacity: 0, scale: 0.1 }, { opacity: 1, scale: 1 }], { delay: 480 + Number(seat.style.getPropertyValue('--n')) * 24, duration: 900, easing: EASE.pop }));

    const stats = $('#stats');
    const strip = (delay) => {
      play(stats, rise(34), { delay, duration: 1100 });
      $$('.stat', stats).forEach((cell, i) => {
        stagger($$('.stat-head, .stat-value, .stat-sub', cell), rise(14), { delay: delay + 160 + i * 90, step: 70, ...soft });
        icon($('.stat-icon .i', cell), delay + 520 + i * 90);
      });
    };
    if (onScreen(stats.getBoundingClientRect())) strip(400);
    else onView(stats, () => strip(0));
  }

  // Everything below the hero waits to be scrolled to.
  function sections() {
    const late = () => (performance.now() - openedAt < 900 ? 520 : 0);
    const head = $('.section-head');
    onView(head, () => {
      const delay = late();
      const kicker = $('.kicker', head);
      play(kicker, [{ opacity: 0 }, { opacity: 1 }], { delay, duration: 600 });
      play(kicker, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay, duration: 900, pseudoElement: '::before' });
      letters($('h2', head), { delay: delay + 60, step: 24, duration: 1000 });
      play($('.section-meta', head), rise(10, 4), { delay: delay + 260 });
    });
    const bar = $('.toolbar');
    onView(bar, () => {
      const delay = late() + 120;
      stagger($$('.chips > .chip', bar), [{ opacity: 0, transform: 'translateY(12px) scale(0.9)' }, { opacity: 1, transform: 'none' }], { delay, step: 45, duration: 800, easing: EASE.spring });
      play($('.chips > .fx-ink', bar), [{ opacity: 0 }, { opacity: 1 }], { delay: delay + 260, duration: 500 });
      play($('.segmented', bar), rise(12), { delay: delay + 200, duration: 800 });
    });

    onView($('.footer-inner'), () => {
      stagger($$('.footer-brand, .footer-links > *'), rise(12), { step: 60 });
      drawLogo($('.footer-brand path'), { delay: 160 });
    });
    onView($('.footer-credit'), () => stagger($$('.footer-credit > *'), rise(12), { step: 110 }));
    const mark = $('.footer-mark');
    onView(mark, () => stagger($$('.fx-split > i', mark), [{ transform: 'translateY(105%) rotate(7deg)' }, { transform: 'none' }], { step: 48, duration: 1400 }));
  }

  // Called once, after app.js has rendered the page for the first time.
  async function entrance() {
    watchIcons();
    watchPointer();
    watchRows();
    watchDialogs();

    let flown = false;
    if (!still()) {
      // Opened in a background tab: the entrance waits until someone is looking.
      if (document.hidden) await new Promise((resolve) => { document.addEventListener('visibilitychange', resolve, { once: true }); });
      // Headings are measured letter by letter, so they need their real font first.
      const fonts = ['600 80px Geist', '500 14px Geist', '500 11px "Geist Mono"'].map((f) => document.fonts.load(f, 'Project Showcase 0123'));
      await Promise.race([Promise.all(fonts).catch(() => {}), wait(1200)]);
      wordmark($('#footerMark'));
      ink($('#chips'), '.chip');
      ink($('#controlNav'), 'button');
      $$('.segmented').forEach(thumb);
      $$('.type-switch, .export-formats').forEach(halo);
      if (root.classList.contains('fx-intro')) {
        await logoIntro();
        flown = true;
      }
    }
    root.classList.remove('fx-hold', 'fx-intro');
    openedAt = performance.now();
    open();
    if (still()) return;
    hero(flown);
    sections();
    ambience();
  }

  return {
    play, stagger, rise, playIcons, swap, roll, seats, bump, nudge, wordmark, track, morph,
    reflow, resize, unroll, unfold, fold, panel, nextProject, toasts, confetti, wave, whenOpen, entrance,
  };
})();
