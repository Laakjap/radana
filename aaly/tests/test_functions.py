"""Run with:  python3 -I aaly/tests/test_functions.py
Calls each handler the way AALY does, with a stub aaly_runner."""
import os, sys, types, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "functions"))


class Halt(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code = status, code


sys.modules["aaly_runner"] = types.SimpleNamespace(Halt=Halt)
import gate, sanitize, clinics, sites, bookings  # noqa: E402
from radana_lib import rules  # noqa: E402


def R(**kw):
    base = dict(body={}, env={}, user_id="USR1", entity="clinics", method="POST", existing=None, record_id=None, api_base_url="")
    base.update(kw)
    return types.SimpleNamespace(**base)


GOOD_SITE = {"displayName": "Smile", "tagline": "Family dentistry", "phone": "9845012345", "address": "12 Main", "area": "HSR",
             "doctors": [{"name": "Dr Rao"}], "stories": [], "services": [], "faqs": [], "seo": {"title": "", "description": ""}}


class Gate(unittest.TestCase):
    def test_only_server_user(self):
        gate.server_only(R(env={"SERVER_USER_ID": "USR1"}))
        for uid in ("USR2", None, "SYSTEM"):
            with self.assertRaises(Halt) as h:
                gate.server_only(R(env={"SERVER_USER_ID": "USR1"}, user_id=uid))
            self.assertEqual(h.exception.status, 403)

    def test_fails_closed_without_config(self):
        with self.assertRaises(Halt):
            gate.server_only(R(env={}))


class Sanitize(unittest.TestCase):
    def test_strips_html_and_lowercases_email(self):
        b = sanitize.sanitize(R(entity="logins", body={"email": " Dr.Rao@X.COM ", "name": "<b>Rao</b><script>x</script>"}))
        self.assertEqual(b["email"], "dr.rao@x.com")
        self.assertEqual(b["name"], "Raox")

    def test_booking_received_at_is_server_time(self):
        b = sanitize.sanitize(R(entity="booking_requests", body={"receivedAt": "2020-01-01T00:00:00Z", "status": "booked", "consent": True}))
        self.assertNotEqual(b["receivedAt"], "2020-01-01T00:00:00Z")
        self.assertEqual(b["status"], "new")
        b2 = sanitize.sanitize(R(entity="booking_requests", method="PATCH", body={"receivedAt": "2020-01-01", "status": "contacted"}))
        self.assertNotIn("receivedAt", b2)

    def test_booking_needs_consent(self):
        with self.assertRaises(Halt):
            sanitize.sanitize(R(entity="booking_requests", body={"consent": False}))

    def test_https_images_only(self):
        with self.assertRaises(Halt):
            sanitize.sanitize(R(entity="sites", method="PATCH", body={"draft": {**GOOD_SITE, "logoUrl": "http://x/logo.png"}}))

    def test_activity_log_is_append_only(self):
        with self.assertRaises(Halt):
            sanitize.sanitize(R(entity="activity_log", method="PATCH", body={"action": "x"}))

    def test_atomic_operators_pass_through(self):
        b = sanitize.sanitize(R(entity="logins", method="PATCH", body={"failedAttempts": {"$increment": 1}}))
        self.assertEqual(b["failedAttempts"], {"$increment": 1})


class ClinicRules(unittest.TestCase):
    def test_status_moves(self):
        clinics.status_rules(R(method="PATCH", existing={"status": "pending_review"}, body={"status": "approved"}))
        for frm, to in (("draft", "approved"), ("rejected", "approved"), ("pending_review", "suspended")):
            with self.assertRaises(Halt):
                clinics.status_rules(R(method="PATCH", existing={"status": frm}, body={"status": to}))
        with self.assertRaises(Halt):
            clinics.status_rules(R(method="PATCH", existing={"status": "pending_review"}, body={"status": "changes_requested"}))

    def test_subdomain_format(self):
        for bad in ("-a1", "a1-", "a--b", "AB", "ab", "x" * 41):
            self.assertIsNotNone(rules.subdomain_format_problem(bad))
        self.assertIsNone(rules.subdomain_format_problem("smile-care"))


class SiteRules(unittest.TestCase):
    def test_publish_blocked(self):
        sites.site_rules(R(entity="sites", method="PATCH", body={"published": GOOD_SITE}))
        for change in ({"phone": ""}, {"address": ""}, {"doctors": []}, {"stories": [{"consent": False}]}, {"tagline": "The best dentist"}, {"tagline": "100% painless"}):
            with self.assertRaises(Halt):
                sites.site_rules(R(entity="sites", method="PATCH", body={"published": {**GOOD_SITE, **change}}))

    def test_ad_words_whole_words_only(self):
        self.assertEqual(rules.publish_blockers({**GOOD_SITE, "tagline": "Bestow care, no. 12 Main"}), [])


class BookingRules(unittest.TestCase):
    def test_status_moves(self):
        bookings.request_status_rules(R(method="PATCH", existing={"status": "new"}, body={"status": "closed"}))
        with self.assertRaises(Halt):
            bookings.request_status_rules(R(method="PATCH", existing={"status": "closed"}, body={"status": "new"}))


if __name__ == "__main__":
    unittest.main(verbosity=1)
