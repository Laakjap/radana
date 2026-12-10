"""Clean every write (BR-30, BR-31, BR-56, BR-64). Order 20, POST and PATCH, all entities."""
from datetime import datetime, timezone
from aaly_runner import Halt
from radana_lib.rules import clean_deep, clean_text, image_urls

LIMITS = {"name": 80, "phone": 20, "need": 120, "preferredTime": 120, "message": 500, "email": 200, "action": 300}


def _now():
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def sanitize(req):
    b = req.body
    if not isinstance(b, dict):
        return None
    for k, v in list(b.items()):
        if isinstance(v, str):
            b[k] = clean_text(v, LIMITS.get(k, 5000))
        elif isinstance(v, (dict, list)) and k not in ("draft", "published", "content"):
            b[k] = clean_deep(v)
        elif k in ("draft", "published", "content") and v is not None:
            b[k] = clean_deep(v)
            for u in image_urls(b[k]) if isinstance(b[k], dict) else []:
                if not str(u).startswith("https://"):
                    raise Halt(422, "IMAGE_NOT_HTTPS", "Image links must start with https://")

    if req.entity in ("logins", "clinics") and isinstance(b.get("email"), str):
        b["email"] = b["email"].strip().lower()  # BR-56

    if req.entity == "booking_requests":
        if req.method == "POST":
            b["receivedAt"] = _now()  # BR-64: our server's clock, never the request's
            b["status"] = "new"
            if b.get("consent") is not True:
                raise Halt(422, "CONSENT_REQUIRED", "The consent box must be ticked.")
        else:
            b.pop("receivedAt", None)  # BR-64: can't be changed afterwards
            b.pop("clinic", None)

    if req.entity == "activity_log":
        if req.method != "POST":
            raise Halt(403, "APPEND_ONLY", "Activity entries can't be edited.")  # BR-40
        b["at"] = _now()
    return b
