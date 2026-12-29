"""The website: every HTML page plus the JSON the interactive pages load."""

import hashlib
import json
from html import escape
from urllib.parse import urlencode

from core import (
    INDEXNOW_KEY, LEVELS, PATHS, REPO_URL, ROOT, SITE_URL, SITE_VERIFICATION, TAGLINE, TOPICS,
    ancestors, duration, iso_duration, json_ld, link_prereqs, next_roadmaps, project_id, recent,
    short_date, stars, thumb, total_hours, yt,
)

NAV = [("playground", "Playground"), ("map", "Map"), ("interview", "Interview"), ("projects", "Projects"), ("plan", "Planner")]
ICONS = {
    "star": '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.75.75 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg>',
    "repo": '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/></svg>',
}


def asset_version():
    """Changes when the CSS or JS changes, so browsers never mix old and new files."""
    digest = hashlib.sha256()
    for path in sorted((ROOT / "site/assets").glob("*")):
        if path.suffix in (".css", ".js"):
            digest.update(path.read_bytes())
    return digest.hexdigest()[:8]


def page(title, description, body, path="", depth=0, schema=(), index=True, social=None, scripts=(), section=""):
    # Link previews (Slack, X, LinkedIn, Discord) cut titles near 60-70 characters,
    # so pages can pass a shorter (title, description) pair for og: and twitter: tags.
    social_title, social_description = social or (title, description)
    # 404.html is served from any depth, so it needs absolute links.
    up = "/awesome-ai-roadmaps/" if path == "404.html" else "../" * depth
    canonical = f"{SITE_URL}/{path}"
    robots = "max-image-preview:large" if index else "noindex"
    ld = "".join(f"\n{json_ld(s)}" for s in schema)
    verify = "".join(f'\n<meta name="{name}" content="{escape(value)}">' for name, value in SITE_VERIFICATION.items() if value and depth == 0 and index)
    version = asset_version()
    nav = "".join(f'<a href="{up}{slug}/"{" aria-current=page" if slug == section else ""}>{label}</a>' for slug, label in NAV)
    extra = "".join(f'\n<script src="{up}assets/{s}.js?v={version}" defer></script>' for s in scripts)
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description)}">
<meta name="robots" content="{robots}">
<link rel="canonical" href="{canonical}">{verify}
<meta name="theme-color" content="#ff5a1f">
<meta property="og:type" content="website">
<meta property="og:site_name" content="AI Roadmaps">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="{escape(social_title)}">
<meta property="og:description" content="{escape(social_description)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{SITE_URL}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="AI Roadmaps: learn AI from free YouTube videos and GitHub repos">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{escape(social_title)}">
<meta name="twitter:description" content="{escape(social_description)}">
<meta name="twitter:image" content="{SITE_URL}/assets/og.png">
<link rel="icon" href="{up}assets/favicon.svg" type="image/svg+xml">{ld}
<link rel="stylesheet" href="{up}assets/style.css?v={version}">
<script>try{{document.documentElement.dataset.theme=localStorage.getItem('theme')||''}}catch(e){{}}</script>
</head>
<body data-root="{up or './'}">
<header class="topbar">
  <a class="brand" href="{up or './'}">AI Roadmaps</a>
  <nav class="mainnav" aria-label="Main">{nav}</nav>
  <div class="tools">
    <button class="theme-toggle" type="button" aria-label="Toggle dark mode"></button>
    <a class="star-btn" href="{REPO_URL}" target="_blank" rel="noopener">{ICONS["star"]}Star on GitHub</a>
  </div>
</header>
{body}
<footer class="footer">
  <p>Made for everyone learning AI. Videos and repos belong to their creators; go subscribe and star them.</p>
  <p><a href="{up}progress/">Your progress</a> · <a href="{REPO_URL}">GitHub</a> · <a href="{REPO_URL}/issues/new/choose">Suggest a video</a> · <a href="{REPO_URL}/blob/main/LICENSE">CC0 license</a></p>
