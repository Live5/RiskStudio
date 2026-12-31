# RiskStudio · v0.2

**Credit risk analysis, policy replay and PD modelling in one offline workbook.**  
**信贷风控工作台** · 策略回测、规则交叉、拒绝原因、特征分箱、PD 建模、首逾归因和 IFRS 9 情景分析。

[Download the project](https://github.com/Live5/RiskStudio/archive/refs/heads/main.zip) · [Agent instructions](SKILL.md) · [Editable parameters](candidate.json)

Unzip and open **index.html** in a modern browser. No server, package install, API key or network connection is needed. Switch between English and 中文 at the top. Changes recalculate on release. Export the full run to JSON or the review tables to CSV.

下载后解压，双击 **index.html**。在「规则分析」切换规则、调整顺序和阈值，返回「策略回测」看新增放行与新增拦截。右上角可以重置、切换语言和导出。示例使用虚构账户，不含客户数据。页面直接使用内置样本，暂不支持导入真实贷款明细。

## A first experiment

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
| Decline codes | Four independent, fictional application reasons. Missing business file B01, both scores low B02, business low B03 and personal low B04. Approved cases have no reason. |
| Feature bins | Fixed intervals, bad rates, WOE, IV and PSI |
| PD models | Compare raw, compact and WOE logistic regressions on a validation cohort and review OOT calibration by quintile |
| FPD attribution | Separate example with two mature cohorts. FPD7 rises from 2% to 3%. The February rate at January weights is 2.2%. |
| IFRS 9 scenarios | Two illustrative stages, lifetime PD paths and discounted loss across three scenarios |

The four reason examples describe an existing application outcome. They do not drive the behavioural policy or the PD features. Dual low scores retain both component hits but count once under B02. No external rulebook is included.

## Edit and reproduce

Optional CLI and tests require Node.js 18 or later. No npm install is needed.

```bash
node engine.js candidate.json > run.json
node --test test.js
```

Edit **candidate.json** for CLI experiments. A partial JSON object also works. For example, `{"model":"woe","off":["util"],"pd":14,"down":50}` selects the WOE model, removes the utilisation rule and changes two thresholds. Use the JSON export's `inputs` object to replay a browser run. The interactive page starts from engine defaults and does not fetch this file.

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
- Application examples use `reasonCode` in engine.js and `codes` in index.html. These are independent of the account policy.
- To modify models, start with `features`, `profile`, `fit` and `prepare`. For stage assumptions see `curve` and `impair`.
- To use as a Codex skill, place the repository contents in a skill directory named `riskstudio` and start a fresh session. Try `$riskstudio 比较关闭使用率规则前后的独立命中与违约敞口。` The browser has no autonomous agent or remote LLM.

## Method

- Three independent synthetic snapshots represent December 2022 development (6,000), January 2024 validation (2,500) and February 2025 OOT (3,000). This version spaces the labels more than 12 months apart. It preserves the original development and OOT seeds and adds a validation seed. Full-model OOT has 173 simulated 90+ DPD events within 12 months, AUC 0.7501, KS 0.3841 and O/E 1.0763.
- All models fit on development only. Compact uses current DPD and utilisation. Full adds missed payments and score decline. WOE transforms all four using development good/bad shares with 0.5 smoothing per bin. PSI compares development and OOT frequencies using the same bins. The lowest validation Brier score gets a check mark. Manual model selection controls the candidate. Repeated tuning on OOT requires a fresh holdout.
- The portfolio for impairment includes every OOT account, regardless of simulated policy. The illustrative origination comparison uses a matching three-year horizon. Stage 2 applies above 30 DPD or at the chosen lifetime PD multiple. Flat annual conditional PD uses scenario odds multipliers of 0.75, 1 and 1.8. Upside weight is 20%, base is the residual. Marginal PD equals survival to the start of the year times conditional PD. EAD and LGD are constant. Discounting uses 5% annually. Stage 1 covers year-one events and Stage 2 includes all three years. No Stage 3, prepayments or qualitative overrides.
- FPD7 uses separate aggregate cohorts with full observation through day seven. Applying new rates to old shares assigns the interaction term to the mix effect.

## Credits

Developed by Liwu Dong. The separation of feature review, modelling, rule analysis and reporting was inspired by [hscredit](https://github.com/hengshu-credit/hscredit). RiskStudio runs its own JavaScript implementation. The [companion Python workflow](https://github.com/Live5/credit-risk-workflow) is a separate project.

For research and demonstration only. No production lending, financial reporting or accounting approval.
