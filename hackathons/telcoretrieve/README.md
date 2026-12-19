# TelcoRetrieve: spec-aware retrieval (prototype)

For the ITU AI for Good / Zindi **TelcoRetrieve Challenge** (RAG over 3GPP, ITU-T and TM Forum
standards; scored on answer accuracy **and** token efficiency). Prize pool listed on Zindi as
EUR 20,000; ITU's event page says EUR 25,000. Zindi page: https://zindi.world/competitions/telcoretrieve-challenge-unlocking-telco-knowledge
(join by 6 Jan 2027, close 13 Jan 2027, per our list; re-check on the Zindi page after joining).

**Status: retriever stage built and tested on a small synthetic corpus.** The official chunks, question set
and baseline pipeline are only downloadable after joining, so nothing here has been scored on real data yet.

## Why it should help
The task is graded on getting the passage from the right **specification and release**. Generic RAG treats
"TS 23.501 Rel-17" as noise. This toolkit:

1. **Telecom-aware tokenizer**: keeps `23.501`, `5G-NR`, `N3IWF` as tokens (and indexes hyphen parts).
2. **Spec/release extraction** from the question (3GPP TS/TR, ITU-T recs, TMF/IG/GB docs, Rel-N / Release N / V18.x).
3. **Hybrid retrieval**: BM25 + optional dense vectors (the official chunks come pre-vectorised; pass a query
   embedder) fused by reciprocal rank fusion.
4. **Spec/release prior**: boost (default) or `--strict` filter to chunks from the named spec+release.
5. **Duplicate-page removal** so the budget is not spent twice.
6. **Token-budget packing**: trims each chunk to the sentences that overlap the question, stops at the budget.
7. **Citation-forced prompt** + checker: every claim must cite `[S1]`…; answers citing unknown sources are flagged;
   "NOT IN SOURCES" abstention supported.
8. **Offline evaluator**: chunk recall@k, spec recall@k, spec top-1, spec+release recall@k, average context tokens.

No dependencies (standard-library Python 3.10+).

## Run
```bash
cd hackathons/telcoretrieve
python -m unittest discover -s tests -v
python -m telco_rag.cli eval   --chunks tests/fixtures/chunks.jsonl --questions tests/fixtures/questions.jsonl --k 3
python -m telco_rag.cli search --chunks tests/fixtures/chunks.jsonl --q "In TS 23.501 Rel-18, what does the AMF support?"
python -m telco_rag.cli prompt --chunks tests/fixtures/chunks.jsonl --q "Which message completes RRC setup in 38.331?"
```
On the official data, map the field names once: `--fields '{"text": "<text col>", "spec": "<doc col>", "release": "<version col>", "vector": "<embedding col>"}'`.

## Next steps once the owner has joined (agent can do these in a run)
1. Export the official TelcoRetrieve-Chunks to JSONL (or point the loader at the provided file) and the public questions.
2. Run `eval` to compare: BM25 only, +spec prior, +strict, +dense; pick the best on the public set.
3. Plug `Retriever.search` + `pack` into the official baseline pipeline as its retrieval/context step; keep the
   organiser's generator model (open model rules apply) and measure accuracy + tokens with their scorer.

The fixtures in `tests/fixtures/` are short paraphrased sample texts written for tests, not copies of the standards.