</footer>
<script src="{up}assets/app.js?v={version}" defer></script>{extra}
</body>
</html>
"""


def crumbs(name, path):
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "AI Roadmaps", "item": f"{SITE_URL}/"},
        {"@type": "ListItem", "position": 2, "name": name, "item": f"{SITE_URL}/{path}"}]}


def level_pill(level):
    return f'<span class="pill level-{level.lower()}">{level}</span>'


def filter_chips(name, options, counts):
    chips = f'<button type="button" class="chip" data-{name}="all" aria-pressed="true">All <span class="muted">{sum(counts.values())}</span></button>'
    return chips + "".join(f'<button type="button" class="chip" data-{name}="{escape(o)}" aria-pressed="false">{escape(o)} <span class="muted">{counts[o]}</span></button>' for o in options if counts.get(o))


def count_by(items, key):
    out = {}
    for item in items:
        out[key(item)] = out.get(key(item), 0) + 1
    return out


# ---------- skill map ----------

def layout_map(roadmaps):
    """Columns are how many roadmaps come before, rows are topics."""
    needs = {r["slug"]: r["needs"] for r in roadmaps}
    before = {s: ancestors(s, needs) for s in needs}
    depth = {}
    for slug in sorted(needs, key=lambda s: len(before[s])):
        depth[slug] = 1 + max((depth[n] for n in needs[slug]), default=-1)
    # Drop a line when a longer route already shows the same dependency.
    edges = [(n, s) for s in needs for n in needs[s] if not any(n in before[m] for m in needs[s] if m != n)]
    col_w, node_w, node_h, gap, pad, left = 162, 138, 54, 10, 16, 118
    spots, lanes, y = {}, [], 0
    for topic in TOPICS:
        mine = [r for r in roadmaps if r["topic"] == topic]
        if not mine:
            continue
        rows = {}
        for r in mine:
            rows.setdefault(depth[r["slug"]], []).append(r["slug"])
        height = max(len(v) for v in rows.values()) * (node_h + gap) - gap + 2 * pad
        for col, slugs in rows.items():
            for i, slug in enumerate(slugs):
                spots[slug] = (left + col * col_w, y + pad + i * (node_h + gap))
        lanes.append((topic, y, height))
        y += height
    width = left + (max(depth.values()) + 1) * col_w - (col_w - node_w) + pad
    return {"spots": spots, "edges": edges, "lanes": lanes, "width": width, "height": y, "node": (node_w, node_h), "before": before}


def edge_path(m, a, b):
    (x1, y1), (x2, y2), (w, h) = m["spots"][a], m["spots"][b], m["node"]
    x1, y1, y2 = x1 + w, y1 + h / 2, y2 + h / 2
    bend = min(60, (x2 - x1) / 2 + 10)
    return f"M{x1} {y1:g}C{x1 + bend:g} {y1:g} {x2 - bend:g} {y2:g} {x2} {y2:g}"


def map_html(roadmaps):
    m = layout_map(roadmaps)
    w, h = m["node"]
    lanes = "".join(f'<div class="lane" style="top:{y}px;height:{height}px"><span>{escape(t)}</span></div>' for t, y, height in m["lanes"])
    lines = "".join(f'<path data-from="{a}" data-to="{b}" d="{edge_path(m, a, b)}"/>' for a, b in m["edges"])
    order = {r["slug"]: r["order"] for r in roadmaps}
    nodes = "".join(
        f'<a class="node" href="../{r["slug"]}/" data-slug="{r["slug"]}" data-before="{" ".join(sorted(m["before"][r["slug"]], key=order.get))}" style="left:{m["spots"][r["slug"]][0]}px;top:{m["spots"][r["slug"]][1]}px;width:{w}px;height:{h}px"><span>{escape(r["title"])}</span><i></i></a>'
        for r in sorted(roadmaps, key=lambda r: (m["spots"][r["slug"]][0], r["order"])))
    body = f"""<main class="wide" data-page="map">
<section class="page-head">
  <h1>The AI skill map</h1>
  <p class="lead">All {len(roadmaps)} roadmaps and what leads to what. Start on the left. Pick one to see what comes before it and what it opens up.</p>
</section>
<div class="map-panel" id="map-panel" aria-live="polite"><p class="muted">Pick a roadmap on the map. Green bars show your progress.</p></div>
<div class="map-scroll" tabindex="0" role="region" aria-label="Skill map, scrolls sideways">
  <div class="map" style="width:{m["width"]}px;height:{m["height"]}px">{lanes}<svg class="edges" width="{m["width"]}" height="{m["height"]}" aria-hidden="true">{lines}</svg>{nodes}</div>
</div>
<p class="muted small-text">A line means the later roadmap names the earlier one in its prerequisites. Some of those are required and some only help, so each roadmap page says which.</p>
</main>"""
    return page("AI Skill Map: What to Learn First and What Comes Next | AI Roadmaps", f"An interactive map of {len(roadmaps)} AI topics showing what to learn first and what each topic opens up, from Python to LLMs, robotics and AI safety.", body, "map/", 1, [crumbs("Skill map", "map/")], social=("The AI skill map", f"What to learn first, and what it opens up: {len(roadmaps)} AI topics on one map."), scripts=("tools",), section="map")


# ---------- home ----------

def path_slug(name):
    return "-".join(name.lower().split())


def plan_href(goal):
    return f"plan/?{urlencode({'goal': goal})}"


def home_html(roadmaps, meta, upcoming, questions, demos):
    by_slug = {r["slug"]: r for r in roadmaps}
    videos = sum(len(r["steps"]) for r in roadmaps)
    seconds = sum(r["seconds"] for r in roadmaps)
    repos = sorted({repo for r in roadmaps for repo in r["repos"]}, key=lambda k: -meta["repos"][k]["stars"])
    cards = []
    for r in roadmaps:
        thumbs = "".join(f'<img src="{thumb(s["video"])}" alt="" loading="lazy">' for s in r["steps"][:3])
        search = " ".join([r["title"], r["tagline"], r["level"]]).lower()
        lessons = json.dumps([s["title"] for s in r["steps"]], ensure_ascii=False)
        ids = " ".join(s["video"] for s in r["steps"])
        cards.append(f"""<a class="card" href="{r['slug']}/" data-slug="{r['slug']}" data-level="{r['level'].lower()}" data-added="{r['added']}" data-total="{len(r['steps'])}" data-ids="{ids}" data-search="{escape(search)}" data-lessons="{escape(lessons)}">
  <div class="mosaic">{thumbs}<span class="num">{r['order']:02d}</span></div>
  <div class="card-body">
    <div class="pills"><span class="pill level-{r['level'].lower()}">{r['level']}</span><span class="pill new" hidden>New</span><span class="muted">{len(r['steps'])} steps · {duration(r['seconds'])}</span></div>
    <h3>{escape(r['title'])}</h3>
    <p>{escape(r['tagline'])}</p>
    <div class="progress" aria-hidden="true"><span></span></div>
    <div class="progress-label muted"></div>
  </div>
</a>""")
    paths = []
    for name, slugs in PATHS:
        links = [f'<a href="{s}/">{escape(by_slug[s]["title"])}</a>' for s in slugs]
        # Keep each arrow on the same line as the roadmap it points to, so wrapping never strands it.
        chain = links[0] + "".join(f'<span class="hop"><span class="arrow" aria-hidden="true">→</span>{link}</span>' for link in links[1:])
        watch = duration(sum(by_slug[s]["seconds"] for s in slugs))
        href = plan_href("path:" + path_slug(name))
        paths.append(f"""<div class="path">
  <h3>{escape(name)}</h3>
  <div class="chain">{chain}</div>
  <div class="path-plan"><span class="muted">{watch} of video</span>
    <a href="{href}">Plan my week<span class="visually-hidden"> for {escape(name)}</span></a>
  </div>
