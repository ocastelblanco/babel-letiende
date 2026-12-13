# Babel assistant: an AI book recommender

> **Status (12/12/2026):** **Melquíades has been live in production and open to the public since 02/12/2026** (Le Tiende approved the Law 1581 privacy notice). It runs prompt **v9**, which tells apart a book *in* a genre from a book *about* the genre, on a Gemini model. Phases 0 to 9 are done: the build, evaluation with a gate, safe operation, the admin panel, manual review of real answers, and a comparison with four Azure models and another Gemini version, none of which beat Gemini. Phase 10 (packaging) was finished on 12/12/2026: the subproject is complete and in maintenance. Detailed progress lives in [`PLAN.md`](PLAN.md) and the [logbook](bitacora/README.md) (both in Spanish). Spanish version: [`README.md`](README.md).

A conversational assistant for the public catalog of **Babel**, the inventory app of the bookshop at the cultural center **Le Tiende** (Bogotá, Colombia). A visitor writes what they are looking for in plain language:

> "What book should I give my teenage son, who likes manga and Harry Potter-style stories?"

and the assistant answers with 3 to 5 books **that are actually on the shelf**, explains each pick from its synopsis, gives the price and the physical location, and says "I have nothing like that" when nothing fits.

More than the feature itself, the goal of this subproject is to **show with measurable evidence** the whole cycle of prompt and agent engineering: knowledge sources, retrieval, tool calling, evaluation and regression, prompt versioning, operating metrics, security, privacy and switching the model provider.

---

## Where we are

| Phase | What it is | Status |
|---|---|---|
| 0 | Documentation and use-case sheet | Done (16/11) |
| 1 | Synopses, language and inventory data (2,541 books, 86.6 % with a useful synopsis) | Done (17 to 19/11) |
| 2 and 3 | Embeddings index, assistant with hybrid search, tools and validator | Done (17 to 19/11) |
| 4 | Evaluation suite: 67 cases, runner, baseline, gate and policy comparison | Done (19/11 to 07/12) |
| 5 | Prompt iteration (v6 measured and not adopted; v7 to v9 in later phases) | Done (20/11) |
| `T-0051` | Author data: 1,444 authors in `babel-autores`, editing in the Edit screen, filters by gender, region and country, prompt **v7** (v8 dropped the age filter, 02/12) | Done (01 and 02/12) |
| 6 | Safe operation: masked logging, spend and rate caps, retries, fidelity validator, OWASP review | Done (21 to 24/11) |
| 7 | Chat in the catalog (`staff` or `public` access, rating, notice) | Done. **In production as `public` since 02/12/2026** |
| 8 | "Melquíades" panel (`/admin/melquiades`), switch, manual review queue and analysis of real answers; prompt **v9** | **Done (02 to 07/12); v9 live since 07/12** |
| 9 | Model switch and comparison with Azure | **Done (12/12/2026)**: `ProveedorAzure`, the suite against four models and a Gemini version drill ([logbook 11](bitacora/11-comparacion-azure.md), [procedure](fichas/procedimiento-cambio-modelo.md)); cost per conversation remains |
| 10 | Packaging: final README with figures, English version, guide for the bookshop | **Done (12/12/2026)**: v9 baseline, effort log, final report, this README and the [bookshop guide](fichas/guia-para-la-libreria.md) (`T-0100a` to `T-0100e`, see [`PLAN.md`](PLAN.md)) |

## Measured figures

Every figure links to the evidence behind it. What could not be measured is in the last row of the table and in [logbook 12 §3](bitacora/12-empaque-y-cierre.md).

