"""clinics: status moves (BR-13), subdomain rules (BR-9, BR-10, BR-57, BR-58)."""
from aaly_runner import Halt
from radana_lib.rules import CLINIC_MOVES, subdomain_format_problem
from radana_lib.api import first


def status_rules(req):
    """Before PATCH, order 30."""
    to = req.body.get("status")
    if req.method != "PATCH" or to is None or req.existing is None:
        if req.method == "POST" and to not in (None, "draft", "pending_review"):
            raise Halt(422, "BAD_STATUS", "A new clinic starts in onboarding or in review.")
        return None
    frm = req.existing.get("status")
    if to != frm and to not in CLINIC_MOVES.get(frm, set()):
        raise Halt(409, "BAD_STATUS_MOVE", f'A clinic can\'t go from "{frm}" to "{to}".')
    if to == "changes_requested" and not (req.body.get("reviewNote") or "").strip():
        raise Halt(422, "NOTE_REQUIRED", "Write what the clinic needs to change.")  # BR-12
    return None


def subdomain_rules(req):
    """Before POST/PATCH, order 40. Uniqueness itself is the field's unique attribute."""
    sub = req.body.get("subdomain")
    if sub is None or (req.existing and req.existing.get("subdomain") == sub):
        return None
    if isinstance(sub, str) and sub.startswith("x-"):
        return None  # released on delete, see store.removeTenant
    problem = subdomain_format_problem(sub)
    if problem:
        raise Halt(422, "BAD_SUBDOMAIN", problem)
    if first(req, "reserved_subdomains", {"word[exact]": sub}):
        raise Halt(422, "RESERVED_SUBDOMAIN", "That name is reserved.")
    hold = first(req, "subdomain_holds", {"name[exact]": sub})
    if hold and str(hold.get("holdUntil", "")) > _now_iso() and (hold.get("fromClinic") or {}).get("id") != req.record_id:
        raise Halt(409, "SUBDOMAIN_ON_HOLD", "That name was released recently and can't be reused yet.")
    return None


def _now_iso():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