</div>""")
    repo_cards = []
    for key in repos[:12]:
        m = meta["repos"][key]
        repo_cards.append(f'<a class="repo" href="https://github.com/{key}" target="_blank" rel="noopener"><span class="repo-name">{escape(key)}</span><span class="repo-desc">{escape(m["description"][:110])}</span><span class="repo-stars">★ {stars(m["stars"])}</span></a>')
    soon = "".join(f"<li>{escape(item)}</li>" for item in upcoming)
    upcoming_section = f'''<section class="section soon">
  <h2>Coming next</h2>
  <p class="muted">New roadmaps land regularly. <a href="{REPO_URL}">Star the repo</a> to catch them.</p>
  <ul>{soon}</ul>
</section>''' if upcoming else ""
    levels = ["Beginner", "Intermediate", "Advanced"]
    chips = f'<button type="button" class="chip" data-level="all" aria-pressed="true">All <span class="muted">{len(roadmaps)}</span></button>' + "".join(
        f'<button type="button" class="chip" data-level="{lv.lower()}" aria-pressed="false">{lv} <span class="muted">{sum(1 for r in roadmaps if r["level"] == lv)}</span></button>' for lv in levels)
    latest = " · ".join(f'<a href="{r["slug"]}/">{escape(r["title"])}</a> ({short_date(r["added"])})' for r in recent(roadmaps))
    practice = "".join(f'<a class="repo" href="{slug}/"><span class="repo-name">{name}</span><span class="repo-desc">{text}</span></a>' for slug, name, text in [
        ("playground", "Playground", f"{len(demos)} small demos to poke at: train a network, build a tokenizer, run diffusion."),
        ("interview", "Interview questions", f"{len(questions)} questions with short answers, as a list or as flashcards."),
        ("projects", "Project ideas", f"{sum(len(r['projects']) for r in roadmaps)} things to build, by topic and level."),
        ("plan", "Study planner", "Your goal and your hours, turned into a weekly schedule."),
        ("map", "Skill map", "Which roadmap comes before which."),
        ("progress", "Your progress", "Everything you have ticked off, with a backup file.")])
    first = roadmaps[0]
    peek = "".join(f'<li><img src="{thumb(st["video"])}" alt="" loading="lazy" width="96" height="54"><span class="peek-title">{escape(st["title"])}</span><span class="muted peek-dur">{duration(meta["videos"][st["video"]]["seconds"])}</span></li>' for st in first["steps"][:5])
    faq = [
        ("How can I learn AI for free?", "Each roadmap links to free videos. The interactive demos run in your browser without an account. Some optional coding exercises require an account or rented GPUs. Check the prerequisites on each roadmap."),
        ("Where should a complete beginner start?", f"Start with {first['title']} ({duration(first['seconds'])} of video), then Machine Learning and Deep Learning. After that, choose a roadmap for what you want to build: LLMs, agents, computer vision, generative AI, or deployment."),
        ("How long does each roadmap take?", f"Between {duration(min(r['seconds'] for r in roadmaps))} and {duration(max(r['seconds'] for r in roadmaps))} of video, {total_hours(seconds)} hours in total. Plan for about twice that if you code along and build one of the projects at the end of each roadmap."),
        ("Do I need an account to track my progress?", "No. Tick off each step as you finish it. Your progress is saved in your browser, and nothing is sent anywhere."),
        ("How are the videos chosen?", "One specific video per step, never a whole playlist. Clear and short beats famous and long, every video is free to watch, and links are checked regularly so dead videos get replaced. Anyone can suggest a better one on GitHub."),
    ]
    faq_html = "".join(f"<details><summary>{escape(q)}</summary><p>{escape(a)}</p></details>" for q, a in faq)
    body = f"""<main>
<section class="hero">
  <div class="hero-copy">
    <h1>Learn AI from free YouTube videos, in a sensible order.</h1>
    <p class="lead"><a href="#paths">Pick a path</a> and set your weekly hours. Or <a href="playground/linear-regression/">try linear regression</a> by fitting a line to five points. Tick off steps to save your progress in this browser.</p>
    <a class="resume" id="resume" href="#roadmaps" hidden>
      <span class="resume-kicker">Continue learning</span>
      <strong class="resume-title"></strong>
      <span class="resume-meta muted"></span>
    </a>
    <div class="cta">
      <a class="btn primary" href="{roadmaps[0]['slug']}/">Start with {escape(roadmaps[0]['title'])}</a>
      <a class="btn" href="#roadmaps">Browse all roadmaps</a>
    </div>
    <p class="facts muted">{len(roadmaps)} roadmaps · {videos} videos · {total_hours(seconds)} hours · {len(repos)} repos · free, no account</p>
  </div>
  <a class="peek" href="{roadmaps[0]['slug']}/" aria-label="Preview of the {escape(roadmaps[0]['title'])} roadmap">
    <span class="peek-head"><strong>{escape(roadmaps[0]['title'])}</strong><span class="muted">{len(roadmaps[0]['steps'])} steps · {duration(roadmaps[0]['seconds'])}</span></span>
    <ol>{peek}</ol>
  </a>
</section>
<section id="roadmaps" class="section">
  <div class="section-head">
    <h2>Roadmaps</h2>
    <label class="search"><span class="visually-hidden">Search roadmaps and lessons</span><input type="search" id="search" placeholder="Search roadmaps and lessons…" autocomplete="off"></label>
  </div>
  <div class="chips" role="group" aria-label="Filter by level">{chips}</div>
  <p class="recent muted">Recently added: {latest}</p>
  <div class="visually-hidden" id="search-status" role="status"></div>
  <div id="lesson-results" hidden>
    <h3>Jump to a lesson</h3>
    <div id="lesson-links"></div>
    <details hidden><summary></summary><div></div></details>
  </div>
  <div class="grid" id="grid">
{''.join(cards)}
  </div>
  <p class="empty muted" id="empty" hidden>No roadmap matches that yet. Try another word.</p>