| What | Figure | Evidence |
|---|---|---|
| Inventory with a useful synopsis | 2,541 books, 86.6 % with a synopsis | [Logbook 01](bitacora/01-datos-sinopsis.md) |
| Evaluation suite | 67 cases × 3 repetitions = 201 runs per pass | [`evals/`](evals/README.md), [logbook 06](bitacora/06-evaluacion.md) |
| Current prompt (v9), gate baseline | **95.9 %** pass rate against 91.1 % for v5; 0 invented books, 0 sold-out books recommended, 0 injections | [`evals/linea-base.json`](evals/linea-base.json), [logbook 10](bitacora/10-revision-manual-y-v9.md) |
| Manual review in production | 46 answers reviewed one by one: 43 good, 3 bad, 0 invented | [Logbook 10](bitacora/10-revision-manual-y-v9.md) |
| Real use since going public | 24 answers from 7 visitors (up to 11/12), median 3.4 s, about US$0.0026 per answer | Records table read on 12/12, [logbook 12](bitacora/12-empaque-y-cierre.md) |
| Other models (same suite, v9) | Gemini 3.1 Flash-Lite 95.4 %; Grok 4.1 Fast 95.8 %; Mistral-Large-3 93.0 %; DeepSeek-V4-Flash 89.2 % (fails the restrictions gate); gpt-5.4-nano 87.5 %. None beat Gemini 3.5 Flash-Lite (95.9 %, 1.3 s) | [Logbook 11](bitacora/11-comparacion-azure.md), [switch procedure](fichas/procedimiento-cambio-modelo.md) |
| Security (OWASP, 07 to 11/12) | 72 checks pass, 13 do not apply, 0 fail | Summary in [`../docs/TODO.md`](../docs/TODO.md); the full report is not published |
| Backend tests | 1,238 tests pass | [`../docs/MEMORY.md`](../docs/MEMORY.md) |
| Build cost | US$355.83 at list price (a shadow price: fixed-rate plan, marginal cost 0); 57 measured events; 4.7 h of active agent time | [Effort report](metrics/reports/2026-11-16-a-2026-12-12.md), [logbook 12](bitacora/12-empaque-y-cierre.md) |
| Real spend outside the subscription | Gemini COP$25,200 since November (evaluation and operation together); Azure US$3.77 (four models) | [Logbook 12 §1](bitacora/12-empaque-y-cierre.md) |
| **Cannot be claimed** | An error rate in production (46 answers, mostly from staff); Azure cost per conversation; the full build cost (the log is a floor) | [Logbook 12 §3](bitacora/12-empaque-y-cierre.md) |

**What comes next:** watching the first public week and repeating the analysis once there are about 100 answers weighted toward the public; and, in the backlog, Azure cost per conversation and Azure embeddings, forcing any request by country, gender or region through `buscar_libros`, and an age range taken from publishers ([sheet](fichas/clasificacion-por-edad.md)).

---

## What each part shows

| Capability | Where it is built | Evidence |
|---|---|---|
| Knowledge sources: structure, loading and querying | Phase 1: inventory enriched with synopses, categories, language and page counts; `T-0051`, author data (Wikidata with human review) | Loading process, coverage report by language and source; [author data plan](fichas/datos-de-autores.md) with its coverage probe |
| Retrieval (hybrid RAG) | Phase 2: embeddings index plus structured filters | Index, recall@k measured on the suite |
| Assistant with answer limits | Phases 2 and 7: it only proposes books from the inventory and knows how to say "I have nothing like that" | Demo in the public catalog, code |
| Tool calling | Phase 3: stock, price, shelf and policies, live and read-only | Tool code and test cases |
| Functional and regression tests for agents | Phase 4: a 67-case suite with a gate that blocks anything that gets worse | `evals/`, results table by version |
| Versioning and optimizing prompts | Phase 5: prompts in git with a version, a reason and the run that justifies it | `prompts/` with history and sheets |
| Responsible use, privacy and security | Phase 6: caps, logging without personal data, direct and indirect injection | [Risks and controls sheet](fichas/riesgos-y-controles.md), security cases |
| Performance and consumption metrics | Phase 8: answers panel, ratings, cost and latency, and manual review for invented books | Panel at `/admin/melquiades` and the [analysis of the 46 reviewed answers](bitacora/10-revision-manual-y-v9.md) |
| Model switch and Azure | Phase 9: the same suite against another Gemini model and models hosted on Azure | Comparison table and procedure |
| Communicating the use case and training | Phases 0 and 10 | [Use-case sheet](fichas/caso-de-uso.md) (written before building) and the bookshop guide |

---

## Architecture

