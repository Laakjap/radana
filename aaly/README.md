# AALY setup runbook

**Status: nothing has been created on AALY.** This waits for AALY's answer on
data region and the data processing agreement. The one new permanent field in
`docs/ARCHITECTURE.md` §10 was approved on 2026-12-09.

## Order of work (once you give the go-ahead)

1. Create the project with two workspaces: **Test** (sample data, Vercel Preview) and **Live** (Vercel Production).
2. Run AALY's data-model review on `schema.json`, fix every warning, and show you the final list before creating anything. Search and unique attributes are permanent.
3. Create the entities and fields from `schema.json`.
4. In each workspace, create a dedicated server user and an API key for it. You copy each key into Vercel yourself (`AALY_SERVER_KEY`: Live key in Production, Test key in Preview). Keys never pass through chat.
5. Set the variable `SERVER_USER_ID` to that workspace's server user.
6. Zip `functions/` and deploy it, then attach the Functions in the order listed in `schema.json`. The gate goes first (order 10) and fails closed.
7. Add the four email templates from `templates/`.
8. Seed `reserved_subdomains` with the default list (the app also has it built in for local use).
9. In the **Test** workspace only: run the isolation and rule checks against the real API and save the test report.

## Checking the Functions locally

```bash
python3 -I aaly/tests/test_functions.py
```
