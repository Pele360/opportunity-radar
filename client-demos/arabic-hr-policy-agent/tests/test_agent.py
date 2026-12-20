import json
import unittest

from hr_agent.agent import DATA, PolicyAgent, evaluate, load_eval, split_sentences
from hr_agent.cli import BAR, main
from hr_agent.normalize import normalize, stem, tokens


class NormalizeTests(unittest.TestCase):
    def test_hamza_tashkeel_tatweel_digits(self):
        self.assertEqual(normalize("إِجـــازَة أُسبوع ٣٠ يوماً"), "اجازه اسبوع 30 يوما")

    def test_construct_ta_marbuta_meets_plain_form(self):
        self.assertEqual(stem(normalize("إجازتي")), stem(normalize("الإجازة")))
        self.assertEqual(stem(normalize("استقالتي")), stem(normalize("الاستقالة")))

    def test_short_words_keep_first_letter(self):
        self.assertEqual(stem("فتره"), "فتر")
        self.assertEqual(stem("فندق"), "فندق")

    def test_colloquial_expansion_only_on_questions(self):
        self.assertIn("منزل", tokens("من البيت", expand=True))
        self.assertNotIn("منزل", tokens("من البيت"))
        self.assertIn(stem("ابناء"), tokens("عيالي", expand=True))

    def test_stopwords_removed(self):
        self.assertEqual(tokens("وش كم هل"), [])


class AgentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.agent = PolicyAgent.load()

    def test_answer_is_copied_from_the_cited_section(self):
        for item in load_eval():
            a = self.agent.ask(item["q"])
            if a.abstained:
                continue
            section = next(s for s in self.agent.sections if s["id"] == a.section_id)
            body = a.text.rsplit(" [المصدر:", 1)[0]
            for sent in split_sentences(body):
                self.assertIn(sent, section["text"], item["q"])
            self.assertTrue(a.text.endswith(f"[المصدر: {section['title']}]"))

    def test_out_of_scope_abstains(self):
        for q in ["كم سعر سهم أرامكو اليوم؟", "ما هي عاصمة اليابان؟", "", "؟؟"]:
            self.assertTrue(self.agent.ask(q).abstained, q)

    def test_dev_set_meets_bar(self):
        rep = evaluate(self.agent, load_eval())
        self.assertGreaterEqual(rep["in_scope"], 15)  # the brief asks for at least 15 eval questions
        for k, v in BAR.items():
            self.assertGreaterEqual(rep[k], v, k)

    def test_heldout_runs_and_never_answers_out_of_scope(self):
        rep = evaluate(self.agent, load_eval(DATA / "heldout.jsonl"))
        self.assertEqual(rep["questions"], 12)
        self.assertEqual(rep["abstain_accuracy"], 1.0)
        self.assertEqual(rep["hit_at_3"], 1.0)

    def test_data_files_are_valid(self):
        policy = json.loads((DATA / "policy.json").read_text(encoding="utf-8"))
        ids = [s["id"] for s in policy["sections"]]
        self.assertEqual(len(ids), len(set(ids)))
        for item in load_eval() + load_eval(DATA / "heldout.jsonl"):
            self.assertIn(item["section"], ids + [None])
            if item["section"]:
                text = next(s["text"] for s in policy["sections"] if s["id"] == item["section"])
                self.assertIn(normalize(item["fact"]), normalize(text), item["q"])

    def test_cli(self):
        self.assertEqual(main(["eval"]), 0)
        self.assertEqual(main(["eval", "--set", "heldout"]), 0)
        self.assertEqual(main(["ask", "كم ساعة الدوام في رمضان؟"]), 0)


if __name__ == "__main__":
    unittest.main()