</section>
<section id="paths" class="section">
  <h2>Pick a path</h2>
  <div class="paths">{''.join(paths)}</div>
</section>
<section class="section">
  <h2>Practice</h2>
  <p class="muted">For when you have watched enough.</p>
  <div class="repos">{practice}</div>
</section>
<section class="section">
  <h2>Repos worth starring</h2>
  <p class="muted">The repositories these roadmaps code along with.</p>
  <div class="repos">{''.join(repo_cards)}</div>
</section>
{upcoming_section}
<section class="section faq">
  <h2>Questions</h2>
  {faq_html}
</section>
</main>"""
    description = f"{len(roadmaps)} free AI roadmaps built from {videos} YouTube videos and {len(repos)} GitHub repos, from Python and ML basics to LLMs, agents, vision, robotics, and AI safety."
    schema = [
        {"@context": "https://schema.org", "@type": "WebSite", "name": "AI Roadmaps", "alternateName": "Awesome AI Roadmaps", "url": f"{SITE_URL}/", "description": description, "inLanguage": "en", "sameAs": [REPO_URL]},
        {"@context": "https://schema.org", "@type": "ItemList", "name": "AI roadmaps", "itemListElement": [{"@type": "ListItem", "position": i, "url": f"{SITE_URL}/{r['slug']}/", "name": r["title"]} for i, r in enumerate(roadmaps, 1)]},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]},
    ]
    return page("Free AI Roadmaps: Learn AI with YouTube Videos & GitHub Repos", description, body, schema=schema)


# ---------- roadmap ----------

def roadmap_html(r, roadmaps, meta, questions, demos):
    steps = []
    demo_titles = {d["slug"]: d["title"] for d in demos if r["slug"] in d["roadmaps"]}
    for i, step in enumerate(r["steps"], 1):
        v = meta["videos"][step["video"]]
        demo = step.get("demo")
        exercise = (f'<a class="btn small" href="../playground/{demo}/">Demo · {escape(demo_titles[demo])} →</a>'
                    if demo else "")
        repo = ""
        if step.get("repo"):
            m = meta["repos"][step["repo"]]
            repo = f'<a class="repo-chip" href="https://github.com/{step["repo"]}" target="_blank" rel="noopener"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/></svg>{escape(step["repo"])}<span>★ {stars(m["stars"])}</span></a>'
        actions = f'<div class="btn-row">{repo}{exercise}</div>' if exercise else repo
        steps.append(f"""<li class="step" id="step-{i}" data-id="{step['video']}">
  <a class="thumb" href="{yt(step['video'])}" target="_blank" rel="noopener" aria-label="Watch {escape(v['title'])} on YouTube">
    <img src="{thumb(step['video'])}" alt="" loading="lazy"><span class="play" aria-hidden="true"></span><span class="dur">{duration(v['seconds'])}</span>
  </a>
  <div class="step-body">
    <div class="step-top"><span class="step-num">Step {i}</span>
      <label class="done"><input type="checkbox" data-id="{step['video']}"><span>Done</span></label></div>
    <h3>{escape(step['title'])}</h3>
    <p class="why">{escape(step['why'])}</p>
    <a class="vtitle" href="{yt(step['video'])}" target="_blank" rel="noopener">{escape(v['title'])}</a>
    <p class="channel muted">{escape(v['channel'])}</p>
    {actions}
  </div>
</li>""")
    projects = "".join(
        f'<li><a href="../projects/#{project_id(r["slug"], p)}">{escape(p)}</a></li>'
        for p in r["projects"])
    nav = '<p class="next-wrap"><a href="../#roadmaps">Browse all roadmaps →</a></p>'
    nxt = next_roadmaps(r, roadmaps)
    if nxt:
        label = "Next roadmap" if len(nxt) == 1 else "Where to go next"
        nav = f'<div class="next-wrap"><p class="muted">{label}</p>' + "".join(f'<a class="next" href="../{n["slug"]}/"><strong>{escape(n["title"])} →</strong><span class="muted">{escape(n["tagline"])}</span></a>' for n in nxt) + "</div>"
    mine = sum(q["roadmap"] == r["slug"] for q in questions)
    practice = [f'<a href="../playground/{d["slug"]}/">{escape(d["title"])}</a>' for d in demos if r["slug"] in d["roadmaps"]]
    if mine:
        practice.append(f'<a href="../interview/#{next(q["id"] for q in questions if q["roadmap"] == r["slug"])}">{mine} interview question{"s" if mine > 1 else ""}</a>')
    practice.append(f'<a href="../plan/?goal={r["slug"]}">Plan this roadmap</a>')
    others = "".join(f'<a href="../{o["slug"]}/">{escape(o["title"])}</a>' for o in roadmaps if o is not r)
    url = f"{SITE_URL}/{r['slug']}/"
    description = r["description"] if r.get("description") else f"{r['title']}: {r['tagline']} {len(r['steps'])} free YouTube videos with GitHub repos to code along."
    schema = [
        {"@context": "https://schema.org", "@type": "Course", "name": f"{r['title']} roadmap", "description": r.get("description", r["tagline"]), "url": url, "inLanguage": "en",
         "provider": {"@type": "Organization", "name": "AI Roadmaps", "url": f"{SITE_URL}/"},
         "isAccessibleForFree": True, "educationalLevel": r["level"], "coursePrerequisites": r["prereqs"], "timeRequired": iso_duration(r["seconds"]),
         "offers": {"@type": "Offer", "category": "Free", "price": 0, "priceCurrency": "USD"},
         "hasCourseInstance": {"@type": "CourseInstance", "courseMode": "Online", "courseWorkload": iso_duration(r["seconds"])},
         "syllabusSections": [{"@type": "Syllabus", "name": s["title"], "description": s["why"]} for s in r["steps"]]},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "AI Roadmaps", "item": f"{SITE_URL}/"},
            {"@type": "ListItem", "position": 2, "name": r["title"], "item": url}]},
    ]
    body = f"""<main class="roadmap" data-slug="{r['slug']}" data-total="{len(r['steps'])}">
