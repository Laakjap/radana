"""sites: nothing goes live that fails the publish rules (BR-19 to BR-24)."""
from aaly_runner import Halt
from radana_lib.rules import publish_blockers


def site_rules(req):
    """Before PATCH, order 30: re-checks content whenever `published` changes."""
    pub = req.body.get("published")
    if req.method not in ("POST", "PATCH") or not isinstance(pub, dict):
        return None
    problems = publish_blockers(pub)
    if problems:
        raise Halt(422, "PUBLISH_BLOCKED", "Fix before publishing: " + "; ".join(problems))
    return None


def check(req):
    """Endpoint POST /sites/check: the publish checks for a draft, without saving."""
    return {"blockers": publish_blockers(req.body or {})}
