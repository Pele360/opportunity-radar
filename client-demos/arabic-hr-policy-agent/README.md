# Arabic HR-policy assistant (grounded RAG demo with an eval set)

A small, honest demo of an Arabic document assistant: employees ask in Saudi colloquial or formal Arabic,
the assistant answers only from the company's HR policy, cites the section, and hands the question to HR
when the policy does not cover it. Built by Pele360 as a sales asset for Arabic document-assistant work.

The policy in `hr_agent/data/policy.json` is a **made-up company**. A few figures follow common Saudi
Labour Law provisions, but nothing here is legal advice or any real company's policy.

## Run it (Python 3.10+, no packages, no API key)

```bash
python -m hr_agent.cli ask "أبي أشتغل من البيت، كم يوم بالأسبوع مسموح؟"
python -m hr_agent.cli eval                 # dev set, fails below the quality bar
python -m hr_agent.cli eval --set heldout   # questions never used for tuning
python -m unittest discover -s tests -v
```

## How it works

1. **Arabic normalisation** (`normalize.py`): hamza/alef forms, alef maqsura, ta marbuta, tashkeel,
   tatweel and Arabic-Indic digits are unified; a light stemmer strips one prefix and one suffix and
   restores ta marbuta before pronouns (إجازتي → إجازة), so "إجازتي" finds "الإجازة السنوية".
2. **Saudi colloquial query expansion**: a short, visible list maps everyday words to the policy's
   wording (الدوام → العمل, من البيت → المنزل, الأوفر تايم → العمل الإضافي, عيالي → الأبناء).
3. **BM25 retrieval** over policy sections.
4. **Abstention**: if less than 30% of the question's information (idf-weighted) is in the best
   section, it does not answer and routes to HR. Wrong-but-confident answers are the expensive failure
   in HR, so this is tuned to abstain rather than guess.
5. **Cited, copied answers**: the reply is the most relevant one or two sentences of the section,
   copied verbatim, plus `[المصدر: …]`. A test checks every sentence really is in the cited section.
   An LLM can rephrase on top of this; the eval set stays the gate before any change ships.

## Results (honest)

| Set | Questions | Top-1 section | Top-3 section | Key fact in answer | Out-of-scope refused | Confidently wrong |
|---|---|---|---|---|---|---|
| Dev (`eval.jsonl`, used to tune synonyms/stemmer) | 20 in scope + 4 out | 100% | 100% | 100% | 4/4 | 0 |
| Held-out (`heldout.jsonl`, written before looking, never tuned) | 10 in scope + 2 out | 60% | 100% | 60% | 2/2 | 1 |

What the held-out misses show: three questions were refused (safe, routed to HR) and one was answered
from the wrong section ("كيف أسجل حضوري؟" → remote work instead of working hours: both sections
contain الحضور, and the light stemmer does not match the verb أسجل with the policy's يسجل). A lexical
retriever also cannot know that "توفى أبوي" means the death of a parent (أحد الأصول). Next steps for a client build: Arabic embeddings
(hybrid BM25 + dense), an LLM re-ranker, and a larger held-out set written by the client's HR team.
The point of the eval set is that each of those changes is measured, not guessed.

## Files

- `hr_agent/normalize.py`: normalisation, stemming, colloquial expansion
- `hr_agent/agent.py`: retrieval, abstention, cited answers, evaluation
- `hr_agent/cli.py`: `ask` and `eval`
- `hr_agent/data/`: sample policy (14 sections), dev eval (24), held-out eval (12)
- `tests/test_agent.py`: 11 tests (normalisation, grounding, abstention, quality bar, data validity)