<section class="rm-hero">
  <div class="rm-links">
    <a class="back muted" href="../">← All roadmaps</a>
    <a href="#build-it">{len(r['projects'])} project ideas</a>
  </div>
  <div class="pills"><span class="pill level-{r['level'].lower()}">{r['level']}</span><span class="muted">Roadmap {r['order']:02d} · {len(r['steps'])} steps · {duration(r['seconds'])} of video</span></div>
  <h1>{escape(r['title'])}</h1>
  <p class="lead">{escape(r['tagline'])}</p>
  <p class="muted"><strong>Before this:</strong> {link_prereqs(r['prereqs'], roadmaps, lambda slug: '../' + slug + '/', 'html')}</p>
  <div class="rm-progress">
    <div class="progress big" aria-hidden="true"><span></span></div>
    <div class="rm-progress-row"><span class="progress-label"></span><button type="button" class="reset">Reset</button></div>
    <a class="continue" href="#step-1" hidden></a>
  </div>
</section>
<ol class="steps">
{''.join(steps)}
</ol>
{f'<section class="about"><h2>About this roadmap</h2><p>{escape(" ".join(r["intro"].split()))}</p></section>' if r.get("intro") else ""}
<section class="build" id="build-it">
  <h2>Build it</h2>
  <p class="muted">Choose an idea to find it on the project list. Tick “Built” there when you finish.</p>
  <ul>{projects}</ul>
</section>
{nav}
<nav class="more" aria-label="Practice">
  <h2>Practice</h2>
  <div class="more-links">{''.join(practice)}</div>
</nav>
<nav class="more" aria-label="More roadmaps">
  <h2>More free AI roadmaps</h2>
  <div class="more-links">{others}</div>
</nav>
</main>"""
    social = (f"{r['title']}: {len(r['steps'])} free videos", f"{r['tagline']} {r['level']} · {len(r['steps'])} steps · {duration(r['seconds'])} of video.")
    return page(f"{r['title']} Roadmap: Free Video Course in {len(r['steps'])} Steps | AI Roadmaps", description, body, f"{r['slug']}/", 1, schema, social=social)


# ---------- playground ----------

def playground_html(demos):
    cards = "".join(f'<a class="card" href="{d["slug"]}/"><img class="shot" src="../assets/demos/{d["slug"]}.jpg" alt="" width="640" height="360"><div class="card-body"><h3>{escape(d["title"])}</h3><p>{escape(d["tagline"])}</p></div></a>' for d in demos)
    body = f"""<main>
<section class="page-head">
  <h1>Playground</h1>
  <p class="lead">{len(demos)} small demos. They run the real algorithm in your browser, so you can change a setting and see what happens.</p>
</section>
<div class="grid">{cards}</div>
</main>"""
    return page("AI Playground: Interactive Machine Learning Demos | AI Roadmaps", f"{len(demos)} free interactive demos: train a neural network, build a tokenizer, and explore attention, gradient descent, convolution and diffusion in your browser.", body, "playground/", 1, [crumbs("Playground", "playground/")], social=("AI playground", "Train a neural network, build a tokenizer and run diffusion in your browser."), section="playground")


def demo_html(d, demos, roadmaps):
    by_slug = {r["slug"]: r for r in roadmaps}
    tips = "".join(f"<li>{escape(t)}</li>" for t in d["try"])
    learn = ""
    for slug in d["roadmaps"]:
        topic = by_slug[slug]
        step = next((i for i, s in enumerate(topic["steps"], 1) if s.get("demo") == d["slug"]), None)
        target = f"#step-{step}" if step else ""
        label = f" · Step {step}" if step else ""
        learn += (f'<a class="next" href="../../{slug}/{target}"><strong>{escape(topic["title"])}{label} →</strong>'
                  f'<span class="muted">{escape(topic["tagline"])}</span></a>')
    others = "".join(f'<a href="../{o["slug"]}/">{escape(o["title"])}</a>' for o in demos if o is not d)
    body = f"""<main>
<section class="page-head">
  <a class="back muted" href="../">← Playground</a>
  <h1>{escape(d['title'])}</h1>
  <p class="lead">{escape(d['tagline'])}</p>
</section>
<div class="demo" data-demo="{d['slug']}"><noscript>This demo needs JavaScript.</noscript></div>
<div class="demo-notes">
  <section><h2>Things to try</h2><ol>{tips}</ol></section>
  <section><h2>How it works</h2><p>{escape(d['how'])}</p></section>
</div>
<div class="next-wrap"><p class="muted">Roadmaps that teach this</p>{learn}</div>
<nav class="more" aria-label="More demos"><h2>More demos</h2><div class="more-links">{others}</div></nav>
</main>"""
    path = f"playground/{d['slug']}/"
    return page(f"{d['title']}: Interactive Demo | AI Roadmaps", f"{d['tagline']} A free interactive demo with things to try and a plain explanation.", body, path, 2, [crumbs(d["title"], path)], social=(d["title"], d["tagline"]), scripts=("playground",), section="playground")


# ---------- interview, projects, planner, progress ----------

def interview_html(questions, roadmaps):
    by_slug = {r["slug"]: r for r in roadmaps}
    topics = list(dict.fromkeys(q["topic"] for q in questions))
    groups = []
    for t in topics:
        items = "".join(
            f'<details class="qa" id="{q["id"]}" data-id="{q["id"]}"><summary><span>{escape(q["q"])}</span><span class="diff muted">{q["level"]}</span></summary><p>{escape(q["a"])}</p><p class="qa-link"><a href="../{q["roadmap"]}/">Learn it: {escape(by_slug[q["roadmap"]]["title"])}</a></p></details>'
            for q in questions if q["topic"] == t)
        groups.append(f'<section class="qa-group" data-topic="{escape(t)}"><h2>{escape(t)}</h2>{items}</section>')
    body = f"""<main data-page="interview">
