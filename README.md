# RiskStudio · v0.3

**Explore how application mix, score coverage and reason priority shape decline rates.**

[Download RiskStudio](https://github.com/Live5/RiskStudio/archive/refs/heads/main.zip) · [Agent instructions](SKILL.md) · [Account policy settings](candidate.json)

Unzip and open **index.html**. No server, installation or sign-in is required. The bilingual dashboard runs locally. All applications, scores and decisions are simulated.

下载解压后双击 **index.html**，首页直接显示地区拒绝率和原因热力图。切换「企业赊销」「设备融资」「循环授信」，点击任意色块，查看该地区这一主因的笔数、占比、交叉命中和评分。右上角可切换中英文或重置。所有数字均来自虚构样本。

## Read the dashboard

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
| Policy replay | Approval curve at 39 cutoffs, swap groups, amounts and observed outcomes |
| Rule analysis | Ordered rules, first and exclusive hits, pairwise overlaps, individual synthetic paths |
| Decline analysis | Market heatmap, eight reason groups, priority simulation and score distributions |
| Feature bins | Fixed intervals, bad rates, WOE, IV and PSI |
| PD models | Compare raw, compact and WOE logistic regressions on a validation cohort and review OOT calibration by quintile |
| FPD attribution | Separate example with two mature cohorts. FPD7 rises from 2% to 3%. The February rate at January weights is 2.2%. |
| IFRS 9 scenarios | Two illustrative stages, lifetime PD paths and discounted loss across three scenarios |

Application decisions and behavioural replay use independent populations. Changes to the 3,000-account policy have no effect on the 18,000 applications.

## Edit and reproduce

Optional CLI and tests require Node.js 18 or later. No npm install is needed.

```bash
node engine.js candidate.json
node --test test.js
```

Edit **candidate.json** for CLI experiments. A partial JSON object also works. For example, `{"model":"woe","off":["util"],"pd":14,"down":50}` selects the WOE model, removes the utilisation rule and changes two thresholds. The interactive page starts from engine defaults and does not fetch this file.

| Parameter | Base | Candidate default | Range or choices |
| --- | --- | --- | --- |
| model | full | full | full, compact, woe |
| dpd | 30 | 35 | 5–60 days, step 5 |
| miss | 3 | 3 | 1–5 missed payments |
| util | 95 | 92 | 50–100 percent |
| pd | 12 | 16 | 2–40 percent |
| order / off | dpd, miss, util, pd / none | same | ordered permutation / disabled IDs |
| down | — | 20 | 0–80 percent, step 5 |
| lgd | — | 45 | 10–90 percent, step 5 |
| ratio | — | 2 | 1.5–4, step 0.25 |

For permanent edits change **engine.js**, then run `node build.js` and `node --test test.js`. The build replaces only the marked engine block inside index.html. Edit styles and view functions directly in **index.html**. No build is needed for view-only changes.

- Business logic lives in `rules`, `baseline`, `defaults`, `hits` and `replay`. A hit means greater than or equal to the cutoff. Any enabled hit blocks the case. The earliest hit owns the reason.
- For the application dashboard, edit `applications`, `thresholds` and `reasonRules` in engine.js. The three views in index.html are `marketComparisons`, `precedenceView` and `scoreView`.
- To modify models, start with `features`, `profile`, `fit` and `prepare`. For stage assumptions see `curve` and `impair`.
- To use as a Codex skill, place the repository contents in a skill directory named `riskstudio` and start a fresh session. Try `$riskstudio 比较关闭使用率规则前后的独立命中与违约敞口。` The browser has no autonomous agent or remote LLM.

## Method

- Three independent synthetic snapshots represent December 2022 development (6,000), January 2024 validation (2,500) and February 2025 OOT (3,000). This version spaces the labels more than 12 months apart. It preserves the original development and OOT seeds and adds a validation seed. Full-model OOT has 173 simulated 90+ DPD events within 12 months, AUC 0.7501, KS 0.3841 and O/E 1.0763.
- All models fit on development only. Compact uses current DPD and utilisation. Full adds missed payments and score decline. WOE transforms all four using development good/bad shares with 0.5 smoothing per bin. PSI compares development and OOT frequencies using the same bins. The lowest validation Brier score gets a check mark. Manual model selection controls the candidate. Repeated tuning on OOT requires a fresh holdout.
- The portfolio for impairment includes every OOT account, regardless of simulated policy. The illustrative origination comparison uses a matching three-year horizon. Stage 2 applies above 30 DPD or at the chosen lifetime PD multiple. Flat annual conditional PD uses scenario odds multipliers of 0.75, 1 and 1.8. Upside weight is 20%, base is the residual. Marginal PD equals survival to the start of the year times conditional PD. EAD and LGD are constant. Discounting uses 5% annually. Stage 1 covers year-one events and Stage 2 includes all three years. No Stage 3, prepayments or qualitative overrides.
- FPD7 uses separate aggregate cohorts with full observation through day seven. Applying new rates to old shares assigns the interaction term to the mix effect.
