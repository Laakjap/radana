"""Small helpers for calling this project's own REST API from a Function."""
import json
import urllib.parse
import urllib.request


def get_json(req, path, params=None):
    q = ("?" + urllib.parse.urlencode(params)) if params else ""
    with urllib.request.urlopen(f"{req.api_base_url}/{path}{q}") as r:
        return json.load(r)


def first(req, entity, params):
    items = get_json(req, entity, {**params, "limit": 1}).get("items") or []
    return items[0] if items else None


def post_json(req, path, body):
    r = urllib.request.Request(
        f"{req.api_base_url}/{path}", data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(r) as resp:
        return json.load(resp)