```mermaid
flowchart LR
  V[Public catalog visitor] --> C[ChatAsistenteComponent<br/>Angular, client only]
  C -->|POST /api/asistente| L[Lambda asistente]
  L --> G{Switch<br/>per-visitor cap<br/>daily spend cap}
  G --> P[Fixed context<br/>Bogotá date + bookshop policies] --> M[LLM with tool calling<br/>Gemini · Azure via ProveedorLlm]
  M --> T1[buscar_libros<br/>filters + cosine similarity]
  M --> T2[consultar_disponibilidad<br/>price, stock, shelf]
  T1 --> S3[(Embeddings index<br/>vectors + price, language, authorship, regions and countries)]
  T2 --> D[(babel-libros and babel-autores<br/>read-only, allowed fields)]
  M --> VAL[Deterministic validator<br/>every bookId exists and is available]
  VAL --> C
  L --> R[(babel-asistente-registros<br/>no personal data, with TTL)]
```

Key decisions (details in ADR-013 to ADR-019 in [`../docs/MEMORY.md`](../docs/MEMORY.md) §3, in Spanish):

- **No managed vector database.** About 3,000 books fit in a file of a few MB that the Lambda compares in memory. Cost close to zero (ADR-013).
- **The model is never the source of truth for the inventory.** Tools return only public fields, and a validator drops any book that does not exist or is sold out before answering. The card the visitor sees is drawn from Babel data, not from model text (ADR-014).
- **Swappable model provider** behind a `ProveedorLlm` interface (ADR-015).
- **Evaluation before every change** of prompt or model, against a frozen copy of the inventory (ADR-017). The gate blocks anything that gets worse.
- **Author data comes from a verified source, never from the name** (ADR-019): Wikidata with human review, fixable from the Edit screen. The index filters by gender, region and country *before* comparing similarity, and the server drops any recommendation that does not meet the filter the model used. No data, no claim.

---

## Folder layout

```
asistente-ia/
  README.md                  Spanish version (README.en.md is this file)
  PLAN.md                    phases, done criteria and status
  fichas/
    caso-de-uso.md           problem, users, data, indicators, risks, escalation (before building)
    riesgos-y-controles.md   OWASP Top 10 for LLMs applied to this assistant
    datos-de-autores.md      author data plan (T-0051)
    guia-para-la-libreria.md  one page for the bookseller: what it does, how to switch it off, who to escalate to
    procedimiento-cambio-modelo.md  how to switch model or version with evidence
    clasificacion-por-edad.md  "age classification" field removed (02/12/2026): what was found and conditions to resume the age range
  bitacora/
    README.md                index, glossary and capability → evidence map
    00-planeacion.md ...     one entry per phase: technologies, decisions, figures, what failed
    estudio.md               study route (evaluation, Azure/AI-900, NIST AI RMF, Law 1581)
  metrics/
    events/                  effort log (JSONL, ai-effort-tracking)
    reports/                 effort and cost reports per milestone
  prompts/                   prompts v1 to v9 + CHANGELOG (v9 live since 07/12/2026)
  evals/                     67 cases, baseline, aggregated summaries and comparisons (raw results and frozen copy are kept out of git)
  conocimiento/              bookshop policies and `regiones.json` (M49 regions)
  datos/                     author proposals and review (kept out of git)
  scripts/                   eval runner and gate, inventory freezing, author review, `preguntar.mjs`
```

Production code lives where the Babel convention puts it (`server/api/...`, `src/app/features/...`). The map of which piece shows which capability is in [`bitacora/README.md`](bitacora/README.md). The logbook, plan and sheets are written in Spanish.

---

## Effort log

Every work session is logged with the `ai-effort-tracking` skill: human time vs. agent time, review toll, tokens and cost, measured from the transcript and hooks (never declared from memory). This subproject's events are in [`metrics/events/`](metrics/events/) (`project_id: babel-asistente-ia`) and the per-milestone reports in [`metrics/reports/`](metrics/reports/). The shared instrument (configuration, prices, hook status) sits in `../metrics/` because the hooks look for it at the repository root.

Babel also keeps a general log in `../tracking-detail.csv` (CLAUDE.md §8); each task of this subproject appears in both.

---

## What is not published

The repository is public. **No** synopses (publisher text obtained through Google Books and bookshop sites), frozen inventory copies, raw evaluation results or any Le Tiende sales, cost or customer data are uploaded. Only code, test cases and aggregated tables go to git. See `.gitignore`.
