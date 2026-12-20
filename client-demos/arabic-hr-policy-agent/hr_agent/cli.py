"""Usage:
  python -m hr_agent.cli ask "كم يوم إجازتي السنوية؟"
  python -m hr_agent.cli eval            # dev set: prints the report, exits 1 below the quality bar
  python -m hr_agent.cli eval --set heldout   # 12 questions never used for tuning: report only
"""
import argparse
import sys

from .agent import DATA, PolicyAgent, evaluate, load_eval

BAR = {"hit_at_1": 0.9, "hit_at_3": 1.0, "fact_in_answer": 0.9, "abstain_accuracy": 1.0}


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="hr_agent")
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("ask")
    a.add_argument("question")
    e = sub.add_parser("eval")
    e.add_argument("--set", choices=["dev", "heldout"], default="dev")
    args = p.parse_args(argv)
    agent = PolicyAgent.load()
    if args.cmd == "ask":
        ans = agent.ask(args.question)
        print(ans.text)
        print(f"(section={ans.section_id or 'none'}, coverage={ans.coverage:.2f})")
        return 0
    heldout = args.set == "heldout"
    rep = evaluate(agent, load_eval(DATA / ("heldout.jsonl" if heldout else "eval.jsonl")))
    for r in rep["rows"]:
        mark = "PASS" if r["pass"] else "FAIL"
        print(f"{mark}  expected={r['expected']:<18} got={r['got']:<18} {r['q']}")
    print(f"\nquestions={rep['questions']} in_scope={rep['in_scope']} out_of_scope={rep['out_of_scope']}")
    for k in BAR:
        print(f"{k}={rep[k]:.2f} (bar {BAR[k]:.2f})")
    wrong = sum(1 for r in rep["rows"] if r["expected"] != "abstain" and r["got"] not in ("abstain", r["expected"]))
    print(f"confidently_wrong={wrong} (answered from the wrong section)")
    if heldout:
        return 0  # held-out numbers are reported, never tuned against
    return 0 if all(rep[k] >= v for k, v in BAR.items()) else 1


if __name__ == "__main__":
    sys.exit(main())
