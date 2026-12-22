"""Shared data loading, checks and formatting helpers for the build scripts."""

import datetime
import hashlib
import json
import re
import subprocess
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = "GruheshKurra/awesome-ai-roadmaps"
REPO_URL = f"https://github.com/{REPO}"
SITE_URL = "https://gruheshkurra.github.io/awesome-ai-roadmaps"
LEVELS = ("Beginner", "Intermediate", "Advanced")
TOPICS = ("Core ML", "Language & LLMs", "Building with AI", "Vision & Media", "Systems & Data", "Robots & Worlds", "Trust & Safety", "Applied AI")
# Top-level site folders that are not roadmaps, so no roadmap may use them as a slug.
RESERVED = {"playground", "interview", "projects", "map", "plan", "progress", "assets"}
# Search engine ownership tokens. Paste the content value from Google Search Console
# ("HTML tag" method) or Bing Webmaster Tools; empty values are skipped.
SITE_VERIFICATION = {"google-site-verification": "", "msvalidate.01": ""}
# Public key that lets scripts/indexnow.py tell Bing and other IndexNow engines about updated pages.
INDEXNOW_KEY = "0d573565547455f697c44fa5223bcaff"
TAGLINE = "Learn AI from the best free YouTube videos and GitHub repos, in the right order."
PATHS = [
    ("Total beginner", ["foundations", "machine-learning", "deep-learning"]),
    ("Developer building with AI", ["ai-engineering", "ai-agents"]),
    ("How LLMs really work", ["deep-learning", "llms-from-scratch", "fine-tuning"]),
    ("Production and performance", ["deep-learning", "deploy-and-scale", "gpu-programming-and-cuda"]),
    ("Data scientist", ["machine-learning", "explainable-ml-shap-lime-and-model-debugging", "causal-inference-and-causal-ml"]),
    ("Trustworthy LLM apps", ["ai-engineering", "evaluation-and-benchmarking-for-llms", "llm-security-and-red-teaming"]),
    ("Vision to 3D worlds", ["deep-learning", "computer-vision", "3d-vision-nerfs-and-gaussian-splatting"]),
    ("Inside modern LLMs", ["llms-from-scratch", "mixture-of-experts-and-efficient-llm-architectures", "interpretability"]),
]


# ---------- data ----------

def load():
    meta = json.loads((ROOT / "data/meta.json").read_text())
    roadmaps = [json.loads(p.read_text()) for p in sorted((ROOT / "data/roadmaps").glob("*.json"))]
    upcoming = json.loads((ROOT / "data/upcoming.json").read_text())
    errors = []
    slugs = [r["slug"] for r in roadmaps]
    if len(set(slugs)) != len(slugs):
        errors.append("duplicate roadmap slugs")
    seen = {}
    for r in roadmaps:
        for key in ("slug", "order", "added", "title", "level", "topic", "tagline", "prereqs", "steps", "projects"):
            if key not in r:
                errors.append(f"{r.get('slug')}: missing {key}")
        try:
            datetime.date.fromisoformat(r.get("added", ""))
        except ValueError:
            errors.append(f"{r.get('slug')}: added must be a YYYY-MM-DD date")
        if r.get("level") not in LEVELS:
            errors.append(f"{r['slug']}: level must be one of {LEVELS}")
        if r.get("topic") not in TOPICS:
            errors.append(f"{r['slug']}: topic must be one of {TOPICS}")
        if r["slug"] in RESERVED:
            errors.append(f"{r['slug']}: this slug is used by another page")
        errors += [f"{r['slug']}: {e}" for e in intro_errors(r) + prose_errors(r)]
        if not 6 <= len(r.get("steps", [])) <= 16:
            errors.append(f"{r['slug']}: expected 6-16 steps")
        for step in r.get("steps", []):
            vid = step.get("video")
            if vid not in meta["videos"]:
                errors.append(f"{r['slug']}: video {vid} missing from meta.json (run scripts/refresh_meta.py)")
            elif vid in seen:
                errors.append(f"{r['slug']}: video {vid} already used in {seen[vid]}")
            seen[vid] = r["slug"]
            if step.get("repo") and step["repo"] not in meta["repos"]:
                errors.append(f"{r['slug']}: repo {step['repo']} missing from meta.json")
            if not step.get("title") or not step.get("why"):
                errors.append(f"{r['slug']}: every step needs a title and a why")
    for path in PATHS:
        errors += [f"path {path[0]}: unknown roadmap {s}" for s in path[1] if s not in slugs]
    if errors:
        sys.exit("\n".join(errors))
    for r in roadmaps:
        r["seconds"] = sum(meta["videos"][s["video"]]["seconds"] for s in r["steps"])
        r["repos"] = sorted({s["repo"] for s in r["steps"] if s.get("repo")})
    needs = prerequisites(roadmaps)
    for r in roadmaps:
        r["needs"] = needs[r["slug"]]
    return roadmaps, meta, upcoming


def load_extras(roadmaps):
    """Interview questions and playground demos, checked against the roadmaps they point to."""
    questions = json.loads((ROOT / "data/questions.json").read_text())
    demos = json.loads((ROOT / "data/playground.json").read_text())
    errors = extras_errors(questions, demos, {r["slug"] for r in roadmaps})
    if errors:
        sys.exit("\n".join(errors))
    return questions, demos


