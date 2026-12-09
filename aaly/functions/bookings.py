"""booking_requests: status moves (BR-38)."""
from aaly_runner import Halt
from radana_lib.rules import BOOKING_MOVES


def request_status_rules(req):
    """Before PATCH, order 30."""
    to = req.body.get("status")
    if req.method != "PATCH" or to is None or req.existing is None:
        return None
    frm = req.existing.get("status")
    if to != frm and to not in BOOKING_MOVES.get(frm, set()):
        raise Halt(409, "BAD_STATUS_MOVE", f'A request can\'t go from "{frm}" to "{to}".')
    return None

