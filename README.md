# RiskStudio · v0.1

An offline credit risk workbench for behavioural PD modelling, out-of-time validation and IFRS 9 scenario exploration. Open **index.html** in a modern browser. No installation, network requests, external data or API key required.

中文使用说明　下载后双击 index.html，在顶部切换模型特征或调整情景权重、LGD、SICR 倍数，点击 Apply & run 重新测算。Export run 可导出 JSON 结果。所有样本均为合成数据，仅用于研究演示。

## Try an experiment

1. Start with the full model. Compare observed defaults with predicted PD across the five risk bands. Export the run.
2. Select DPD + utilisation and run again. Compare AUC, KS, Brier and observed/expected defaults on the same holdout.
3. Increase downside weight from 20% to 50%. Observe the effect on Stage 2 and ECL. Discrimination metrics stay fixed because scenario weights affect impairment only.

## Method

- Deterministic synthetic snapshots of independent accounts in December 2022 (6,000) and December 2024 (3,000). The outcome represents 90+ DPD within 12 months, simulated directly as a binary event with a small shift in the later cohort. No real repayment histories.
- Logistic regression fitted by batch gradient descent using development data alone. Inputs are current DPD, utilisation and optionally prior missed payments and score decline. The holdout is for demonstration. Repeated selection on this cohort would require a new independent test.
- Exposure is fixed for three annual periods. Scenario odds multipliers of 0.75, 1 and 1.8 give conditional annual PD. Marginal default probability equals prior survival times conditional PD. Discount expected loss at 5% annually.
- Stage 2 if DPD exceeds 30 or weighted lifetime PD exceeds or equals the selected multiple of an illustrative, comparable origination benchmark. Stage 1 covers first-year default events. Stage 2 covers all three years. Scenario ECL is shown before weighting.
- Simplifications include flat hazard, constant LGD, no prepayment, no Stage 3 or qualitative review. The model is illustrative and has no production or accounting approval. No autonomous agent in this release.

## Reproduce

Open index.html directly. Optionally run `node test.js` for dependency-free regression checks against the embedded model. Default holdout has 173 defaults, AUC 0.7501, KS 0.3841 and an O/E ratio of 1.0763.
