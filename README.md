# RiskStudio · v0.5

**Compare bureau routing, credit limits and risk-based prices across three simulated markets.**

[**Open the live demo ↗**](https://live5.github.io/privatesample/#riskstudio) · [Online demo terms](LICENSE) · [Notices](NOTICE.md)

**© 2026 Liwu Dong. All rights reserved.** Visitors may interact with the hosted demo only. All applications, scores and decisions are simulated.

> **Anthropic exclusion**
> Anthropic, PBC, its affiliates and parties acting on their behalf are expressly excluded. No permission is granted to supply these materials to Anthropic, including through Claude. See [sections 3–5](LICENSE) for the full scope and existing rights.

## Strategy lab · v0.4 and v0.5

The four linked views run locally in the browser on 18,000 fictional B2B applications. Change the market and product once to carry the segment through all four views. Reset restores the demo defaults. The original decline analysis and the behavioural replay remain separate.

### v0.4 · Decision waterfall and credit limits

1. **Decision waterfall** stops applications with V10 or H20. Compare A first with B first. A missing or borderline business score routes to the other source. After both checks the available scores are averaged. If both are missing, select manual review, decline or an owner check. An owner check resolves the remaining grey area or sends the case to review. At each scored step the upper bound passes and values below the lower bound decline. Every query incurs its displayed cost, including missing files.
2. **Credit limits** compares a score formula, a share of annual sales, a monthly free cash flow multiple and the lowest of those three. The score formula starts at $4,000 and adds $850 per point above 35. All offers are capped and rounded down to $100. Only automatic approvals get offers. Manual cases incur review costs without assumed approvals.

With all markets and products selected, the default waterfall assigns 11,718 approvals, 5,132 declines and 1,150 reviews. Changing the double-missing rule to decline moves 429 cases from review to decline.

### v0.5 · Risk-based pricing and strategy optimizer

- **Risk-based pricing** compares flat and tiered offers. APR is cost of funds plus spread. Tiered rates add 0, 2 or 5 percentage points for simulated 12-month PD below 2%, from 2% to below 5%, or at least 5%. Acceptance starts at 80% for a 12% APR and falls by the selected sensitivity per extra percentage point of APR, bounded between 10% and 98%.
- Expected EAD sums each limit × acceptance × utilisation. Annual profit equals interest less funding, expected loss (PD × LGD × expected EAD per offer), $55 per expected booking, query fees and manual costs. RAROC divides profit by allocated capital. Prices, PD, revenue, costs, demand and the second bureau are synthetic assumptions. These are illustrative USD scenarios, with no live bureau integration or observed market forecasts.
- **Strategy optimizer** compares 360 combinations by default. It tests both bureau orders, five business cutoffs, three owner cutoffs, four caps and three spreads. Any current value outside that grid is included along its axis. Other parameters stay fixed. Minimum approval, maximum unweighted approved PD, maximum review rate and maximum expected EAD determine feasibility. The frontier shows feasible policies with no alternative that increases profit or reduces loss without worsening the other measure. The best result is limited to this grid and these assumptions.
- **Apply** copies the selected policy into the linked views for this session. If no policy qualifies, review the counts of overlapping violations. Changing a filter, policy input or constraint clears prior search results.


## Decline analysis

| Simulated portfolio | Applications | Declines | Decline rate | Mean business score | Mean owner score |
| --- | ---: | ---: | ---: | ---: | ---: |
| United States | 7,200 | 1,890 | 26.25% | 68.7 | 63.6 |
| Mexico | 4,800 | 1,870 | 38.96% | 64.0 | 61.2 |
| Europe | 6,000 | 1,760 | 29.33% | 67.8 | 63.3 |

- **Markets** compares three regions across six simulated months. The product filter applies to all markets. Selecting a market focuses the detail panel, priority counts and score histogram while retaining all three markets for comparison.
- **Decline precedence** assigns one primary reason per decline. Move B03 above B02 and check how many cases change primary code. Decisions and total declines stay fixed. Use the single-case panel to inspect overlapping signals.
- **Score distribution** compares approvals and declines on a common fictional scale from 0 to 100. Higher values indicate stronger credit. Missing scores are counted separately and excluded from averages. The charts do not use local bureau scales or real market statistics.

## How to interpret a heatmap cell

Select Mexico and B01 with all products selected. Of 4,800 applications, 1,870 were declined. A missing business file was the primary reason on 333 cases. That is **17.81% of declines** and **6.94% of applications**. There were 385 total hits. Another reason took precedence on the other 52 applications.

| Priority | Code | Group | Signal |
| ---: | --- | --- | --- |
| 1 | V10 | Verification | Business details could not be reconciled |
| 2 | H20 | Payment history | Unresolved arrears |
| 3 | T30 | Operating history | Insufficient trading history |
| 4 | B01 | Coverage | Business score unavailable |
| 5 | B02 | Joint credit | Both scores below their cutoffs |
| 6 | B03 | Business credit | Business score below 48 |
| 7 | B04 | Owner credit | Owner score below 42 |
| 8 | C40 | Capacity | Cash flow insufficient for the request |

The sample has 18,000 applications, 5,520 declines and 1,100 declines with multiple codes. The same illustrative cutoffs apply across all markets. Product and market settings change the simulated mix of inputs. Each reason can count once per application in all hits. A sole hit has no competing code. The sum of primary counts equals the number of declines.

## Account policy replay

The base passes 2,079 of 3,000 accounts. The candidate passes 2,047. The 32-account net change hides two distinct groups.

| Base → Candidate | Accounts | Defaults | Exposure (USD) |
| --- | ---: | ---: | ---: |
| Pass → Pass | 2,000 | 62 | 27,419,392 |
| Pass → Decline | 79 | 6 | 1,004,488 |
| Decline → Pass | 47 | 1 | 663,959 |
| Decline → Decline | 874 | 104 | 11,871,074 |

Move the PD rule to the top of the list. The primary reason counts change while the migration table stays fixed. Disable the PD rule to see which cases it alone blocked. Re-enable it, then move the PD threshold on the overview chart. The two axes show the PD cutoff and the resulting approval rate.

The simulator has a synthetic label for every record. Outcomes of actual rejected applicants are usually unknown. Defaulted exposure is not a measure of loss prevented.

## Workspaces

| View | What to inspect |
| --- | --- |
| Decision waterfall | Query order, missing files, automatic decisions and review costs |
| Credit limits | Four sizing methods, utilisation and exposure |
| Risk-based pricing | Tiered and flat APR, acceptance, loss and profitability |
| Strategy optimizer | Constrained policy grid, efficient frontier and replay |
| Policy replay | Approval curve at 39 cutoffs, swap groups, amounts and observed outcomes |
| Rule analysis | Ordered rules, first and exclusive hits, pairwise overlaps, individual synthetic paths |
| Decline analysis | Market heatmap, eight reason groups, priority simulation and score distributions |
| Feature bins | Fixed intervals, bad rates, WOE, IV and PSI |
| PD models | Compare raw, compact and WOE logistic regressions on a validation cohort and review OOT calibration by quintile |
| FPD attribution | Separate example with two mature cohorts. FPD7 rises from 2% to 3%. The February rate at January weights is 2.2%. |
| IFRS 9 scenarios | Two illustrative stages, lifetime PD paths and discounted loss across three scenarios |

Application decisions and behavioural replay use independent populations. Changes to the 3,000-account policy have no effect on the 18,000 applications.

## Access and reuse

This repository is publicly visible with all source rights reserved. No open-source license is granted. Reuse, redistribution, automated collection and AI training require separate written permission, subject to independent rights under applicable law and GitHub's terms.

## Method

- Three independent synthetic snapshots represent December 2022 development (6,000), January 2024 validation (2,500) and February 2025 OOT (3,000). This version spaces the labels more than 12 months apart. It preserves the original development and OOT seeds and adds a validation seed. Full-model OOT has 173 simulated 90+ DPD events within 12 months, AUC 0.7501, KS 0.3841 and O/E 1.0763.
- All models fit on development only. Compact uses current DPD and utilisation. Full adds missed payments and score decline. WOE transforms all four using development good/bad shares with 0.5 smoothing per bin. PSI compares development and OOT frequencies using the same bins. The lowest validation Brier score gets a check mark. Manual model selection controls the candidate. Repeated tuning on OOT requires a fresh holdout.
- The portfolio for impairment includes every OOT account, regardless of simulated policy. The illustrative origination comparison uses a matching three-year horizon. Stage 2 applies above 30 DPD or at the chosen lifetime PD multiple. Flat annual conditional PD uses scenario odds multipliers of 0.75, 1 and 1.8. Upside weight is 20%, base is the residual. Marginal PD equals survival to the start of the year times conditional PD. EAD and LGD are constant. Discounting uses 5% annually. Stage 1 covers year-one events and Stage 2 includes all three years. No Stage 3, prepayments or qualitative overrides.
- FPD7 uses separate aggregate cohorts with full observation through day seven. Applying new rates to old shares assigns the interaction term to the mix effect.
