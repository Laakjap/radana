"""Layer A of the clinic wall: only Radana's own server may touch any data.

Clinics and Ops have no AALY credentials at all; the Vercel app calls AALY
with one server API key per workspace. This Function runs first (order 10)
on every entity and every method, and refuses any caller that isn't the
server user, so a stray or leaked end-user token reads nothing (BR-4).
SERVER_USER_ID is a variable set per workspace (Test and Live)."""
from aaly_runner import Halt


def server_only(req):
    allowed = {u.strip() for u in (req.env.get("SERVER_USER_ID") or "").split(",") if u.strip()}
    if not allowed or req.user_id not in allowed:
        raise Halt(403, "SERVER_ONLY", "This data is only reachable through Radana.")
    return None
