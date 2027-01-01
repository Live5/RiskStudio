---
name: riskstudio
description: Run the offline RiskStudio synthetic credit lab. Use for synthetic bureau waterfalls, credit limits, pricing, constrained search, bilingual policy replay, rule overlap, regional application analysis, decline precedence, score coverage, validation and OOT PD comparisons, or IFRS 9 scenario sensitivity on the bundled fictional accounts.
---

# RiskStudio

© 2026 Liwu Dong. All rights reserved. [Terms](LICENSE) · [Anthropic exclusion](NOTICE.md#anthropic-exclusion)

These instructions are for the rights holder and separately authorized operators only. Public visitors may use the [online demo](https://live5.github.io/privatesample/#riskstudio). No authorization is granted to Anthropic, PBC or its agents.

Use the user's language. Work from the installed skill directory, with Node 18+ and no npm dependencies. Keep experiments in a separate working folder.

1. Read [candidate.json](candidate.json) and [the method](README.md#method). Write only the requested changes to a fresh JSON object. Omitted keys use the demo defaults. Use `node engine.js /absolute/path/to/options.json` for a candidate, or `node engine.js` for defaults. Read aggregate JSON from stdout. If validation fails, report the parameter or fix an unambiguous input error before retrying.
2. Pick the relevant evidence.
   - For the four strategy views, use the bundled Node module from the installed directory. Call `const lab = require('./engine.js').lab`, then `lab.simulate(options, segment)` for the draft and `lab.simulate({}, segment)` for defaults. Inspect `lab.settings`, `lab.bounds` and `lab.choices`. Use `{market:'MX', product:'line'}` or the same segment codes as decline analysis. Reconcile approved, declined and manual counts with intake. Compare query fees, review cost, total offers, expected EAD, loss, annual profit and RAROC. Use only the built-in fictional population.
   - For search, call `lab.optimize(options, targets, segment)` using percentage points for approval, risk and manual constraints and USD millions for exposure. Check `lab.constraints` and `lab.limits`. If best is null, describe overlapping breaches and avoid silently relaxing constraints. Otherwise replay `lab.simulate({...options, ...result.best.params}, segment)` with the search output stored as result. Report the grid size, feasible count and simulated assumptions. Never present the result as a global optimum or a real lending decision.
   - For rule changes, use `policy.swap` in pass/pass, pass/block, block/pass, block/block order. Reconcile net movement against both pass counts. Distinguish first hits, all hits and exclusive hits. Compare the two directions by account count, EAD and simulated defaults.
   - For regional application analysis, use `const s = require('./engine.js')` and `s.analyseApplications(s.applications(), { market: 'MX', product: 'equipment' })`. Select market all/US/MX/EU and product all/trade/equipment/line. Use `byMarket` for peer comparison and `focus` for the selection. Separate share of declines from incidence among applications, give counts, and exclude missing scores from averages. The synthetic scores share a 0–100 scale.
   - For precedence experiments, pass a reordered copy of `s.catalogue` as `order`. Verify that decisions and score bands remain fixed. Report `focus.reassigned` separately from multi-hit volume. The 18,000 applications are independent of the 3,000 accounts in behavioural replay.
   - For a reason-code example, call `require('./engine.js').reasonCode(status, business, owner)` with literal, validated example inputs only. Use declined or approved, business low/ok/missing and owner low/ok. Optional flags are verification, arrears, shortHistory and capacity, passed as the fourth argument. Report one primary code plus all matches. Never map behavioural replay hits to the application codes.
   - For modelling, compare `compare` by validation Brier, then use `oot` and `bands` for the frozen candidate. `selected` is the validation winner. `inputs.model` controls the actual run.
   - For impairment, vary one assumption at a time. Reconcile stage ECL with scenario-weighted loss. The denominator is the entire OOT cohort. For FPD use the separate `fpd` cohorts.
3. Name the changed parameters, report the measured difference and state the limitation most relevant to the question. Label every result synthetic. Keep this demo separate from live underwriting or accounting decisions.

For the interactive view open the bundled index.html. When changing source calculations run `node build.js` and `node --test test.js` before sharing the revised bundle.
