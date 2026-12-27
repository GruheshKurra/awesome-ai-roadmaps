// Small, dependency-free AI demos. Each one does the real computation in the browser.
(() => {
  const TAU = Math.PI * 2;
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
  const softmax = xs => {
    const top = Math.max(...xs);
    const e = xs.map(x => Math.exp(x - top));
    const sum = e.reduce((a, b) => a + b, 0);
    return e.map(x => x / sum);
  };
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // ---------- small DOM kit ----------
  const h = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'class') node.className = v;
      else if (k in node && k !== 'list') node[k] = v;
      else node.setAttribute(k, v);
    }
    node.append(...kids.filter(k => k != null));
    return node;
  };
  const button = (label, onclick, cls = 'btn small') => h('button', { type: 'button', class: cls, onclick }, label);
  let sliderId = 0;
  const slider = (label, min, max, step, value, oninput, show = v => v) => {
    const out = h('output', { id: 'slider-value-' + ++sliderId });
    const input = h('input', { type: 'range', min, max, step, 'aria-label': label, 'aria-describedby': out.id });
    const row = h('div', { class: 'ctl' }, h('span', {}, label), out, input);
    const display = v => {
      out.textContent = show(v);
      input.setAttribute('aria-valuetext', out.textContent);
    };
    input.addEventListener('input', () => { display(+input.value); oninput(+input.value); });
    row.set = v => { input.value = v; display(v); };
    row.set(value);
    return row;
  };
  const choice = (label, options, value, onpick) => {
    const group = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    const paint = v => [...group.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    options.forEach(([v, text]) => {
      const b = button(text, () => { paint(v); onpick(v); }, 'seg-btn');
      b.dataset.v = v;
      group.append(b);
    });
    paint(value);
    group.set = paint;
    return h('div', { class: 'ctl' }, h('span', {}, label), group);
  };
  const toggle = (label, checked, onchange) => {
    const input = h('input', { type: 'checkbox', checked });
    input.addEventListener('change', () => onchange(input.checked));
    return h('label', { class: 'ctl check' }, input, h('span', {}, label));
  };
  // A canvas that is drawn in w x h units whatever its size on screen.
  const board = (w, ht, label) => {
    const el = h('canvas', { class: 'board', role: 'img', 'aria-label': label });
    const dpr = Math.min(2, devicePixelRatio || 1);
    el.width = w * dpr; el.height = ht * dpr;
    el.style.aspectRatio = `${w} / ${ht}`;
    const ctx = el.getContext('2d');
    ctx.scale(dpr, dpr);
    const at = e => {
      const r = el.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * w, (e.clientY - r.top) / r.height * ht];
    };
    return { el, ctx, w, h: ht, at };
  };
  const pixels = (n, m) => {
    const c = document.createElement('canvas');
    c.width = n; c.height = m;
    const ctx = c.getContext('2d');
    return { c, ctx, img: ctx.createImageData(n, m) };
  };
  const dot = (ctx, x, y, r, fill, ring) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill; ctx.fill();
    if (ring) { ctx.lineWidth = 1.5; ctx.strokeStyle = ring; ctx.stroke(); }
  };
  // Runs tick() every frame while playing and on screen.
  const loop = (el, tick) => {
    let on = false, visible = true, id = 0;
    const frame = () => { id = 0; if (on && visible) { if (tick() === false) on = false; else queue(); } self.onchange?.(on); };
    const queue = () => { if (!id) id = requestAnimationFrame(frame); };
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (on && visible) queue(); }).observe(el);
    const self = {
      play() { on = true; queue(); self.onchange?.(on); },
      stop() { on = false; self.onchange?.(on); },
      flip() { on ? self.stop() : self.play(); },
      get on() { return on; },
    };
    return self;
  };
  const onTheme = fn => {
    new MutationObserver(fn).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', fn);
  };
  const layout = (root, stage, controls) => {
    root.replaceChildren(h('div', { class: 'demo-stage' }, ...stage), h('div', { class: 'demo-controls' }, ...controls));
  };

  // ---------- linear regression ----------
  const regression = root => {
    const { el, ctx } = board(640, 360, 'Observed points and the prediction line. Values are in the table below.');
    const ys = [2, 5, 5, 7, 11]; // x is the index of each observation.
    const stats = h('p', { class: 'demo-stats', role: 'status' });
    const rows = h('tbody');
    const table = h('table', { class: 'att-table' },
      h('thead', {}, h('tr', {}, ...['x', 'y', 'Prediction', 'Error²'].map(t => h('th', { scope: 'col' }, t)))), rows);
    const slope = slider('Slope', 0, 2.5, .1, 1, () => draw());
    const intercept = slider('Intercept', 0, 4, .1, 2, () => draw());
    const outlier = toggle('Move the last point from 11 to 3', false, on => { ys[4] = on ? 3 : 11; draw(); });
    const fit = () => {
      // Least squares for equally spaced x values 0 to 4.
      const meanY = ys.reduce((a, b) => a + b) / ys.length;
      const meanX = (ys.length - 1) / 2;
      const m = ys.reduce((sum, y, x) => sum + (x - meanX) * (y - meanY), 0)
              / ys.reduce((sum, y, x) => sum + (x - meanX) ** 2, 0);
      slope.set(+m.toFixed(1));
      intercept.set(+(meanY - m * meanX).toFixed(1));
      draw();
    };
    const reset = () => {
      outlier.querySelector('input').checked = false;
      ys[4] = 11;
      slope.set(1);
      intercept.set(2);
      draw();
    };
    const X = x => 60 + 134 * x;
    const Y = y => 312 - 20 * y;
    const line = (x, y, u, v, color, width) => {
      ctx.beginPath();
      ctx.moveTo(X(x), Y(y));
      ctx.lineTo(X(u), Y(v));
      ctx.lineWidth = width;
      ctx.strokeStyle = css(color);
      ctx.stroke();
    };
    const draw = () => {
      const m = +slope.querySelector('input').value, b = +intercept.querySelector('input').value;
      ctx.fillStyle = css('--surface');
      ctx.fillRect(0, 0, 640, 360);
      ctx.font = '600 23px system-ui';
      ctx.fillStyle = css('--muted');
      ctx.textAlign = 'right';
      for (let y = 0; y <= 14; y += 2) {
        line(0, y, 4, y, '--line', 2);
        ctx.fillText(y, 42, Y(y) + 8);
      }
      ctx.textAlign = 'center';
      ctx.fillText('y', X(0), 22);
      ctx.fillText('x', 625, Y(0) + 8);
      line(0, b, 4, m * 4 + b, '--accent-text', 5);
      let sum = 0;
      rows.replaceChildren();
      ys.forEach((y, x) => {
        const prediction = m * x + b, square = (y - prediction) ** 2;
        sum += square;
        ctx.fillStyle = css('--muted');
        ctx.fillText(x, X(x), 345);
        ctx.setLineDash([6, 4]);
        line(x, y, x, prediction, '--ink', 3);
        ctx.setLineDash([]);
        dot(ctx, X(x), Y(y), 10, css('--class-b'), css('--ink'));
        rows.append(h('tr', {}, ...[x, y, prediction.toFixed(1), square.toFixed(2)].map(v => h('td', {}, String(v)))));
      });
      const equation = m === 0 ? String(b) : (m === 1 ? 'x' : m + 'x') + (b ? ' + ' + b : '');
      stats.textContent = 'y = ' + equation + ' · Mean squared error: ' + (sum / ys.length).toFixed(2);
    };
    layout(root, [el, stats, h('details', { class: 'predictions' }, h('summary', {}, 'Check the five predictions'), table)], [
      slope, intercept, outlier,
      h('div', { class: 'btn-row' }, button('Best fit', fit, 'btn primary small'), button('Reset', reset)),
      h('p', { class: 'muted small-text' }, 'The dots are observations. The line gives your predictions. Shorten the dashed gaps to reduce the error.'),
    ]);
    draw();
    onTheme(draw);
  };

  // ---------- neural network ----------
  const DATA = {
    circles: n => Array.from({ length: n }, (_, i) => {
      const y = i % 2, r = y ? .28 * Math.sqrt(Math.random()) : .62 + .22 * Math.random(), a = TAU * Math.random();
      return [r * Math.cos(a), r * Math.sin(a), y];
    }),
    moons: n => Array.from({ length: n }, (_, i) => {
      const y = i % 2, a = Math.PI * Math.random();
      const [cx, cy, s] = y ? [.28, .16, -1] : [-.28, -.16, 1];
      return [cx + .56 * Math.cos(a) + .06 * randn(), cy - s * .56 * Math.sin(a) + s * .24 + .06 * randn(), y];
    }),
    xor: n => Array.from({ length: n }, () => {
      const x = .08 + .8 * Math.random(), y = .08 + .8 * Math.random(), sx = Math.random() < .5 ? -1 : 1, sy = Math.random() < .5 ? -1 : 1;
      return [x * sx, y * sy, sx === sy ? 1 : 0];
    }),
    spiral: n => Array.from({ length: n }, (_, i) => {
      const y = i % 2, t = Math.sqrt(Math.random()), a = t * 1.5 * TAU / 1.6 + y * Math.PI;
      return [.88 * t * Math.cos(a) + .02 * randn(), .88 * t * Math.sin(a) + .02 * randn(), y];
    }),
  };

  // Multilayer perceptron with a sigmoid output, trained on the full batch with Adam.
  class MLP {
    constructor(sizes, act) {
      this.sizes = sizes; this.act = act; this.t = 0;
      this.layers = sizes.slice(1).map((n, l) => {
        const m = sizes[l], w = new Float64Array(n * (m + 1));
        const gain = act === 'relu' ? Math.sqrt(2 / m) : Math.sqrt(1 / m);
        for (let i = 0; i < w.length; i++) w[i] = (i % (m + 1) === m ? .2 : gain) * randn();
        return { n, m, w, g: new Float64Array(w.length), a: new Float64Array(w.length), b: new Float64Array(w.length), out: new Float64Array(n), d: new Float64Array(n) };
      });
    }
    forward(x) {
      let input = x;
      const last = this.layers.length - 1;
      this.layers.forEach((L, l) => {
        for (let i = 0; i < L.n; i++) {
          const o = i * (L.m + 1);
          let z = L.w[o + L.m];
          for (let j = 0; j < L.m; j++) z += L.w[o + j] * input[j];
          L.out[i] = l === last ? 1 / (1 + Math.exp(-z)) : this.act === 'relu' ? Math.max(0, z) : Math.tanh(z);
        }
        input = L.out;
      });
      return input[0];
    }
    train(data, lr) {
      const N = this.layers.length;
      let loss = 0, right = 0;
      this.layers.forEach(L => L.g.fill(0));
      for (const p of data) {
        const out = this.forward(p), y = p[2], q = clamp(out, 1e-9, 1 - 1e-9);
        loss -= y ? Math.log(q) : Math.log(1 - q);
        right += (out > .5 ? 1 : 0) === y;
        for (let l = N - 1; l >= 0; l--) {
          const L = this.layers[l], next = this.layers[l + 1], prev = l ? this.layers[l - 1].out : p;
          for (let i = 0; i < L.n; i++) {
            if (!next) L.d[i] = out - y;
            else {
              let s = 0;
              for (let k = 0; k < next.n; k++) s += next.w[k * (next.m + 1) + i] * next.d[k];
              L.d[i] = s * (this.act === 'relu' ? +(L.out[i] > 0) : 1 - L.out[i] ** 2);
            }
            const o = i * (L.m + 1);
            for (let j = 0; j < L.m; j++) L.g[o + j] += L.d[i] * prev[j];
            L.g[o + L.m] += L.d[i];
          }
        }
      }
      this.t++;
      const c1 = 1 - .9 ** this.t, c2 = 1 - .999 ** this.t;
      for (const L of this.layers) for (let i = 0; i < L.w.length; i++) {
        const g = L.g[i] / data.length;
        L.a[i] = .9 * L.a[i] + .1 * g;
        L.b[i] = .999 * L.b[i] + .001 * g * g;
        L.w[i] -= lr * (L.a[i] / c1) / (Math.sqrt(L.b[i] / c2) + 1e-8);
      }
      return { loss: loss / data.length, acc: right / data.length };
    }
  }

  const network = root => {
    const S = 420, G = 56;
    const b = board(S, S, 'Two classes of points, with the area each class covers according to the network');
    const px = pixels(G, G);
    const s = { set: 'circles', width: 8, depth: 2, act: 'tanh', lr: .03, steps: 0, last: null, hist: [], cls: 1 };
    const stats = h('p', { class: 'demo-stats', 'aria-live': 'off' });
    const chart = board(420, 70, 'Loss over time');
    let net, data;
    const pos = v => (v + 1) / 2 * S;
    const draw = () => {
      const A = rgb(css('--class-a')), B = rgb(css('--class-b')), bg = rgb(css('--surface'));
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        const p = net.forward([(x + .5) / G * 2 - 1, (y + .5) / G * 2 - 1]);
        const c = mix(bg, p > .5 ? A : B, .1 + Math.abs(p - .5) * .75);
        px.img.data.set([c[0], c[1], c[2], 255], (y * G + x) * 4);
      }
      px.ctx.putImageData(px.img, 0, 0);
      b.ctx.imageSmoothingEnabled = true;
      b.ctx.drawImage(px.c, 0, 0, S, S);
      const ring = css('--surface');
      for (const p of data) dot(b.ctx, pos(p[0]), pos(p[1]), 4.5, css(p[2] ? '--class-a' : '--class-b'), ring);
      const m = s.last;
      stats.textContent = m ? `Step ${s.steps} · loss ${m.loss.toFixed(3)} · ${Math.round(m.acc * 100)}% correct` : 'Untrained: the boundary is random';
      const { ctx, w, h: H } = chart;
      ctx.clearRect(0, 0, w, H);
      ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2; ctx.beginPath();
      const top = Math.max(.7, ...s.hist);
      s.hist.forEach((v, i) => ctx.lineTo(i / Math.max(60, s.hist.length - 1) * w, H - 4 - v / top * (H - 8)));
      ctx.stroke();
    };
    const step = (n = 1) => {
      for (let i = 0; i < n; i++) { s.last = net.train(data, s.lr); s.steps++; }
      s.hist.push(s.last.loss);
      if (s.hist.length > 600) s.hist = s.hist.filter((_, i) => i % 2);
    };
    const run = loop(b.el, () => {
      step(3); draw();
    });
    const fresh = () => {
      net = new MLP([2, ...Array(s.depth).fill(s.width), 1], s.act);
      Object.assign(s, { steps: 0, last: null, hist: [] });
      draw();
    };
    const load = () => { data = DATA[s.set](200); fresh(); };
    load();
    const sets = choice('Data', [['spiral', 'Spiral'], ['moons', 'Moons'], ['circles', 'Circles'], ['xor', 'XOR']], s.set, v => { s.set = v; load(); });
    const play = button('Train', () => run.flip(), 'btn primary small');
    run.onchange = on => { play.textContent = on ? 'Pause' : 'Train'; };
    b.el.classList.add('is-drawable');
    b.el.addEventListener('click', e => { const [x, y] = b.at(e); data.push([x / S * 2 - 1, y / S * 2 - 1, s.cls]); draw(); });
    layout(root, [b.el, stats, chart.el], [
      h('div', { class: 'btn-row' }, play, button('One step', () => { step(); draw(); }), button('Start over', fresh)),
      sets,
      slider('Neurons per layer', 1, 16, 1, s.width, v => { s.width = v; fresh(); }),
      slider('Hidden layers', 0, 3, 1, s.depth, v => { s.depth = v; fresh(); }),
      choice('Activation', [['tanh', 'tanh'], ['relu', 'ReLU']], s.act, v => { s.act = v; fresh(); }),
      slider('Learning rate', -3, 0, .1, Math.log10(s.lr), v => { s.lr = 10 ** v; }, v => (10 ** v).toPrecision(2)),
      choice('Click the plot to add', [['1', 'Orange'], ['0', 'Blue']], '1', v => { s.cls = +v; }),
    ]);
    onTheme(draw);
  };

  // ---------- gradient descent ----------
  const SURFACES = {
    bowl: { f: (x, y) => .5 * x * x + 4 * y * y, g: (x, y) => [x, 8 * y], start: [-1.7, .8] },
    valleys: { f: (x, y) => (x * x - 1) ** 2 + y * y + .3 * x + .3, g: (x, y) => [4 * x * (x * x - 1) + .3, 2 * y], start: [1.75, 1.2] },
    saddle: { f: (x, y) => .5 * x * x - y * y + .25 * y ** 4 + 1, g: (x, y) => [x, -2 * y + y ** 3], start: [-1.7, 0.02] },
  };
  const descent = root => {
    const S = 420, G = 105, R = 2;
    const b = board(S, S, 'Contour map of the loss with the path taken by gradient descent');
    const px = pixels(G, G);
    const stats = h('p', { class: 'demo-stats' });
    const s = { surface: 'bowl', lr: .1, m: 0, path: [], v: [0, 0], note: '' };
    const to = v => (v + R) / (2 * R) * S;
    const draw = () => {
      const { f } = SURFACES[s.surface], bg = rgb(css('--surface')), c = rgb(css('--class-b'));
      let top = 0;
      const vals = new Float64Array(G * G);
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        const v = Math.sqrt(Math.max(0, f((x + .5) / G * 2 * R - R, (y + .5) / G * 2 * R - R)));
        vals[y * G + x] = v; top = Math.max(top, v);
      }
      vals.forEach((v, i) => { const k = mix(bg, c, .06 + .6 * Math.floor(v / top * 14) / 14); px.img.data.set([k[0], k[1], k[2], 255], i * 4); });
      px.ctx.putImageData(px.img, 0, 0);
      b.ctx.drawImage(px.c, 0, 0, S, S);
      const ctx = b.ctx;
      ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2.5; ctx.beginPath();
      s.path.forEach(([x, y]) => ctx.lineTo(to(x), to(y)));
      ctx.stroke();
      s.path.forEach(([x, y], i) => dot(ctx, to(x), to(y), i === s.path.length - 1 ? 7 : 3, css('--accent'), i === s.path.length - 1 ? css('--surface') : null));
      const [x, y] = s.path[s.path.length - 1];
      stats.textContent = `Step ${s.path.length - 1} · loss ${f(x, y).toPrecision(3)}${s.note ? ' · ' + s.note : ''}`;
    };
    const reset = (p = SURFACES[s.surface].start) => { run.stop(); s.path = [p]; s.v = [0, 0]; s.note = ''; draw(); };
    const step = () => {
      const [x, y] = s.path[s.path.length - 1], g = SURFACES[s.surface].g(x, y);
      s.v = s.v.map((v, i) => s.m * v - s.lr * g[i]);
      const p = [x + s.v[0], y + s.v[1]];
      s.path.push(p);
      if (Math.hypot(...p) > 12) s.note = 'diverged, the learning rate is too high';
      else if (Math.hypot(...g) < 1e-3 && Math.hypot(...s.v) < 1e-3) s.note = 'settled';
      else if (s.path.length > 400) s.note = 'stopped after 400 steps';
      draw();
      return !s.note;
    };
    let wait = 0;
    const run = loop(b.el, () => (++wait % 5 ? true : step()));
    const play = button('Run', () => { if (s.note) reset(s.path[0]); run.flip(); }, 'btn primary small');
    run.onchange = on => { play.textContent = on ? 'Pause' : 'Run'; };
    b.el.classList.add('is-drawable');
    b.el.addEventListener('click', e => reset(b.at(e).map(v => v / S * 2 * R - R)));
    layout(root, [b.el, stats], [
      h('div', { class: 'btn-row' }, play, button('One step', () => { if (!s.note) step(); }), button('Reset', () => reset())),
      choice('Loss surface', [['bowl', 'Long bowl'], ['valleys', 'Two valleys'], ['saddle', 'Saddle']], s.surface, v => { s.surface = v; reset(); }),
      slider('Learning rate', .01, .3, .01, s.lr, v => { s.lr = v; reset(s.path[0]); }, v => v.toFixed(2)),
      slider('Momentum', 0, .95, .05, s.m, v => { s.m = v; reset(s.path[0]); }, v => v.toFixed(2)),
    ]);
    reset();
    onTheme(draw);
  };

  // ---------- tokenizer (byte pair encoding, on characters) ----------
  const split = text => (text.match(/\s*\S+|\s+$/g) || []).map(w => [...w]);
  const join = (word, a, b) => {
    const out = [];
    for (let i = 0; i < word.length; i++) {
      if (word[i] === a && word[i + 1] === b) { out.push(a + b); i++; } else out.push(word[i]);
    }
    return out;
  };
  const learnMerges = (text, limit) => {
    let words = split(text);
    const merges = [];
    while (merges.length < limit) {
      const count = new Map();
      words.forEach(w => w.slice(1).forEach((c, i) => { const k = w[i] + '\u0000' + c; count.set(k, (count.get(k) || 0) + 1); }));
      let best = null, n = 1;
      count.forEach((v, k) => { if (v > n) { n = v; best = k; } });
      if (!best) break;
      const [a, b] = best.split('\u0000');
      merges.push([a, b, n]);
      words = words.map(w => join(w, a, b));
    }
    return merges;
  };
  const tokenizer = root => {
    const sample = 'the lower tower is newer than the lowest tower, and the newest tower is wider than the widest flower';
    const s = { n: 12, merges: [] };
    const area = h('textarea', { rows: 4, spellcheck: false, maxLength: 1500, 'aria-label': 'Training text' });
    area.value = sample;
    const probe = h('input', { type: 'text', class: 'text-input', spellcheck: false, maxLength: 200, 'aria-label': 'New text to encode' });
    probe.value = 'the slower newest shower';
    const view = h('div', { class: 'tokens' }), test = h('div', { class: 'tokens' }), stats = h('p', { class: 'demo-stats' }), rules = h('ol', { class: 'merges' });
    const chips = (box, tokens) => box.replaceChildren(...tokens.map((t, i) => h('span', { class: `tok t${i % 5}` }, t.replace(/ /g, '·').replace(/\n/g, '↵'))));
    const encode = text => split(text).flatMap(w => s.merges.slice(0, s.n).reduce((acc, [a, b]) => join(acc, a, b), w));
    const draw = () => {
      const tokens = encode(area.value), used = s.merges.slice(0, s.n);
      chips(view, tokens); chips(test, encode(probe.value));
      const vocab = new Set([...area.value, ...used.map(([a, b]) => a + b)]).size;
      stats.textContent = `${area.value.length} characters → ${tokens.length} tokens · vocabulary of ${vocab}`;
      rules.replaceChildren(...used.slice(-8).reverse().map(([a, b, n], i) => {
        const li = h('li', {}, h('code', {}, a.replace(/ /g, '·')), ' + ', h('code', {}, b.replace(/ /g, '·')), h('span', { class: 'muted' }, ` seen ${n} times`));
        li.value = used.length - i;
        return li;
      }));
      if (!used.length) rules.replaceChildren(h('li', { class: 'muted plain' }, 'No merges yet: every character is its own token.'));
    };
    const count = slider('Merges learned', 0, 60, 1, s.n, v => { s.n = v; draw(); });
    const learn = () => { s.merges = learnMerges(area.value, 60); draw(); };
    area.addEventListener('input', learn);
    probe.addEventListener('input', draw);
    layout(root, [h('p', { class: 'demo-label' }, 'Training text, split into tokens'), view, stats, h('p', { class: 'demo-label' }, 'New text, encoded with the same merges'), test], [
      count,
      h('label', { class: 'ctl' }, h('span', {}, 'Training text'), area),
      h('label', { class: 'ctl' }, h('span', {}, 'New text'), probe),
      h('div', { class: 'ctl' }, h('span', {}, 'Latest merges'), rules),
    ]);
    learn();
  };

  // ---------- attention ----------
  const attention = root => {
    // Hand-made vectors so every number can be followed: [is a thing, is an action, describes a state].
    const words = [
      ['The', [.2, .1, .1], [.1, 0, 0]], ['cat', [.4, 1.2, .8], [2.4, .1, .3]], ['sat', [1.9, .2, .3], [.1, 2.2, .3]],
      ['because', [.2, 1.3, .9], [0, .2, .2]], ['it', [2.6, .2, .4], [.7, 0, .1]], ['was', [1.2, .3, 1.7], [0, 1.1, .4]], ['tired', [2.1, .4, .3], [.2, .1, 2.3]],
    ];
    const start = words.map(w => [...w[1]]);
    const s = { q: 4, mask: false, scale: true };
    const strip = h('div', { class: 'att-words' }), table = h('table', { class: 'att-table' }), grid = h('div', { class: 'att-grid', role: 'img', 'aria-label': 'Attention weights for every pair of words' });
    const weights = i => {
      const raw = words.map(w => w[2].reduce((sum, k, d) => sum + k * words[i][1][d], 0));
      const scaled = raw.map((v, j) => (s.mask && j > i ? -Infinity : s.scale ? v / Math.sqrt(3) : v));
      return { raw, scaled, p: softmax(scaled) };
    };
    const names = ['A thing', 'An action', 'A state'];
    const sliders = names.map((n, d) => slider(n, 0, 3, .1, words[s.q][1][d], v => { words[s.q][1][d] = v; draw(); }, v => v.toFixed(1)));
    const who = h('span', {});
    const draw = () => {
      const { raw, scaled, p } = weights(s.q);
      who.textContent = `What “${words[s.q][0]}” is looking for`;
      strip.replaceChildren(...words.map(([w], j) => {
        const b = button('', () => { s.q = j; sliders.forEach((x, d) => x.set(words[j][1][d])); draw(); }, 'att-word');
        b.append(h('strong', {}, w), h('span', {}, `${Math.round(p[j] * 100)}%`));
        b.style.setProperty('--w', p[j]);
        b.setAttribute('aria-pressed', String(j === s.q));
        return b;
      }));
      const f = v => (Number.isFinite(v) ? v.toFixed(2) : '−∞');
      table.replaceChildren(
        h('thead', {}, h('tr', {}, ...['Word', 'q · k', s.scale ? '÷ √3' : 'unscaled', 'softmax'].map(t => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...words.map(([w], j) => h('tr', {}, h('th', { scope: 'row' }, w), h('td', {}, f(raw[j])), h('td', {}, f(scaled[j])), h('td', {}, p[j].toFixed(2))))));
      grid.replaceChildren(...words.flatMap((_, i) => weights(i).p.map(v => { const c = h('i', { class: i === s.q ? 'row-on' : '' }); c.style.setProperty('--w', v); return c; })));
    };
    layout(root, [h('p', { class: 'demo-label' }, 'Click a word to see where it looks'), strip, h('div', { class: 'att-split' }, table, h('div', {}, grid, h('p', { class: 'muted small-text' }, 'All words at once: each row is one word looking at the others.')))], [
      h('div', { class: 'ctl' }, who), ...sliders,
      toggle('Causal mask: hide later words, like GPT', s.mask, v => { s.mask = v; draw(); }),
      toggle('Scale by √d', s.scale, v => { s.scale = v; draw(); }),
      h('div', { class: 'btn-row' }, button('Reset vectors', () => { words.forEach((w, i) => { w[1] = [...start[i]]; }); sliders.forEach((x, d) => x.set(words[s.q][1][d])); draw(); })),
    ]);
    draw();
  };

  // ---------- sampling ----------
  const PROMPTS = {
    sky: ['The sky is', { blue: 5.2, clear: 4.3, falling: 3.1, the: 2.6, dark: 3.8, grey: 3.5, limitless: 2.2, green: 1.2, delicious: -.8, seventeen: -1.6 }],
    story: ['Once upon a', { time: 8.1, midnight: 3.9, dream: 3.1, hill: 2.4, summer: 2.2, Tuesday: 1.4, mattress: 1.1, star: 2.9, planet: 1.6, spreadsheet: -.6 }],
    lunch: ['For lunch I had', { a: 4.4, some: 3.9, pizza: 3.8, soup: 3.6, rice: 3.4, nothing: 3.3, leftovers: 3.2, sushi: 3.1, regrets: 1.7, gravel: -1 }],
  };
  const sampling = root => {
    const s = { prompt: 'sky', t: 1, k: 10, p: 1, counts: {}, n: 0 };
    const bars = h('div', { class: 'bars' }), stats = h('p', { class: 'demo-stats' }), line = h('p', { class: 'prompt-line' });
    const dist = () => {
      const items = Object.entries(PROMPTS[s.prompt][1]).sort((a, b) => b[1] - a[1]);
      const base = softmax(items.map(i => i[1])), hot = softmax(items.map(i => i[1] / s.t));
      // Top-k first, then top-p on what is left, the usual order in LLM libraries.
      const kSum = hot.slice(0, s.k).reduce((x, y) => x + y, 0);
      let mass = 0;
      const kept = hot.map((v, i) => { const ok = i < s.k && mass < s.p - 1e-9; if (ok) mass += v / kSum; return ok ? v / kSum : 0; });
      return items.map(([w], i) => ({ w, base: base[i], now: kept[i] / mass }));
    };
    const pick = d => { let r = Math.random(); for (const x of d) { r -= x.now; if (r < 0) return x.w; } return d.findLast(x => x.now > 0).w; };
    const draw = (word = '____') => {
      const d = dist();
      line.replaceChildren(PROMPTS[s.prompt][0] + ' ', h('mark', {}, word));
      bars.replaceChildren(...d.map(x => {
        const row = h('div', { class: `bar-row${x.now ? '' : ' cut'}` }, h('span', { class: 'bar-word' }, x.w), h('span', { class: 'bar-track' }, h('i', { class: 'ghost' }), h('i', { class: 'live' })), h('span', { class: 'bar-val' }, x.now ? `${(x.now * 100).toFixed(x.now < .1 ? 1 : 0)}%` : 'cut'), h('span', { class: 'bar-count muted' }, s.n ? `×${s.counts[x.w] || 0}` : ''));
        row.style.setProperty('--base', x.base); row.style.setProperty('--now', x.now);
        return row;
      }));
      const left = d.filter(x => x.now).length;
      stats.textContent = `${left} of ${d.length} words can be picked${s.n ? ` · ${s.n} samples drawn` : ''}`;
    };
    const change = fn => v => { fn(v); s.counts = {}; s.n = 0; draw(); };
    const take = n => { const d = dist(); let w; for (let i = 0; i < n; i++) { w = pick(d); s.counts[w] = (s.counts[w] || 0) + 1; } s.n += n; draw(w); };
    layout(root, [line, bars, stats], [
      h('div', { class: 'btn-row' }, button('Sample a word', () => take(1), 'btn primary small'), button('Sample 100', () => take(100))),
      choice('Prompt', [['sky', 'Sky'], ['story', 'Story'], ['lunch', 'Lunch']], s.prompt, change(v => { s.prompt = v; })),
      slider('Temperature', .1, 3, .1, s.t, change(v => { s.t = v; }), v => v.toFixed(1)),
      slider('Top-k', 1, 10, 1, s.k, change(v => { s.k = v; })),
      slider('Top-p', .1, 1, .05, s.p, change(v => { s.p = v; }), v => v.toFixed(2)),
      h('p', { class: 'muted small-text' }, 'The pale bar is the starting probability at temperature 1. The scores are made up for this demo.'),
    ]);
    draw();
  };

  // ---------- convolution ----------
  const KERNELS = {
    outline: [-1, -1, -1, -1, 8, -1, -1, -1, -1], vertical: [-1, 0, 1, -2, 0, 2, -1, 0, 1], horizontal: [-1, -2, -1, 0, 0, 0, 1, 2, 1],
    blur: [.11, .11, .11, .11, .11, .11, .11, .11, .11], sharpen: [0, -1, 0, -1, 5, -1, 0, -1, 0],
  };
  const convolution = root => {
    const N = 28, S = 336, C = S / N;
    const input = board(S, S, 'Input drawing, 28 by 28 pixels'), output = board(S, S, 'Filtered output, 26 by 26 pixels');
    const s = { img: new Float64Array(N * N), k: [...KERNELS.vertical], at: [12, 8] };
    const stats = h('p', { class: 'demo-stats' });
    const sum = (x, y) => { let t = 0; for (let i = 0; i < 9; i++) t += s.k[i] * s.img[(y + (i / 3 | 0)) * N + x + i % 3]; return t; };
    const preset = kind => {
      s.img.fill(0);
      const set = (x, y, v = 1) => { if (x >= 0 && y >= 0 && x < N && y < N) s.img[y * N + x] = Math.max(s.img[y * N + x], v); };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const d = Math.hypot(x - 13.5, y - 13.5);
        if (kind === 'ring' && Math.abs(d - 8.5) < 1.6) set(x, y);
        if (kind === 'square' && x > 6 && x < 21 && y > 6 && y < 21) set(x, y);
        if (kind === 'seven' && ((y > 4 && y < 8 && x > 6 && x < 21) || (y >= 8 && y < 24 && Math.abs(x - (20 - (y - 8) * .55)) < 1.6))) set(x, y);
      }
    };
    const draw = () => {
      const bg = rgb(css('--surface-2')), ink = rgb(css('--ink')), A = rgb(css('--class-a')), B = rgb(css('--class-b'));
      const cell = (ctx, x, y, c) => { ctx.fillStyle = `rgb(${c.map(Math.round)})`; ctx.fillRect(x * C, y * C, C + .5, C + .5); };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) cell(input.ctx, x, y, mix(bg, ink, s.img[y * N + x]));
      const out = [];
      for (let y = 0; y < N - 2; y++) for (let x = 0; x < N - 2; x++) out.push(sum(x, y));
      const top = Math.max(1e-6, ...out.map(Math.abs));
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) cell(output.ctx, x, y, rgb(css('--surface')));
      out.forEach((v, i) => cell(output.ctx, i % (N - 2) + 1, (i / (N - 2) | 0) + 1, mix(bg, v > 0 ? A : B, Math.abs(v) / top)));
      const [x, y] = s.at;
      for (const [ctx, bx, by, n] of [[input.ctx, x, y, 3], [output.ctx, x + 1, y + 1, 1]]) {
        ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2.5; ctx.strokeRect(bx * C, by * C, n * C, n * C);
      }
      const v = sum(x, y);
      stats.textContent = `The outlined 3×3 patch becomes one output pixel: ${v.toFixed(2)}`;
    };
    let pen = null;
    const paint = e => {
      const [px, py] = input.at(e), x = px / C | 0, y = py / C | 0;
      s.at = [clamp(x - 1, 0, N - 3), clamp(y - 1, 0, N - 3)];
      if (pen !== null) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + i < N && y + j < N && x >= 0 && y >= 0) s.img[(y + j) * N + x + i] = pen;
      draw();
    };
    input.el.classList.add('is-drawable'); input.el.style.touchAction = 'none';
    input.el.addEventListener('pointerdown', e => { const [px, py] = input.at(e); pen = s.img[(py / C | 0) * N + (px / C | 0)] > .5 ? 0 : 1; input.el.setPointerCapture(e.pointerId); paint(e); });
    input.el.addEventListener('pointermove', paint);
    input.el.addEventListener('pointerup', () => { pen = null; });
    input.el.addEventListener('pointercancel', () => { pen = null; });
    const cells = s.k.map((v, i) => { const el = h('input', { type: 'number', step: 'any', 'aria-label': `Filter row ${(i / 3 | 0) + 1}, column ${i % 3 + 1}` }); el.value = v; el.addEventListener('input', () => { s.k[i] = +el.value || 0; pick.querySelector('.seg').set(''); draw(); }); return el; });
    const pick = choice('Filter', [['vertical', 'Vertical edges'], ['horizontal', 'Horizontal edges'], ['outline', 'Outline'], ['blur', 'Blur'], ['sharpen', 'Sharpen']], 'vertical', v => { s.k = [...KERNELS[v]]; cells.forEach((c, i) => { c.value = s.k[i]; }); draw(); });
    layout(root, [h('div', { class: 'two-up' }, h('figure', {}, input.el, h('figcaption', {}, 'Input. Draw here; start on ink to erase.')), h('figure', {}, output.el, h('figcaption', {}, 'Output. Orange is positive, blue is negative.'))), stats], [
      pick,
      h('div', { class: 'ctl' }, h('span', {}, 'Filter weights, edit them'), h('div', { class: 'kernel' }, ...cells)),
      h('div', { class: 'btn-row' }, ...[['seven', 'Seven'], ['ring', 'Ring'], ['square', 'Square']].map(([v, t]) => button(t, () => { preset(v); draw(); })), button('Clear', () => { s.img.fill(0); draw(); })),
    ]);
    preset('seven'); draw();
    onTheme(draw);
  };

  // ---------- k-means ----------
  const PALETTE = ['#ff5a1f', '#3b6ef6', '#12a150', '#9b4dca', '#e0a100', '#0fa3b1'];
  const kmeans = root => {
    const S = 420;
    const b = board(S, S, 'Points colored by their nearest cluster center');
    const stats = h('p', { class: 'demo-stats' });
    const s = { k: 4, init: 'random', pts: [], c: [], owner: [], phase: 'assign', rounds: 0, done: false };
    const near = (x, y) => { let best = 0, d = Infinity; s.c.forEach(([a, b2], i) => { const e = (x - a) ** 2 + (y - b2) ** 2; if (e < d) { d = e; best = i; } }); return [best, d]; };
    const scatter = () => {
      const mids = Array.from({ length: 4 }, (_, i) => { const a = i / 4 * TAU + Math.random() * .9; return [S / 2 + 125 * Math.cos(a), S / 2 + 125 * Math.sin(a)]; });
      s.pts = Array.from({ length: 220 }, (_, i) => mids[i % 4].map(v => clamp(v + 26 * randn(), 8, S - 8)));
    };
    const seed = () => {
      run.stop();
      const any = () => [...s.pts[Math.random() * s.pts.length | 0]];
      s.c = [any()];
      while (s.c.length < s.k) {
        if (s.init === 'random') { s.c.push(any()); continue; }
        const d = s.pts.map(p => near(...p)[1]);
        let r = Math.random() * d.reduce((a, v) => a + v, 0), i = 0;
        while (i < d.length - 1 && (r -= d[i]) > 0) i++;
        s.c.push([...s.pts[i]]);
      }
      Object.assign(s, { owner: [], phase: 'assign', rounds: 0, done: false });
      draw();
    };
    const draw = () => {
      const ctx = b.ctx, bg = css('--surface');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
      if (s.owner.length) {
        ctx.globalAlpha = .13;
        for (let y = 0; y < S; y += 7) for (let x = 0; x < S; x += 7) { ctx.fillStyle = PALETTE[near(x + 3.5, y + 3.5)[0]]; ctx.fillRect(x, y, 7, 7); }
        ctx.globalAlpha = 1;
      }
      s.pts.forEach(([x, y], i) => dot(ctx, x, y, 4, s.owner.length ? PALETTE[s.owner[i]] : css('--muted')));
      s.c.forEach(([x, y], i) => { dot(ctx, x, y, 11, css('--ink')); dot(ctx, x, y, 8, PALETTE[i]); });
      const cost = s.owner.length ? s.pts.reduce((a, [x, y], i) => a + (x - s.c[s.owner[i]][0]) ** 2 + (y - s.c[s.owner[i]][1]) ** 2, 0) / s.pts.length / 100 : null;
      stats.textContent = cost === null ? 'Centers placed. Next: give each point to its nearest center' : `Round ${s.rounds} · average squared distance ${cost.toFixed(1)}${s.done ? ' · settled' : s.phase === 'move' ? ' · next: move the centers' : ' · next: reassign the points'}`;
    };
    const step = () => {
      if (s.phase === 'assign') {
        const owner = s.pts.map(p => near(...p)[0]);
        s.done = s.owner.length === owner.length && owner.every((o, i) => o === s.owner[i]);
        s.owner = owner; s.phase = 'move';
        if (!s.done) s.rounds++;
      } else {
        s.c = s.c.map((c, k) => { const mine = s.pts.filter((_, i) => s.owner[i] === k); return mine.length ? [0, 1].map(d => mine.reduce((a, p) => a + p[d], 0) / mine.length) : c; });
        s.phase = 'assign';
      }
      draw();
      return !s.done;
    };
    let wait = 0;
    const run = loop(b.el, () => (++wait % 28 ? true : step()));
    const play = button('Run', () => { if (s.done) seed(); run.flip(); }, 'btn primary small');
    run.onchange = on => { play.textContent = on ? 'Pause' : 'Run'; };
    b.el.classList.add('is-drawable');
    b.el.addEventListener('click', e => { s.pts.push(b.at(e)); Object.assign(s, { owner: [], phase: 'assign', done: false }); draw(); });
    layout(root, [b.el, stats], [
      h('div', { class: 'btn-row' }, play, button('One step', () => { if (!s.done) step(); }), button('New centers', seed), button('New points', () => { scatter(); seed(); })),
      slider('Clusters (k)', 1, 6, 1, s.k, v => { s.k = v; seed(); }),
      choice('Starting centers', [['random', 'Random points'], ['plus', 'k-means++']], s.init, v => { s.init = v; seed(); }),
    ]);
    scatter(); seed();
    onTheme(draw);
  };

  // ---------- diffusion ----------
  const diffusion = root => {
    const S = 420, T = 60, M = 500;
    const b = board(S, S, 'A cloud of dots turning from noise into a shape');
    const stats = h('p', { class: 'demo-stats' });
    const s = { shape: 'text', data: [], x: [], eps: [], t: T, from: 'noise' };
    // Cosine schedule: a scales the clean point, d is the noise level.
    const lv = t => { const q = clamp(t / T, 0, 1) * Math.PI / 2 * .995; return [Math.cos(q), Math.sin(q)]; };
    const shapes = {
      text: () => {
        const n = 120, c = document.createElement('canvas'); c.width = c.height = n;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.font = '800 92px Helvetica, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('AI', n / 2, n / 2 + 4);
        const d = ctx.getImageData(0, 0, n, n).data, on = [];
        for (let i = 0; i < n * n; i++) if (d[i * 4 + 3] > 128) on.push([(i % n) / n * 2.6 - 1.3, (i / n | 0) / n * 2.6 - 1.3]);
        return Array.from({ length: M }, () => on[Math.random() * on.length | 0]);
      },
      heart: () => Array.from({ length: M }, (_, i) => { const a = i / M * TAU; return [16 * Math.sin(a) ** 3 / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17]; }),
      spiral: () => Array.from({ length: M }, (_, i) => { const r = Math.sqrt(i / M), a = r * 3 * TAU / 1.5; return [1.15 * r * Math.cos(a), 1.15 * r * Math.sin(a)]; }),
    };
    const draw = () => {
      const ctx = b.ctx, u = S / 5.2, [a, d] = lv(s.t);
      ctx.fillStyle = css('--surface'); ctx.fillRect(0, 0, S, S);
      ctx.globalAlpha = .75;
      const c = css('--accent');
      s.x.forEach(([x, y]) => dot(ctx, S / 2 + x * u, S / 2 + y * u, 2.6, c));
      ctx.globalAlpha = 1;
      const pct = Math.round(d * 100);
      stats.textContent = `Noise level ${pct}% · signal ${Math.round(a * 100)}%${s.from === 'noise' && s.t === T ? ' · pure noise, press Generate' : ''}`;
    };
    // Exact denoiser for this set of dots: the average of all dots, weighted by how likely each one is.
    const clean = ([x, y], a, d) => {
      let top = -Infinity;
      const w = s.data.map(([u, v]) => { const e = -((x - a * u) ** 2 + (y - a * v) ** 2) / (2 * d * d); if (e > top) top = e; return e; });
      let sum = 0, cx = 0, cy = 0;
      w.forEach((e, i) => { const p = Math.exp(e - top); sum += p; cx += p * s.data[i][0]; cy += p * s.data[i][1]; });
      return [cx / sum, cy / sum];
    };
    const back = () => {
      const [a, d] = lv(s.t), [a2, d2] = lv(s.t - 1);
      s.x = s.x.map(p => { const c = clean(p, a, d); return p.map((v, i) => a2 * c[i] + d2 * (v - a * c[i]) / d); });
      s.t--; level.set(s.t); draw();
      return s.t > 0;
    };
    let wait = 0;
    const run = loop(b.el, () => (++wait % 2 ? true : back()));
    const noise = () => { run.stop(); s.from = 'noise'; s.t = T; level.set(T); s.x = s.data.map(() => [randn(), randn()]); draw(); };
    const forward = t => { run.stop(); s.from = 'data'; s.t = t; const [a, d] = lv(t); s.x = s.data.map((p, i) => p.map((v, k) => a * v + d * s.eps[i][k])); draw(); };
    const level = slider('Add noise', 0, T, 1, T, forward, v => `${v} / ${T}`);
    const play = button('Generate', () => { if (!run.on && s.t === 0) noise(); run.flip(); }, 'btn primary small');
    run.onchange = on => { play.textContent = on ? 'Pause' : 'Generate'; };
    const load = () => { s.data = shapes[s.shape](); s.eps = s.data.map(() => [randn(), randn()]); noise(); };
    layout(root, [b.el, stats], [
      h('div', { class: 'btn-row' }, play, button('New noise', noise)),
      choice('Shape to learn', [['text', 'AI'], ['heart', 'Heart'], ['spiral', 'Spiral']], s.shape, v => { s.shape = v; load(); }),
      level,
      h('p', { class: 'muted small-text' }, 'Drag the slider to destroy the shape with noise. Press Generate to run it backwards.'),
    ]);
    load();
    onTheme(draw);
  };

  const demos = { 'linear-regression': regression, 'neural-network': network, 'gradient-descent': descent, tokenizer, attention, sampling, convolution, 'k-means': kmeans, diffusion };
  document.querySelectorAll('[data-demo]').forEach(root => demos[root.dataset.demo]?.(root));
})();