<section class="page-head">
  <h1>AI interview questions</h1>
  <p class="lead">{len(questions)} questions that come up for ML and AI roles, with answers short enough to say out loud.</p>
</section>
<section class="practice" id="practice" hidden>
  <div class="practice-head"><span id="practice-count" class="muted"></span><button type="button" class="link" id="practice-exit">Back to the list</button></div>
  <p class="practice-q" id="practice-q" tabindex="-1"></p>
  <div id="practice-a" hidden><p></p><p class="qa-link"></p></div>
  <div class="btn-row"><button type="button" class="btn primary" id="practice-show">Show answer</button><button type="button" class="btn primary" id="practice-yes" hidden>I knew it</button><button type="button" class="btn" id="practice-no" hidden>Ask me again</button></div>
  <p class="muted small-text practice-tip">Say your answer out loud before you look.</p>
</section>
<div id="qa-list">
  <div class="qa-bar"><button type="button" class="btn primary" id="practice-start">Practice</button><span class="muted" id="known"></span></div>
  <div class="chips" role="group" aria-label="Filter by topic">{filter_chips("topic", topics, count_by(questions, lambda q: q["topic"]))}</div>
  {''.join(groups)}
</div>
</main>"""
    return page(f"{len(questions)} AI & Machine Learning Interview Questions with Answers | AI Roadmaps", f"{len(questions)} AI, machine learning and LLM interview questions with short answers: transformers, RAG, agents, evaluation, deep learning and ML systems.", body, "interview/", 1, [crumbs("Interview questions", "interview/")], social=("AI interview questions", f"{len(questions)} ML and LLM questions with answers short enough to say out loud."), scripts=("tools",), section="interview")


def projects_html(roadmaps):
    def card(r, p):
        pid = project_id(r["slug"], p)
        return f'<article class="idea" id="{pid}" tabindex="-1" data-topic="{escape(r["topic"])}" data-level="{r["level"].lower()}" data-id="{pid}"><p>{escape(p)}</p><div class="idea-foot">{level_pill(r["level"])}<a href="../{r["slug"]}/">{escape(r["title"])}</a><label class="done"><input type="checkbox"><span>Built</span></label></div></article>'

    cards = "".join(
        card(r, r["projects"][i])
        for i in range(max(len(r["projects"]) for r in roadmaps))
        for r in roadmaps if i < len(r["projects"]))
    total = sum(len(r["projects"]) for r in roadmaps)
    levels = "".join(f'<option value="{lv.lower()}">{lv}</option>' for lv in LEVELS)
    counts = {t: sum(len(r["projects"]) for r in roadmaps if r["topic"] == t) for t in TOPICS}
    body = f"""<main data-page="projects">
<section class="page-head">
  <h1>{total} AI project ideas</h1>
  <p class="lead">Small enough to finish, concrete enough to put on GitHub. Each one links to the roadmap that teaches what you need.</p>
</section>
<div class="section-head"><div class="chips" role="group" aria-label="Filter by topic">{filter_chips("topic", TOPICS, counts)}</div><label><span class="visually-hidden">Level</span><select id="level"><option value="all">Any level</option>{levels}</select></label><button type="button" class="btn small" id="spin-btn">Pick one for me</button></div>
<div class="ideas" id="ideas">{cards}</div>
<p class="empty muted" id="empty" hidden>Nothing at this level in this topic.</p>
</main>"""
    return page(f"{total} AI Project Ideas for Your GitHub Portfolio | AI Roadmaps", f"{total} small, concrete AI and machine learning project ideas by topic and level, each linked to free videos that teach what you need to build it.", body, "projects/", 1, [crumbs("Project ideas", "projects/")], social=(f"{total} AI project ideas", "Small enough to finish, concrete enough to put on GitHub."), scripts=("tools",), section="projects")


def plan_html(roadmaps):
    paths = "".join(f'<option value="path:{path_slug(n)}">{escape(n)}</option>' for n, _ in PATHS)
    singles = "".join(f'<optgroup label="{escape(t)}">' + "".join(f'<option value="{r["slug"]}">{escape(r["title"])}</option>' for r in roadmaps if r["topic"] == t) + "</optgroup>" for t in TOPICS)
    body = f"""<main data-page="plan">
<section class="page-head">
  <h1>Study planner</h1>
  <p class="lead">Pick a goal and the hours you really have. Steps you have already ticked off are skipped.</p>
</section>
<div class="plan-cols">
<form class="plan-form" id="plan-form">
  <label class="ctl"><span>I want to learn</span><select id="goal"><optgroup label="Paths">{paths}</optgroup>{singles}</select></label>
  <fieldset class="ctl" id="first" hidden><legend>Learn these first</legend><div></div></fieldset>
  <label class="ctl"><span>Hours a week</span><output id="hours-out">5</output><input type="range" id="hours" min="1" max="30" step="1" value="5"></label>
  <fieldset class="ctl"><legend>How I study</legend>
    <label class="check"><input type="radio" name="pace" value="1"> Watch only</label>
    <label class="check"><input type="radio" name="pace" value="2" checked> Watch and code along (twice the time)</label></fieldset>
  <label class="ctl"><span>Start on</span><input type="date" id="start"></label>
