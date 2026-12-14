"""Operator commands (run on the server, not exposed over HTTP).

  python -m app.admin link   --merchant 123456 --phone-number-id 109876543210
  python -m app.admin profile --merchant 123456 --name "متجر الورد" --policies policies.json
  python -m app.admin show   --merchant 123456

policies.json holds the store's own wording, for example:
  {"shipping": "الشحن خلال 2-4 أيام عمل داخل السعودية...", "returns": "...", "payment": "...",
   "hours": "...", "contact": "..."}
"""
from __future__ import annotations

import argparse
import json

from .config import Config
from .storage import StoreRepo


def main(argv=None):
    p = argparse.ArgumentParser(prog="app.admin")
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("link")
    a.add_argument("--merchant", required=True)
    a.add_argument("--phone-number-id", required=True)
    b = sub.add_parser("profile")
    b.add_argument("--merchant", required=True)
    b.add_argument("--name")
    b.add_argument("--policies", help="path to a JSON file")
    c = sub.add_parser("show")
    c.add_argument("--merchant", required=True)
    args = p.parse_args(argv)

    repo = StoreRepo(Config.from_env().database_path)
    if repo.get(args.merchant) is None:
        raise SystemExit("Store not installed yet: install the Salla app on it first.")
    if args.cmd == "link":
        repo.link_whatsapp_number(args.merchant, args.phone_number_id)
    elif args.cmd == "profile":
        policies = None
        if args.policies:
            with open(args.policies, encoding="utf-8") as f:
                policies = json.load(f)
        repo.set_profile(args.merchant, store_name=args.name, policies=policies)
    s = repo.get(args.merchant)
    print(json.dumps({"merchant_id": s.merchant_id, "store_name": s.store_name,
                      "wa_phone_number_id": s.wa_phone_number_id, "scope": s.scope,
                      "token_expires_at": s.expires_at, "policies": s.policies},
                     ensure_ascii=False, indent=2))   # tokens are never printed


if __name__ == "__main__":
    main()
