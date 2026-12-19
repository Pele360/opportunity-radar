import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from telco_rag.bm25 import BM25, tokenize  # noqa: E402
from telco_rag.cli import main  # noqa: E402
from telco_rag.corpus import chunk_from_row, load_jsonl  # noqa: E402
from telco_rag.evaluate import evaluate, load_questions  # noqa: E402
from telco_rag.pack import approx_tokens, build_prompt, check_citations, pack, trim_to_relevant  # noqa: E402
from telco_rag.retrieve import Retriever  # noqa: E402
from telco_rag.specref import find_refs, normalise_spec, parse_release  # noqa: E402

FIX = ROOT / "tests" / "fixtures"


class SpecRefTests(unittest.TestCase):
    def test_3gpp_forms(self):
        for s in ("TS 23.501", "3GPP TS 23.501", "TS23.501", "ts 23.501", "see 23.501"):
            self.assertIn("3gpp:23.501", find_refs(s).specs, s)

    def test_itu_and_tmf(self):
        r = find_refs("Compare ITU-T Y.3172 with TMF630 and TMF 641")
        self.assertEqual(r.specs, {"itu:Y.3172", "tmf:TMF630", "tmf:TMF641"})

    def test_releases(self):
        self.assertEqual(find_refs("Rel-17 vs Release 18 and rel 16").releases, {16, 17, 18})

    def test_no_false_positive_numbers(self):
        self.assertFalse(find_refs("It costs 12.500 dollars and 99.999 percent uptime").specs)

    def test_parse_release_field_forms(self):
        self.assertEqual([parse_release(x) for x in (18, "18", "Rel-18", "V18.2.0", "18.2.0", None, "x")],
                         [18, 18, 18, 18, 18, None, None])

    def test_normalise(self):
        self.assertEqual(normalise_spec("3GPP TS 38.331"), "3gpp:38.331")
        self.assertIsNone(normalise_spec("random words"))


class TokenizerBm25Tests(unittest.TestCase):
    def test_keeps_spec_numbers_and_hyphen_terms(self):
        toks = tokenize("The 5G-NR AMF in 23.501 and N3IWF")
        self.assertIn("23.501", toks)
        self.assertIn("5g-nr", toks)
        self.assertIn("nr", toks)
        self.assertIn("n3iwf", toks)
        self.assertNotIn("the", toks)

    def test_bm25_ranks_matching_doc_first(self):
        bm = BM25([tokenize("amf registration"), tokenize("smf sessions"), tokenize("rrc setup")])
        s = bm.scores(tokenize("smf"))
        self.assertEqual(max(s, key=s.get), 1)
        self.assertEqual(bm.scores(tokenize("nothingmatches")), {})


class CorpusTests(unittest.TestCase):
    def test_load_fixture(self):
        chunks = load_jsonl(FIX / "chunks.jsonl")
        self.assertEqual(len(chunks), 9)
        self.assertEqual(chunks[0].spec, "3gpp:23.501")
        self.assertEqual(chunks[0].release, 17)
        self.assertEqual(chunks[0].citation(), "3GPP TS 23.501 Rel-17 §6.2.1")

    def test_field_mapping(self):
        c = chunk_from_row({"content": "x", "doc": "TS 38.331", "ver": "V17.1.0", "emb": [1, 0]}, 0,
                           {"text": "content", "spec": "doc", "release": "ver", "vector": "emb"})
        self.assertEqual((c.text, c.spec, c.release, c.vector, c.id), ("x", "3gpp:38.331", 17, [1.0, 0.0], "0"))


class RetrievalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.chunks = load_jsonl(FIX / "chunks.jsonl")
        cls.r = Retriever(cls.chunks)

    def test_release_targeting(self):
        top = self.r.search("In TS 23.501 Rel-17, what does the AMF support for slices?", k=3)
        self.assertEqual(top[0].chunk.id, "c1")
        top = self.r.search("In TS 23.501 Rel-18, what does the AMF support for slices?", k=3)
        self.assertIn(top[0].chunk.id, {"c2", "c9"})  # c9 is a duplicate page of c2

    def test_dedupe_removes_duplicate_page(self):
        ids = [h.chunk.id for h in self.r.search("TS 23.501 Rel-18 AMF slice admission control quota", k=5)]
        self.assertEqual(len({"c2", "c9"} & set(ids)), 1)  # one of the duplicate pair, never both

    def test_strict_filters_to_named_spec(self):
        hits = self.r.search("registration request AMF TS 23.502", k=5, strict=True)
        self.assertTrue(hits)
        self.assertTrue(all(h.chunk.spec == "3gpp:23.502" for h in hits))

    def test_no_refs_plain_bm25(self):
        hits = self.r.search("Which function allocates UE IP addresses?", k=1)
        self.assertEqual(hits[0].chunk.id, "c3")
        self.assertEqual(hits[0].why, "text")

    def test_dense_hook_is_fused(self):
        chunks = load_jsonl(FIX / "chunks.jsonl")
        for c in chunks:
            c.vector = [1.0, 0.0] if c.id == "c7" else [0.0, 1.0]
        r = Retriever(chunks, embedder=lambda q: [1.0, 0.0])
        ids = [h.chunk.id for h in r.search("unrelated wording about patching resources", k=3)]
        self.assertEqual(ids[0], "c7")

    def test_empty_query(self):
        self.assertEqual(self.r.search("", k=3), [])


class PackTests(unittest.TestCase):
    def test_budget_respected_and_labels(self):
        r = Retriever(load_jsonl(FIX / "chunks.jsonl"))
        hits = r.search("AMF registration TS 23.501", k=5)
        ctx, labels = pack(hits, "AMF registration", budget=80)
        self.assertLessEqual(approx_tokens(ctx), 80 + 60)  # first block always kept
        self.assertTrue(ctx.startswith("[S1] "))
        self.assertEqual(labels[0], "S1")

    def test_trim_keeps_relevant_sentence(self):
        text = "Alpha beta gamma. The SMF allocates IP addresses. Delta epsilon zeta. Eta theta iota."
        out = trim_to_relevant(text, "who allocates IP addresses", 8)
        self.assertIn("SMF allocates IP", out)
        self.assertNotIn("Eta theta", out)

    def test_prompt_with_options(self):
        p = build_prompt("Q?", "[S1] x", ["A", "B"])
        self.assertIn("1. A", p)
        self.assertIn("NOT IN SOURCES", p)

    def test_citation_check(self):
        self.assertTrue(check_citations("AMF does it [S1].", ["S1", "S2"])["ok"])
        self.assertFalse(check_citations("No cite.", ["S1"])["ok"])
        self.assertEqual(check_citations("x [S9]", ["S1"])["unknown"], ["S9"])
        self.assertTrue(check_citations("NOT IN SOURCES", ["S1"])["abstained"])


class EvalAndCliTests(unittest.TestCase):
    def test_fixture_eval_scores(self):
        r = Retriever(load_jsonl(FIX / "chunks.jsonl"))
        rep = evaluate(r, load_questions(FIX / "questions.jsonl"), k=3)
        self.assertEqual(rep["questions"], 6)
        self.assertEqual(rep["chunk_recall@3"], 1.0)
        self.assertEqual(rep["spec_top1"], 1.0)
        self.assertEqual(rep["spec_release_recall@3"], 1.0)
        self.assertGreater(rep["avg_context_tokens"], 0)

    def test_cli_eval_and_search(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            main(["eval", "--chunks", str(FIX / "chunks.jsonl"), "--questions", str(FIX / "questions.jsonl"), "--k", "3"])
        self.assertEqual(json.loads(buf.getvalue())["chunk_recall@3"], 1.0)
        buf = io.StringIO()
        with redirect_stdout(buf):
            main(["search", "--chunks", str(FIX / "chunks.jsonl"), "--q", "RRC setup 38.331 Rel-18", "--k", "2"])
        self.assertIn("c4", buf.getvalue().splitlines()[0])


if __name__ == "__main__":
    unittest.main()