</form>
<section class="plan-out" aria-live="polite">
  <div id="plan-sum" class="plan-sum"><p class="muted">Loading the roadmaps…</p></div>
  <div class="btn-row" id="plan-actions" hidden><button type="button" class="btn primary small" id="ics">Add to calendar (.ics)</button><button type="button" class="btn small" id="copy-md">Copy as a checklist</button><button type="button" class="btn small" id="copy-link">Copy link</button></div>
  <ol class="plan-weeks" id="plan-weeks"></ol>
</section>
</div>
</main>"""
    return page("AI Study Planner: Build Your Learning Schedule | AI Roadmaps", "Turn a free AI roadmap into a week-by-week study plan. Choose a goal and your hours, then export it to your calendar or copy it as a checklist.", body, "plan/", 1, [crumbs("Study planner", "plan/")], social=("AI study planner", "Choose a goal and your hours. Get a week-by-week plan for your calendar."), scripts=("tools",), section="plan")


def progress_html():
    body = """<main data-page="progress">
<section class="page-head">
  <h1>Your progress</h1>
  <p class="lead">Everything you have ticked off. It lives in this browser and is never sent anywhere.</p>
</section>
<p id="totals" class="totals"></p>
<section class="panel"><h2>Last 20 weeks</h2><div id="heat" class="heat" role="img"></div><p class="muted small-text" id="heat-note"></p></section>
<section class="panel"><h2>Roadmaps</h2><div id="started"></div></section>
<section class="panel share">
  <div><h2>Share it</h2><p class="muted">An image to post, or a badge for your GitHub profile.</p>
  <div class="btn-row"><button type="button" class="btn primary small" id="card-save">Download image</button><button type="button" class="btn small" id="badge-copy">Copy badge Markdown</button></div>
  <p id="badge-preview"></p></div>
  <canvas id="share-card" width="1200" height="630" role="img" aria-label="Preview of your progress card"></canvas>
</section>
<section class="panel"><h2>Back up or move</h2><p class="muted">Save your progress as a file, or load one from another browser. Loading adds to what is here and removes nothing.</p>
  <div class="btn-row"><button type="button" class="btn small" id="export">Export</button><label class="btn small file">Import<input type="file" id="import" accept="application/json,.json"></label><span id="import-note" class="muted" role="status"></span></div></section>
</main>"""
    return page("Your Learning Progress | AI Roadmaps", "Track your AI learning: steps finished, hours watched, and a shareable progress card. Saved in your browser only.", body, "progress/", 1, index=False, scripts=("tools",), section="progress")


# ---------- data for the interactive pages ----------

def site_data(roadmaps, meta):
    return {
        "paths": [{"id": f"path:{path_slug(n)}", "name": n, "roadmaps": s} for n, s in PATHS],
        "roadmaps": [{"slug": r["slug"], "title": r["title"], "level": r["level"], "topic": r["topic"], "needs": r["needs"],
                      "steps": [{"title": s["title"], "video": s["video"], "seconds": meta["videos"][s["video"]]["seconds"]} for s in r["steps"]]} for r in roadmaps],
    }


# Bookmarks from the previous catalogue. Use lesson names so reordering a
# roadmap cannot silently send someone to a different step.
TRACK_SNAPSHOT = "5c86f784ee0d7f75ed54814bea03c292052281af"
OLD_TRACKS = {
    "agents-tooling": ("Agents & Tooling", ["ai-agents"]),
    "ai-tools": ("AI Tools", ["ai-engineering#How to actually use LLMs", "ai-engineering#Run models locally", "ai-agents#What is MCP?"]),
    "become-ml-engineer": ("ML Engineering Project", [
        "machine-learning#Scikit-learn in practice", "deploy-and-scale#Track experiments with MLflow",
        "deploy-and-scale#Serve a model with FastAPI"]),
    "become-researcher": ("ML Research Practice", ["machine-learning#Cross-validation", "evaluation-and-benchmarking-for-llms#Error analysis", "deploy-and-scale#Track experiments with MLflow"]),
    "build-deepseek-v3": ("DeepSeek-V3 Architecture", ["mixture-of-experts-and-efficient-llm-architectures#DeepSeek-V3, putting it together", "llms-from-scratch#Multi-head latent attention"]),
    "causal-ml": ("Causal ML", ["causal-inference-and-causal-ml"]),
    "coding-agents": ("Coding Agents", ["ai-agents#Context engineering for agents", "ai-agents#Evaluate agents"]),
    "compression": ("Model Compression", ["tinyml-and-edge-ai#Pruning and sparsity", "tinyml-and-edge-ai#int8 quantization", "tinyml-and-edge-ai#Knowledge distillation"]),
    "computer-vision": ("Computer Vision", ["computer-vision"]),
    "data-centric": ("Data-Centric AI", ["synthetic-data-and-data-centric-ai"]),
    "deep-learning": ("Deep Learning", ["deep-learning"]),
    "distributed-training": ("Distributed Training", ["deploy-and-scale#Sharded training with FSDP", "mixture-of-experts-and-efficient-llm-architectures#Expert parallelism"]),
    "embodied-ai": ("Embodied AI", ["robotics-and-embodied-ai"]),
    "eval-harnesses": ("Eval Harnesses", ["evaluation-and-benchmarking-for-llms"]),
    "evals-safety": ("Evals & Safety", ["ai-safety-and-alignment", "evaluation-and-benchmarking-for-llms"]),
    "fine-tuning": ("Fine-Tuning", ["fine-tuning"]),
    "from-scratch": ("From Scratch", ["deep-learning#Build an autograd engine", "llms-from-scratch"]),
    "generative-models": ("Generative Models", ["generative-ai"]),
    "gpu-systems": ("GPU Systems", ["gpu-programming-and-cuda"]),
    "graph-ml": ("Graph ML", ["graph-neural-networks"]),
    "inference-serving": ("Inference & Serving", ["deploy-and-scale"]),
    "interpretability": ("Interpretability", ["explainable-ml-shap-lime-and-model-debugging", "interpretability"]),
    "llms": ("LLMs", ["llms-from-scratch", "fine-tuning#RLHF"]),
    "math-for-ml": ("Math for ML", ["foundations#Vectors", "math-for-ml-deeper"]),
    "ml-basics": ("ML Basics", ["machine-learning"]),
    "mlops": ("MLOps", ["deploy-and-scale#MLOps explained", "data-engineering-for-ai#Version data with DVC", "deploy-and-scale#Monitor models for drift"]),
    "multimodal": ("Multimodal", ["multimodal-and-vision-language-models"]),
    "nlp": ("Learn NLP", ["classic-nlp-before-llms", "llms-from-scratch#Transformers, visually"]),
    "prompt-context": ("Prompting & Context", ["ai-engineering#Prompting 101", "ai-engineering#Context engineering"]),
    "python-for-ml": ("Python for ML", ["foundations"]),
    "rag": ("RAG", ["ai-engineering#What is RAG?", "ai-engineering#RAG from scratch", "evaluation-and-benchmarking-for-llms#Evaluate RAG"]),
    "recsys": ("Recommender Systems", ["recommender-systems"]),
    "reinforcement-learning": ("Reinforcement Learning", ["reinforcement-learning"]),
    "speech-audio": ("Speech & Audio", ["speech-and-audio-ai"]),
    "time-series": ("Time Series", ["time-series-and-forecasting"]),
}


def old_track_pages(roadmaps):
    by_slug = {r["slug"]: r for r in roadmaps}

    def card(target):
        slug, _, lesson = target.partition("#")
        r = by_slug[slug]
        href = f"../../{slug}/"
        if lesson:
            number = [s["title"] for s in r["steps"]].index(lesson) + 1
            href += f"#step-{number}"
            detail = f'{r["title"]} · Step {number}'
        else:
            detail = f'{r["level"]} · {len(r["steps"])} steps · {duration(r["seconds"])} of video'
        return (f'<a class="next" href="{href}"><strong>{escape(lesson or r["title"])}&nbsp;→</strong>'
                f'<span class="muted">{escape(detail)}</span></a>')

    files = {}
    for slug, (title, targets) in OLD_TRACKS.items():
        path = f"tracks/{slug}/"
        archive = f"{REPO_URL}/blob/{TRACK_SNAPSHOT}/{path}README.md"
        body = f"""<main>
