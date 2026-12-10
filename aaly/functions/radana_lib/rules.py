"""Rules shared by the Functions. Mirrors src/lib/checks.ts and src/lib/subdomains.ts
so the backend refuses what the app would refuse, even if the app had a bug."""
import re

SUBDOMAIN_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
TAG_RE = re.compile(r"<[^>]*>")
CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

# BR-24: whole words or phrases, any case.
AD_RISK = [
    r"best", r"painless", r"pain[- ]free", r"guaranteed?", r"100\s?%", r"no\.?\s?1", r"number one",
    r"cheapest", r"world[- ]class", r"lowest price", r"miracle", r"permanent results?",
]
AD_RE = re.compile(r"(?<![a-z0-9])(" + "|".join(AD_RISK) + r")(?![a-z0-9])", re.I)

CLINIC_MOVES = {
    "draft": {"pending_review"},
    "pending_review": {"approved", "changes_requested", "rejected"},
    "changes_requested": {"pending_review"},
    "approved": {"suspended"},
    "suspended": {"approved"},
    "rejected": set(),
}
BOOKING_MOVES = {"new": {"contacted", "closed"}, "contacted": {"booked", "closed"}, "booked": {"closed"}, "closed": set()}


def clean_text(v, limit=5000):
    """No HTML, no control characters, a length cap (BR-30)."""
    if not isinstance(v, str):
        return v
    return CTRL_RE.sub("", TAG_RE.sub("", v)).strip()[:limit]


def clean_deep(v, limit=5000):
    if isinstance(v, str):
        return clean_text(v, limit)
    if isinstance(v, list):
        return [clean_deep(x, limit) for x in v]
    if isinstance(v, dict):
        # Atomic operators ({"$increment": 1}) pass through untouched.
        return {k: (x if k.startswith("$") else clean_deep(x, limit)) for k, x in v.items()}
    return v


def subdomain_format_problem(s):
    if not isinstance(s, str) or len(s) < 3 or len(s) > 40:
        return "Use 3 to 40 characters."
    if not SUBDOMAIN_RE.match(s):
        return "Lowercase letters and numbers, single hyphens between them."
    return None


def phone_ok(p):
    d = re.sub(r"\D", "", p or "")
    if len(d) == 12 and d.startswith("91"):
        d = d[2:]
    elif len(d) == 11 and d.startswith("0"):
        d = d[1:]
    return bool(re.match(r"^[6-9]\d{9}$", d))


def site_text(s):
    parts = [s.get("displayName", ""), s.get("tagline", ""), s.get("about", "")]
    for key in ("services", "doctors", "faqs", "stories"):
        for item in s.get(key) or []:
            parts.extend(str(v) for v in item.values() if isinstance(v, str) and not v.startswith("http"))
    seo = s.get("seo") or {}
    parts += [seo.get("title", ""), seo.get("description", "")]
    return "\n".join(p for p in parts if p)


def publish_blockers(s):
    """BR-20 to BR-24. Returns a list of plain-language problems."""
    out = []
    if not s.get("displayName") or not s.get("tagline"):
        out.append("Clinic name and tagline")
    if not phone_ok(s.get("phone", "")):
        out.append("Phone number")
    if not s.get("address") or not s.get("area"):
        out.append("Address and area")
    if not s.get("doctors"):
        out.append("At least one doctor")
    if any(not st.get("consent") for st in s.get("stories") or []):
        out.append("Patient stories have consent")
    found = sorted({m.group(1).lower() for m in AD_RE.finditer(site_text(s))})
    if found:
        out.append("Advertising wording: " + ", ".join(f'"{w}"' for w in found))
    return out


def image_urls(s):
    urls = [s.get("logoUrl"), s.get("heroImageUrl")] + list(s.get("gallery") or [])
    urls += [d.get("photoUrl") for d in s.get("doctors") or []]
    return [u for u in urls if u]