def extras_errors(questions, demos, slugs):
    errors = []
    for name, items, key, fields in (("question", questions, "id", ("topic", "q", "a", "roadmap")), ("demo", demos, "slug", ("title", "tagline", "try", "how", "roadmaps"))):
        ids = [item.get(key) for item in items]
        errors += [f"duplicate {name} {i}" for i in sorted({i for i in ids if ids.count(i) > 1}, key=str)]
        errors += [f"{name} {item.get(key)}: missing {f}" for item in items for f in (key, *fields) if not item.get(f)]
        for item in items:
            linked = item.get("roadmaps") or [item.get("roadmap")]
            errors += [f"{name} {item.get(key)}: unknown roadmap {s}" for s in linked if s not in slugs]
    errors += [f"question {q.get('id')}: level must be Easy, Medium or Hard" for q in questions if q.get("level") not in ("Easy", "Medium", "Hard")]
    return errors


def prerequisites(roadmaps):
    """slug -> slugs of the roadmaps its prerequisites name, in roadmap order."""
    by_title = {r["title"]: r["slug"] for r in roadmaps}
    pattern = re.compile("|".join(re.escape(t) for t in sorted(by_title, key=len, reverse=True)))
    order = {r["slug"]: r["order"] for r in roadmaps}
    return {r["slug"]: sorted({by_title[t] for t in pattern.findall(r["prereqs"])} - {r["slug"]}, key=order.get) for r in roadmaps}


def ancestors(slug, needs, trail=()):
    """Every roadmap that comes before this one, directly or not."""
    if slug in trail:
        sys.exit("prerequisites form a loop: " + " -> ".join((*trail, slug)))
    found = set()
    for n in needs[slug]:
        found |= {n} | ancestors(n, needs, (*trail, slug))
    return found


def project_id(slug, text):
    """Stable across reordering, so a project ticked in the browser stays ticked."""
    return f"{slug}-{hashlib.sha256(text.encode()).hexdigest()[:8]}"


def duration(seconds):
    hours, minutes = divmod(round(seconds / 60), 60)
    return f"{hours}h {minutes:02d}m" if hours else f"{minutes} min"


def total_hours(seconds):
    return f"{seconds / 3600:.0f}"


def stars(n):
    return f"{n / 1000:.1f}k".replace(".0k", "k") if n >= 1000 else str(n)


def yt(video_id):
    return f"https://www.youtube.com/watch?v={video_id}"


def thumb(video_id):
    return f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg"


def iso_duration(seconds):
    hours, minutes = divmod(round(seconds / 60), 60)
    return f"PT{hours}H{minutes}M"


def last_changed(*paths):
    """Date of the last commit touching paths, for sitemap lastmod. None outside git."""
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", *paths], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None
    return out or None


def json_ld(data):
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/ld+json">{text}</script>'


def link_prereqs(text, roadmaps, href, fmt):
    by_title = {escape(r["title"]) if fmt == "html" else r["title"]: r["slug"] for r in roadmaps}
    text = escape(text) if fmt == "html" else text
    pattern = re.compile("|".join(re.escape(t) for t in sorted(by_title, key=len, reverse=True)))
    def repl(m):
        label = m.group(0)
        return f'<a href="{href(by_title[label])}">{label}</a>' if fmt == "html" else f"[{label}]({href(by_title[label])})"
    return pattern.sub(repl, text)


def next_roadmaps(r, roadmaps, limit=3):
    """Roadmaps whose prerequisites name this one."""
    titles = sorted((o["title"] for o in roadmaps), key=len, reverse=True)
    pattern = re.compile("|".join(re.escape(t) for t in titles))
    found = [o for o in roadmaps if o is not r and r["title"] in pattern.findall(o["prereqs"])]
    return found[:limit]


def recent(roadmaps, limit=3):
    """The newest roadmaps by the date they were added, latest first."""
    return sorted(roadmaps, key=lambda r: (r["added"], r["order"]), reverse=True)[:limit]


def intro_errors(r):
    """An intro is 60-120 words and needs a description for search snippets."""
    if "intro" not in r:
        return []
    errors = []
    if isinstance(r["intro"], str) and not 60 <= len(r["intro"].split()) <= 120:
        errors.append("intro must be 60-120 words")
    if "description" not in r:
        errors.append("a roadmap with an intro needs a description")
    return errors


def prose_errors(r):
    """Intros and descriptions are plain sentences: no links, HTML, or Markdown syntax."""
    errors = []
    for key in ("intro", "description"):
        if key not in r:
            continue
        text = r[key]
        if not isinstance(text, str) or not re.match(r"[A-Za-z]", text):
            errors.append(f"{key} must start with a letter")
        elif key == "description" and not (50 <= len(text) <= 160 and text.endswith(".") and text.splitlines() == [text]):
            errors.append("description must be one line of 50-160 characters ending with a full stop")
        elif re.search(r"[<>`\\#|~_\[\]]|\*\*|://|@|www\.", text, re.I):
            errors.append(f"{key} must be plain prose without links, HTML or Markdown symbols")
    return errors


def short_date(iso):
    day = datetime.date.fromisoformat(iso)
    return f"{day:%b} {day.day}"


def md_cell(text):
    return text.replace("|", "\\|").replace("*", "\\*")