<section class="rm-hero">
  <a class="back muted" href="../../#roadmaps">← All roadmaps</a>
  <h1>{escape(title)}</h1>
  <p class="lead">This track has moved. Pick up the topic in the current roadmaps or open the original outline.</p>
  <div class="next-wrap">{''.join(card(target) for target in targets)}</div>
  <p><a href="{archive}">View the original track on GitHub</a> <span class="muted">· October 2026 archive</span></p>
</section>
</main>"""
        files[path + "index.html"] = page(f"{title} | Previous AI Roadmaps track",
                                          f"Current learning options and the original {title} outline.",
                                          body, path, depth=2, index=False)
    return files


def write_pages(site, roadmaps, meta, upcoming, questions, demos):
    """Write every page except the sitemap and return the paths search engines should index."""
    files = {"index.html": home_html(roadmaps, meta, upcoming, questions, demos)}
    files.update({f"{r['slug']}/index.html": roadmap_html(r, roadmaps, meta, questions, demos) for r in roadmaps})
    files["playground/index.html"] = playground_html(demos)
    files.update({f"playground/{d['slug']}/index.html": demo_html(d, demos, roadmaps) for d in demos})
    files.update(old_track_pages(roadmaps))
    files["map/index.html"] = map_html(roadmaps)
    files["interview/index.html"] = interview_html(questions, roadmaps)
    files["projects/index.html"] = projects_html(roadmaps)
    files["plan/index.html"] = plan_html(roadmaps)
    files["progress/index.html"] = progress_html()
    files["404.html"] = page("Page not found | AI Roadmaps", "This page does not exist.", '<main class="notfound"><h1>Lost?</h1><p class="lead">That page doesn\'t exist, or a roadmap moved.</p><a class="btn primary" href="/awesome-ai-roadmaps/">See all roadmaps</a></main>', "404.html", index=False)
    files["data.json"] = json.dumps(site_data(roadmaps, meta), ensure_ascii=False, separators=(",", ":"))
    files[f"{INDEXNOW_KEY}.txt"] = INDEXNOW_KEY
    files["robots.txt"] = f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n"
    files["llms.txt"] = llms_txt(roadmaps, questions, demos)
    for name, text in files.items():
        path = site / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
    return [f"playground/{d['slug']}/" for d in demos] + ["playground/", "map/", "interview/", "projects/", "plan/"]


def llms_txt(roadmaps, questions, demos):
    lines = [f"# AI Roadmaps\n\n> {TAGLINE} Free, video-first learning paths: each step has one YouTube video. Selected lessons include code repositories or interactive demos.\n\n## Roadmaps\n"]
    lines += [f"- [{r['title']}]({SITE_URL}/{r['slug']}/): {r['level']}, {len(r['steps'])} steps, {duration(r['seconds'])} of video. {r['tagline']}" for r in roadmaps]
    lines += ["\n## Interactive demos\n"] + [f"- [{d['title']}]({SITE_URL}/playground/{d['slug']}/): {d['tagline']}" for d in demos]
    lines += [f"\n## Tools\n\n- [Interview questions]({SITE_URL}/interview/): {len(questions)} AI and machine learning questions with short answers.\n- [Project ideas]({SITE_URL}/projects/): small AI projects by topic and level.\n- [Skill map]({SITE_URL}/map/): what to learn first and what it opens up.\n- [Study planner]({SITE_URL}/plan/): turns a roadmap into a weekly schedule."]
    lines += [f"\n## Source\n\n- [GitHub repository]({REPO_URL}): roadmap data, CC0 licensed.\n"]
    return "\n".join(lines)
