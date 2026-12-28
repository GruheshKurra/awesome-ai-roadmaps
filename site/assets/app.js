(() => {
  const read = slug => {
    try { return new Set(JSON.parse(localStorage.getItem('progress:' + slug) || '[]')); } catch { return new Set(); }
  };
  const write = (slug, done) => {
    try { localStorage.setItem('progress:' + slug, JSON.stringify([...done])); } catch { /* private mode */ }
  };
  // One count per day, for the activity chart on the progress page.
  const logActivity = () => {
    try {
      const now = new Date(), day = new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      const log = JSON.parse(localStorage.getItem('activity') || '{}');
      log[day] = (log[day] || 0) + 1;
      localStorage.setItem('activity', JSON.stringify(log));
    } catch { /* private mode */ }
  };
  const paint = (root, done, total) => {
    const bar = root.querySelector('.progress span');
    const label = root.querySelector('.progress-label');
    if (bar) bar.style.width = (100 * done / total) + '%';
    if (!label) return;
    if (done === total) label.textContent = 'Completed 🎉';
    else if (done || root.classList.contains('rm-hero')) label.textContent = `${done} of ${total} done`;
    else label.textContent = '';
  };

  // Theme toggle: cycles to the opposite of what is showing now.
  const toggle = document.querySelector('.theme-toggle');
  toggle?.addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* ignore */ }
  });

  // Home: badge roadmaps added in the last 7 days, so returning visitors see what changed.
  document.querySelectorAll('.card[data-added]').forEach(card => {
    const days = (Date.now() - Date.parse(card.dataset.added + 'T00:00:00Z')) / 864e5;
    const badge = card.querySelector('.pill.new');
    if (badge && days >= 0 && days < 7) badge.hidden = false;
  });

  // Home: progress per card, and a link back to the unfinished roadmap the learner is furthest into.
  const resume = document.getElementById('resume');
  const refreshHome = () => {
    let best = null;
    document.querySelectorAll('.card').forEach(card => {
      const ids = card.dataset.ids.split(' ');
      const done = read(card.dataset.slug);
      const count = ids.filter(id => done.has(id)).length;
      paint(card, count, ids.length);
      if (!count || count === ids.length) return;
      if (!best || count / ids.length > best.count / best.ids.length) best = { card, ids, done, count };
    });
    resume.hidden = !best;
    if (!best) return;
    const step = best.ids.findIndex(id => !best.done.has(id)) + 1;
    resume.href = best.card.getAttribute('href') + '#step-' + step;
    resume.querySelector('.resume-title').textContent = best.card.querySelector('h3').textContent;
    resume.querySelector('.resume-meta').textContent = `${best.count} of ${best.ids.length} done · next up: step ${step}`;
  };
  if (resume) {
    refreshHome();
    // Stay current when progress changes in another tab or the page comes back from the back/forward cache.
    addEventListener('storage', e => { if (!e.key || e.key.startsWith('progress:')) refreshHome(); });
    addEventListener('pageshow', e => { if (e.persisted) refreshHome(); });
  }
  const search = document.getElementById('search');
  if (search) {
    const cards = [...document.querySelectorAll('.card')].map(card => {
      const lessons = JSON.parse(card.dataset.lessons);
      const text = card.dataset.search + ' ' + lessons.join(' ').toLowerCase();
      return { card, lessons, text };
    });
    const results = document.getElementById('lesson-results');
    const links = document.getElementById('lesson-links');
    const more = results.querySelector('details');
    const status = document.getElementById('search-status');
    const chips = [...document.querySelectorAll('.chip')];
    const empty = document.getElementById('empty');
    const recent = document.querySelector('.recent');
    let level = 'all';
    const apply = () => {
      const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      const query = terms.join(' ');
      const matches = text => terms.every(t => text.includes(t));
      const hits = [];
      let shown = 0;
      cards.forEach(({ card, lessons, text }) => {
        card.hidden = (level !== 'all' && card.dataset.level !== level) || !matches(text);
        if (card.hidden) return;
        shown++;
        if (query.length < 2) return;
        lessons.forEach((title, i) => {
          const name = title.toLowerCase();
          if (matches(name)) hits.push({ card, title, step: i + 1, exact: name === query });
        });
      });
      // Prefer exact titles, then keep the curriculum order.
      hits.sort((a, b) => b.exact - a.exact);
      const lessons = hits.map(({ card, title, step }) => {
        const link = document.createElement('a');
        link.href = card.href + '#step-' + step;
        const label = document.createElement('strong');
        label.textContent = title;
        const context = document.createElement('span');
        context.className = 'muted';
        context.textContent = 'Step ' + step + ' · ' + card.querySelector('h3').textContent;
        link.append(label, context);
        return link;
      });
      const limit = 4;
      links.replaceChildren(...lessons.slice(0, limit));
      more.open = false;
      more.hidden = lessons.length <= limit;
      more.querySelector('summary').textContent = 'Show all ' + lessons.length + ' lessons';
      more.querySelector('div').replaceChildren(...lessons.slice(limit));
      results.hidden = !lessons.length;
      status.textContent = shown + (shown === 1 ? ' roadmap' : ' roadmaps') +
        (lessons.length ? ', ' + lessons.length + (lessons.length === 1 ? ' lesson' : ' lessons') : '');
      empty.hidden = shown > 0;
      // The recently added links ignore the filters, so only show them on the full list.
      if (recent) recent.hidden = level !== 'all' || terms.length > 0;
    };
    search.addEventListener('input', apply);
    addEventListener('pageshow', e => { if (!e.persisted && search.value) apply(); });
    chips.forEach(chip => chip.addEventListener('click', () => {
      level = chip.dataset.level;
      chips.forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
      apply();
    }));
  }

  // Roadmap page: checkboxes.
  const page = document.querySelector('.roadmap');
  if (!page) return;
  const slug = page.dataset.slug;
  const total = Number(page.dataset.total);
  const hero = page.querySelector('.rm-hero');
  const done = read(slug);
  const boxes = [...page.querySelectorAll('.done input')];
  const next = page.querySelector('.continue');
  const sync = () => {
    boxes.forEach(box => {
      box.checked = done.has(box.dataset.id);
      box.closest('.step').classList.toggle('is-done', box.checked);
    });
    const count = boxes.filter(b => b.checked).length;
    paint(hero, count, total);
    const first = boxes.findIndex(b => !b.checked);
    if (next) {
      next.hidden = !count || first < 0;
      if (first >= 0) {
        next.href = '#step-' + (first + 1);
        next.textContent = `Continue with step ${first + 1} →`;
      }
    }
  };
  boxes.forEach(box => box.addEventListener('change', () => {
    box.checked ? done.add(box.dataset.id) : done.delete(box.dataset.id);
    write(slug, done);
    if (box.checked) logActivity();
    sync();
  }));
  page.querySelector('.reset')?.addEventListener('click', () => {
    done.clear();
    write(slug, done);
    sync();
  });
  sync();
})();
