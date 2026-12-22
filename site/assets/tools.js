// Skill map, interview practice, project ideas, study planner and progress pages.
(() => {
  const main = document.querySelector('main[data-page]');
  if (!main) return;
  const $ = id => document.getElementById(id);
  const root = document.body.dataset.root;
  const SITE = 'https://gruheshkurra.github.io/awesome-ai-roadmaps/';
  const load = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === typeof fallback && Array.isArray(v) === Array.isArray(fallback) ? v : fallback; } catch { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
  const doneIn = slug => new Set(load('progress:' + slug, []));
  const data = () => fetch(root + 'data.json').then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
  const h = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k === 'class' ? node.className = v : k in node ? node[k] = v : node.setAttribute(k, v);
    node.append(...kids.filter(k => k != null));
    return node;
  };
  const time = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
  const isoDay = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const plus = (d, days) => { const x = new Date(d); x.setDate(x.getDate() + days); return x; };
  const say = (btn, text) => { const old = btn.dataset.label ||= btn.textContent; btn.textContent = text; clearTimeout(btn.timer); btn.timer = setTimeout(() => { btn.textContent = old; }, 1800); };
  const copy = (btn, text) => navigator.clipboard.writeText(text).then(() => say(btn, 'Copied'), () => say(btn, 'Copy blocked'));
  const download = (name, blob) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const chips = pick => {
    const all = [...main.querySelectorAll('.chip')];
    all.forEach(c => c.addEventListener('click', () => { all.forEach(x => x.setAttribute('aria-pressed', String(x === c))); pick(c.dataset.topic); }));
  };

  const pages = {
    // ---------- skill map ----------
    map() {
      const map = main.querySelector('.map'), panel = $('map-panel');
      const nodes = new Map([...map.querySelectorAll('.node')].map(n => [n.dataset.slug, n]));
      const before = new Map([...nodes].map(([s, n]) => [s, n.dataset.before ? n.dataset.before.split(' ') : []]));
      const lines = [...map.querySelectorAll('.edges path')];
      const idle = panel.innerHTML;
      let picked = null;
      const name = s => nodes.get(s).textContent;
      const list = (slugs, none) => (slugs.length ? slugs.map(name).join(', ') : none);
      const light = slug => {
        map.classList.toggle('has-pick', !!slug);
        const up = slug ? before.get(slug) : [], down = slug ? [...before].filter(([, b]) => b.includes(slug)).map(([s]) => s) : [];
        const lit = new Set([slug, ...up, ...down]), pre = new Set([slug, ...up]), post = new Set([slug, ...down]);
        nodes.forEach((n, s) => { n.classList.toggle('pick', s === slug); n.classList.toggle('rel', lit.has(s) && s !== slug); });
        lines.forEach(l => l.classList.toggle('on', !!slug && ((pre.has(l.dataset.from) && pre.has(l.dataset.to)) || (post.has(l.dataset.from) && post.has(l.dataset.to)))));
        return { up, down };
      };
      const pick = slug => {
        picked = slug;
        const { up, down } = light(slug);
        if (!slug) { panel.innerHTML = idle; return; }
        panel.replaceChildren(h('div', { class: 'map-info' },
          h('div', {}, h('h2', {}, name(slug)), h('p', {}, h('strong', {}, 'Comes after: '), list(up, 'nothing, you can start here')), h('p', {}, h('strong', {}, 'Leads to: '), list(down, 'nothing further on this map'))),
          h('div', { class: 'btn-row' }, h('a', { class: 'btn primary small', href: `../${slug}/` }, 'Open roadmap'), h('a', { class: 'btn small', href: `../plan/?goal=${slug}` }, 'Plan it'))));
      };
      nodes.forEach((n, slug) => {
        n.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || picked === slug) return; e.preventDefault(); pick(slug); });
        n.addEventListener('mouseenter', () => { if (!picked) light(slug); });
        n.addEventListener('mouseleave', () => { if (!picked) light(null); });
      });
      map.addEventListener('click', e => { if (!e.target.closest('.node')) pick(null); });
      addEventListener('keydown', e => { if (e.key === 'Escape' && picked) pick(null); });
      data().then(d => d.roadmaps.forEach(r => {
        const done = doneIn(r.slug);
        nodes.get(r.slug)?.style.setProperty('--done', r.steps.filter(s => done.has(s.video)).length / r.steps.length);
      })).catch(() => { /* the map works without progress */ });
    },

    // ---------- interview practice ----------
    interview() {
      const items = [...main.querySelectorAll('.qa')];
      const known = load('interview', {});
      let topic = 'all', queue = [], total = 0;
      const inTopic = () => items.filter(q => topic === 'all' || q.closest('.qa-group').dataset.topic === topic);
      const paint = () => {
        items.forEach(q => q.classList.toggle('known', !!known[q.dataset.id]));
        const mine = inTopic();
        $('known').textContent = `${mine.filter(q => known[q.dataset.id]).length} of ${mine.length} known`;
      };
      chips(t => {
        topic = t;
        main.querySelectorAll('.qa-group').forEach(g => { g.hidden = t !== 'all' && g.dataset.topic !== t; });
        paint();
      });
      const show = () => {
        const q = queue[0], answer = $('practice-a');
        const over = !q;
        $('practice-count').textContent = over ? '' : `${total - queue.length + 1} of ${total}`;
        $('practice-q').textContent = over ? 'That is all of them. Nice work.' : q.querySelector('summary span').textContent;
        answer.hidden = true;
        $('practice-show').hidden = over;
        $('practice-yes').hidden = $('practice-no').hidden = true;
        main.querySelector('.practice-tip').hidden = over;
        if (!over) {
          answer.children[0].textContent = q.querySelector('p').textContent;
          answer.children[1].replaceChildren(q.querySelector('.qa-link a').cloneNode(true));
        }
        $('practice-q').focus({ preventScroll: true });
      };
      $('practice-start').addEventListener('click', () => {
        const mine = inTopic(), fresh = mine.filter(q => !known[q.dataset.id]);
        queue = [...(fresh.length ? fresh : mine)];
        for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
        total = queue.length;
        $('practice').hidden = false; $('qa-list').hidden = true;
        show();
      });
      $('practice-exit').addEventListener('click', () => { $('practice').hidden = true; $('qa-list').hidden = false; paint(); $('practice-start').focus(); });
      $('practice-show').addEventListener('click', () => { $('practice-a').hidden = false; $('practice-show').hidden = true; $('practice-yes').hidden = $('practice-no').hidden = false; $('practice-yes').focus(); });
      const answer = right => {
        const q = queue.shift();
        if (right) known[q.dataset.id] = 1; else { delete known[q.dataset.id]; queue.push(q); }
        save('interview', known);
        show();
      };
      $('practice-yes').addEventListener('click', () => answer(true));
      $('practice-no').addEventListener('click', () => answer(false));
      const jump = () => { const q = location.hash.length > 1 && $(decodeURIComponent(location.hash.slice(1))); if (q && q.matches('.qa')) { q.open = true; q.scrollIntoView({ block: 'center' }); } };
      addEventListener('hashchange', jump);
      jump(); paint();
    },

    // ---------- project ideas ----------
    projects() {
      const cards = [...main.querySelectorAll('.idea')], built = load('built', {}), level = $('level');
      let topic = 'all', last = null;
      const open = () => cards.filter(c => !c.hidden);
      const apply = () => {
        cards.forEach(c => { c.hidden = !((topic === 'all' || c.dataset.topic === topic) && (level.value === 'all' || c.dataset.level === level.value)); });
        $('empty').hidden = open().length > 0;
        $('spin-btn').disabled = !open().length;
      };
      chips(t => { topic = t; apply(); });
      level.addEventListener('change', apply);
      cards.forEach(c => {
        const box = c.querySelector('input');
        const paint = () => c.classList.toggle('is-done', box.checked);
        box.checked = !!built[c.dataset.id]; paint();
        box.addEventListener('change', () => { box.checked ? built[c.dataset.id] = 1 : delete built[c.dataset.id]; save('built', built); paint(); });
      });
      $('spin-btn').addEventListener('click', () => {
        const pool = open().filter(c => !c.classList.contains('is-done') && c !== last), from = pool.length ? pool : open();
        last?.classList.remove('is-picked');
        last = from[Math.floor(Math.random() * from.length)];
        last.classList.add('is-picked');
        last.scrollIntoView({ block: 'center' });
        last.querySelector('.idea-foot > a').focus({ preventScroll: true });
      });
    },

    // ---------- study planner ----------
    plan() {
      const goal = $('goal'), hours = $('hours'), start = $('start'), first = $('first'), form = $('plan-form');
      const q = new URLSearchParams(location.search);
      if (q.get('goal') && [...goal.options].some(o => o.value === q.get('goal'))) goal.value = q.get('goal');
      if (+q.get('hours') >= 1 && +q.get('hours') <= 30) hours.value = q.get('hours');
      if (['1', '2'].includes(q.get('pace'))) form.elements.pace.value = q.get('pace');
      let wanted = new Set((q.get('first') || '').split(',').filter(Boolean));
      start.value = isoDay(new Date());
      let site, by, plan;
      const day = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const before = slug => {
        const seen = new Set(), walk = s => by.get(s).needs.forEach(n => { if (!seen.has(n)) { walk(n); seen.add(n); } });
        walk(slug);
        return [...seen];
      };
      const offer = () => {
        const list = goal.value.startsWith('path:') ? [] : before(goal.value);
        first.hidden = !list.length;
        first.querySelector('div').replaceChildren(...list.map(s => {
          const r = by.get(s), left = r.steps.filter(x => !doneIn(s).has(x.video));
          return h('label', { class: 'check' }, h('input', { type: 'checkbox', value: s, checked: wanted.has(s) && left.length > 0, disabled: !left.length }), h('span', {}, r.title + (left.length ? '' : ' (done)')));
        }));
      };
      const build = () => {
        const path = site.paths.find(p => p.id === goal.value);
        const slugs = path ? path.roadmaps : [...[...first.querySelectorAll('input:checked')].map(i => i.value), goal.value];
        const pace = +form.elements.pace.value, week = hours.value * 3600;
        const [y, m, d] = (start.value || isoDay(new Date())).split('-').map(Number), from = new Date(y, m - 1, d);
        let clock = 0, skipped = 0;
        const weeks = [];
        slugs.forEach(slug => by.get(slug).steps.forEach((s, i) => {
          if (doneIn(slug).has(s.video)) { skipped++; return; }
          const n = Math.floor(clock / week + 1e-9), long = s.seconds * pace;
          (weeks[n] ||= []).push({ slug, step: i + 1, title: s.title, seconds: long });
          clock += long;
        }));
        const count = Math.ceil(clock / week - 1e-9);
        plan = { title: path ? path.name : by.get(goal.value).title, weeks: Array.from({ length: count }, (_, i) => ({ from: plus(from, i * 7), items: weeks[i] || [] })), total: clock, end: plus(from, count * 7 - 1), slugs, skipped };
        $('hours-out').textContent = hours.value;
        $('plan-actions').hidden = !count;
        $('plan-sum').replaceChildren(count
          ? h('p', {}, h('strong', {}, `${count} ${count === 1 ? 'week' : 'weeks'}, done by ${plan.end.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}`), h('span', { class: 'muted' }, `${time(clock)} of study at ${hours.value} ${hours.value === '1' ? 'hour' : 'hours'} a week.${skipped ? ` ${skipped} finished ${skipped === 1 ? 'step' : 'steps'} skipped.` : ''}`))
          : h('p', {}, h('strong', {}, 'Nothing left to plan'), h('span', { class: 'muted' }, 'You have ticked off every step here. Pick another goal.')));
        let shown = null;
        $('plan-weeks').replaceChildren(...plan.weeks.map((w, i) => h('li', {},
          h('div', {}, h('b', {}, `Week ${i + 1}`), h('span', { class: 'muted small-text' }, `from ${day(w.from)}`)),
          h('ul', {}, ...(w.items.length ? w.items.flatMap(it => {
            const row = h('li', {}, h('a', { href: `../${it.slug}/#step-${it.step}` }, it.title), h('span', { class: 'muted' }, time(it.seconds)));
            if (slugs.length < 2 || shown === it.slug) return [row];
            shown = it.slug;
            return [h('li', { class: 'from' }, by.get(it.slug).title), row];
          }) : [h('li', { class: 'muted' }, 'Carry on with the step from last week')])))));
        const u = new URLSearchParams({ goal: goal.value, hours: hours.value, pace });
        if (!path && slugs.length > 1) u.set('first', slugs.slice(0, -1).join(','));
        history.replaceState(null, '', '?' + u);
      };
      const esc = s => s.replace(/[\\;,]/g, c => '\\' + c).replace(/\n/g, '\\n');
      // Calendar lines may be at most 75 bytes, continued on the next line after a space.
      const fold = line => { const enc = new TextEncoder(); let out = '', size = 0; for (const c of line) { const n = enc.encode(c).length; if (size + n > 73) { out += '\r\n '; size = 1; } out += c; size += n; } return out; };
      const stamp = d => isoDay(d).replace(/-/g, '');
      $('ics').addEventListener('click', () => {
        const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
        const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AI Roadmaps//Study planner//EN', ...plan.weeks.flatMap((w, i) => ['BEGIN:VEVENT', `UID:${stamp(w.from)}-${i}-${goal.value.replace(/\W/g, '-')}@ai-roadmaps`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${stamp(w.from)}`, `DTEND;VALUE=DATE:${stamp(plus(w.from, 7))}`, 'TRANSP:TRANSPARENT', `SUMMARY:${esc(`${plan.title}: week ${i + 1} of ${plan.weeks.length}`)}`, `DESCRIPTION:${esc(w.items.map(it => `${it.title} (${time(it.seconds)})\n${SITE}${it.slug}/#step-${it.step}`).join('\n') || 'Carry on with the step from last week')}`, 'END:VEVENT']), 'END:VCALENDAR'];
        download('ai-study-plan.ics', new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar' }));
      });
      $('copy-md').addEventListener('click', e => copy(e.target, `# ${plan.title}\n\n` + plan.weeks.map((w, i) => `## Week ${i + 1} (from ${isoDay(w.from)})\n\n${w.items.map(it => `- [ ] [${it.title}](${SITE}${it.slug}/#step-${it.step}) (${time(it.seconds)})`).join('\n') || 'Carry on with the step from last week'}`).join('\n\n') + '\n'));
      $('copy-link').addEventListener('click', e => copy(e.target, SITE + 'plan/' + location.search));
      form.addEventListener('submit', e => e.preventDefault());
      data().then(d => {
        site = d; by = new Map(d.roadmaps.map(r => [r.slug, r]));
        offer(); build();
        form.addEventListener('input', e => { if (e.target === goal) { wanted = new Set(); offer(); } build(); });
      }).catch(() => { $('plan-sum').textContent = 'The roadmaps could not load. Check your connection and reload.'; });
    },

    // ---------- progress ----------
    progress() {
      let site;
      const stats = () => {
        const rows = site.roadmaps.map(r => { const d = doneIn(r.slug), got = r.steps.filter(s => d.has(s.video)); return { ...r, count: got.length, seconds: got.reduce((a, s) => a + s.seconds, 0) }; });
        const log = load('activity', {});
        let streak = 0;
        // Today may still be empty, so a streak can end yesterday.
        for (let i = log[isoDay(new Date())] ? 0 : 1; log[isoDay(plus(new Date(), -i))]; i++) streak++;
        return { rows, log, streak, steps: rows.reduce((a, r) => a + r.count, 0), all: rows.reduce((a, r) => a + r.steps.length, 0), seconds: rows.reduce((a, r) => a + r.seconds, 0), finished: rows.filter(r => r.count === r.steps.length), started: rows.filter(r => r.count), known: Object.keys(load('interview', {})).length, built: Object.keys(load('built', {})).length };
      };
      const card = s => {
        const c = $('share-card'), x = c.getContext('2d'), F = '"Helvetica Neue", Helvetica, Arial, sans-serif';
        x.fillStyle = '#fbfaf7'; x.fillRect(0, 0, 1200, 630);
        x.fillStyle = '#6b665c'; x.font = `600 30px ${F}`; x.fillText('My AI learning so far', 72, 104);
        x.fillStyle = '#16140f'; x.font = `800 150px ${F}`; x.fillText(String(s.steps), 66, 262);
        const w = x.measureText(String(s.steps)).width;
        x.font = `700 44px ${F}`; x.fillText(s.steps === 1 ? 'step done' : 'steps done', 90 + w, 256);
        x.fillStyle = '#6b665c'; x.font = `500 32px ${F}`;
        x.fillText([`${(s.seconds / 3600).toFixed(s.seconds < 36000 ? 1 : 0)} hours of video`, `${s.finished.length} ${s.finished.length === 1 ? 'roadmap' : 'roadmaps'} finished`, s.built ? `${s.built} built` : null].filter(Boolean).join('  ·  '), 72, 318);
        [...s.started].sort((a, b) => b.count / b.steps.length - a.count / a.steps.length).slice(0, 3).forEach((r, i) => {
          const y = 384 + i * 58;
          x.fillStyle = '#16140f'; x.font = `600 27px ${F}`;
          let t = r.title; while (x.measureText(t).width > 520) t = t.slice(0, -2).trimEnd() + '…';
          x.fillText(t, 72, y + 10);
          x.fillStyle = '#e6e2d9'; x.beginPath(); x.roundRect(630, y - 8, 498, 16, 8); x.fill();
          x.fillStyle = '#12a150'; x.beginPath(); x.roundRect(630, y - 8, Math.max(16, 498 * r.count / r.steps.length), 16, 8); x.fill();
        });
        x.fillStyle = '#b8400e'; x.font = `600 25px ${F}`; x.fillText('gruheshkurra.github.io/awesome-ai-roadmaps', 72, 588);
      };
      const badge = s => `https://img.shields.io/badge/AI_Roadmaps-${s.steps}_of_${s.all}_steps-ff5a1f`;
      const draw = () => {
        const s = stats();
const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;
        $('totals').textContent = [`${s.steps} of ${s.all} steps`, `${(s.seconds / 3600).toFixed(1)} hours watched`, n(s.finished.length, 'roadmap finished', 'roadmaps finished'), s.streak > 1 && `${s.streak} days in a row`, s.known && n(s.known, 'question known', 'questions known'), s.built && n(s.built, 'project built', 'projects built')].filter(Boolean).join(' · ');
        const today = new Date(), firstDay = plus(today, -((today.getDay() + 6) % 7) - 19 * 7);
        let active = 0;
        $('heat').replaceChildren(...Array.from({ length: 140 }, (_, i) => {
          const d = plus(firstDay, i), hits = s.log[isoDay(d)] || 0;
          active += hits > 0;
          return h('i', { class: d > today ? 'later' : hits ? `h${Math.min(3, hits)}` : '', title: `${isoDay(d)}: ${n(hits, 'step', 'steps')}` });
        }));
        const note = active ? `Steps ticked off on ${active} ${active === 1 ? 'day' : 'days'}. Days are counted from when this chart was added.` : 'Tick off a step on any roadmap and the day lights up here.';
        $('heat').setAttribute('aria-label', note); $('heat-note').textContent = note;
        $('started').replaceChildren(...(s.started.length ? [...s.started].sort((a, b) => b.count / b.steps.length - a.count / a.steps.length).map(r => {
          const bar = h('span'); bar.style.width = 100 * r.count / r.steps.length + '%';
          return h('a', { class: 'prow', href: `../${r.slug}/` }, h('b', {}, r.title), h('div', { class: 'progress' }, bar), h('span', { class: 'muted' }, `${r.count} of ${r.steps.length}`));
        }) : [h('p', { class: 'muted' }, 'Nothing started yet. ', h('a', { href: '../foundations/' }, 'Start from zero'), ' or ', h('a', { href: '../map/' }, 'find your place on the map'), '.')]));
        const img = h('img', { src: badge(s), alt: `${s.steps} of ${s.all} steps`, height: 20 });
        $('badge-preview').replaceChildren(img);
        card(s);
      };
      $('card-save').addEventListener('click', () => $('share-card').toBlob(b => download('my-ai-progress.png', b)));
      $('badge-copy').addEventListener('click', e => copy(e.target, `[![AI Roadmaps progress](${badge(stats())})](${SITE})`));
      const slugs = () => site.roadmaps.map(r => r.slug);
      $('export').addEventListener('click', () => {
        const progress = Object.fromEntries(slugs().map(s => [s, [...doneIn(s)]]).filter(([, v]) => v.length));
        download('ai-roadmaps-progress.json', new Blob([JSON.stringify({ version: 1, progress, activity: load('activity', {}), interview: load('interview', {}), built: load('built', {}) }, null, 2)], { type: 'application/json' }));
      });
      $('import').addEventListener('change', async e => {
        const file = e.target.files[0], note = $('import-note');
        e.target.value = '';
        if (!file) return;
        try {
          const d = JSON.parse(await file.text());
          if (!d || typeof d.progress !== 'object' || !d.progress) throw new Error('shape');
          let ok = true;
          for (const s of slugs()) {
            const ids = Array.isArray(d.progress[s]) ? d.progress[s].filter(v => /^[\w-]{11}$/.test(v)) : [];
            if (ids.length) ok = save('progress:' + s, [...new Set([...doneIn(s), ...ids])]) && ok;
          }
          const log = load('activity', {});
          for (const [k, v] of Object.entries(d.activity || {})) if (/^\d{4}-\d\d-\d\d$/.test(k) && Number.isInteger(v) && v > 0) log[k] = Math.max(log[k] || 0, v);
          ok = save('activity', log) && ok;
          for (const key of ['interview', 'built']) { const now = load(key, {}); Object.keys(d[key] || {}).filter(k => /^[\w-]{1,120}$/.test(k)).forEach(k => { now[k] = 1; }); ok = save(key, now) && ok; }
          note.textContent = ok ? 'Loaded.' : 'This browser did not allow saving.';
          draw();
        } catch { note.textContent = 'That file is not a progress export.'; }
      });
      data().then(d => { site = d; draw(); addEventListener('storage', draw); addEventListener('pageshow', e => { if (e.persisted) draw(); }); })
        .catch(() => { $('totals').textContent = 'The roadmaps could not load. Check your connection and reload.'; });
    },
  };
  pages[main.dataset.page]?.();
})();
