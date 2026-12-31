// © 2026 Liwu Dong. All rights reserved. No grant to Anthropic, PBC. See LICENSE.
// RiskStudio 0.3 · Liwu Dong · https://github.com/Live5/RiskStudio
'use strict';
const Studio = (() => {
  const provenance = Object.freeze({
    author: 'Liwu Dong',
    project: 'RiskStudio',
    version: '0.3',
    repository: 'https://github.com/Live5/RiskStudio',
    officialUrl: 'https://live5.github.io/privatesample/#riskstudio'
  });
  const cohorts = {
    train: { month: '2022-12', seed: 41, size: 6000, shift: 0 },
    validation: { month: '2024-01', seed: 58, size: 2500, shift: 0.05 },
    oot: { month: '2025-02', seed: 73, size: 3000, shift: 0.12 }
  };
  // Each snapshot contains independent performing loans with 36 months remaining.
  const sigmoid = z => 1 / (1 + Math.exp(-z));
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mean = a => sum(a) / a.length;
  const dot = (x, b) => sum(b.map((v, i) => v * x[i]));
  const names = ['Intercept', 'Current DPD / 30', 'Utilisation (centred)', 'Missed payments / 2', 'Score decline / 50'];

  function sample({ seed, size, shift }) {
    const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
    return Array.from({ length: size }, () => {
      const u = rand(), dpd = rand() < .76 ? 0 : 1 + Math.floor(rand() * 59);
      const missed = Math.floor(rand() ** 3 * 5), decline = Math.round(120 * rand() - 50);
      const x = [1, dpd / 30, 2 * u - 1, missed / 2, decline / 50];
      const original = sigmoid(-3.65 + 1.05 * x[2]);
      const p = sigmoid(dot(x, [-4.05 + shift, 1.22, 1.05, .65, .55]));
      return { x, dpd, original, ead: Math.round(2000 + rand() * 23000), y: Number(rand() < p) };
    });
  }
  // Batch gradient descent on logistic loss. Only development rows enter this function.
  function fit(rows, featureCount) {
    const coefficients = Array(featureCount + 1).fill(0);
    coefficients[0] = -3;
    const learningRate = 1.8;
    for (let iteration = 0; iteration < 240; iteration++) {
      const gradient = coefficients.map(() => 0);
      for (const { x, y } of rows) {
        let logit = 0;
        for (let j = 0; j < coefficients.length; j++)
          logit += x[j] * coefficients[j];
        const error = sigmoid(logit) - y;
        for (let j = 0; j < coefficients.length; j++)
          gradient[j] += error * x[j];
      }
      for (let j = 0; j < coefficients.length; j++) {
        coefficients[j] -= learningRate * gradient[j] / rows.length;
      }
    }
    return coefficients;
  }

  function evaluate(rows) {
    const sorted = rows.slice().sort((left, right) => left.p - right.p);
    const n = sorted.length;
    const defaults = sum(sorted.map(row => row.y));
    const performing = n - defaults;
    if (!defaults || !performing)
      throw Error('Both outcome classes required');
    // A tied pair contributes half a win. Update KS only after the whole tie group.
    let badSeen = 0, goodSeen = 0, wins = 0, ks = 0;
    for (let start = 0; start < n;) {
      let end = start, bad = 0;
      while (end < n && sorted[end].p === sorted[start].p) {
        bad += sorted[end].y;
        end++;
      }
      const good = end - start - bad;
      wins += bad * (goodSeen + good / 2);
      badSeen += bad;
      goodSeen += good;
      ks = Math.max(ks, Math.abs(badSeen / defaults - goodSeen / performing));
      start = end;
    }
    const pd = mean(sorted.map(row => row.p));
    return {
      n, defaults, rate: defaults / n, pd,
      auc: wins / (defaults * performing), ks,
      oe: defaults / (n * pd),
      brier: mean(sorted.map(row => (row.p - row.y) ** 2))
    };
  }
  // Annual default buckets. Fixed balance, bullet maturity and year-end losses.
  function curve(q) {
    let survival = 1;
    return [1, 2, 3].map(year => {
      const marginal = survival * q;
      survival *= 1 - q;
      return { year, marginal, cumulative: 1 - survival };
    });
  }

  function impair(rows, down, lgd, ratio) {
    const stages = [1, 2].map(stage => ({ stage, n: 0, ead: 0, ecl: 0 }));
    const scenarios = [['Upside', .2, .75], ['Base', .8 - down, 1], ['Downside', down, 1.8]]
      .map(([name, weight, odds]) => ({ name, weight, odds, ecl: 0, pd: [0, 0, 0] }));
    for (const r of rows) {
      const paths = scenarios.map(s => curve(r.p * s.odds / (1 - r.p + r.p * s.odds)));
      const lifetime = sum(paths.map((c, i) => c[2].cumulative * scenarios[i].weight));
      const sicr = r.dpd > 30 || lifetime >= ratio * curve(r.original)[2].cumulative;
      const group = stages[Number(sicr)];
      group.n++;
      group.ead += r.ead;
      scenarios.forEach((s, i) => {
        paths[i].forEach(({ year, marginal, cumulative }) => {
          s.pd[year - 1] += cumulative / rows.length;
          if (!sicr && year > 1)
            return;
          const loss = r.ead * lgd * marginal / 1.05 ** year;
          group.ecl += loss * s.weight;
          s.ecl += loss;
        });
      });
    }
    return { stages, scenarios, ecl: sum(stages.map(s => s.ecl)) };
  }
  // Fixed business bins. Each lower bound is inclusive. Features are available at the snapshot.
  const utilisation = row => (row.x[2] + 1) * 50;
  const missedPayments = row => row.x[3] * 2;
  const features = [
    { id: 'dpd', cuts: [1, 8, 16, 31, 46], value: r => r.dpd },
    { id: 'util', cuts: [20, 40, 60, 80, 90], value: utilisation },
    { id: 'miss', cuts: [1, 2, 3, 4], value: missedPayments },
    { id: 'drop', cuts: [0, 15, 30, 45, 60], value: r => Math.round(r.x[4] * 50) }
  ];
  const bucket = (v, cuts) => cuts.filter(c => v >= c).length;

  function profile(train, oot, f) {
    const bins = [...f.cuts, null].map((high, i) => ({ low: f.cuts[i - 1] ?? null, high, n: 0, bad: 0, oot: 0 }));
    for (const r of train) {
      const cell = bins[bucket(f.value(r), f.cuts)];
      cell.n++;
      cell.bad += r.y;
    }
    for (const r of oot)
      bins[bucket(f.value(r), f.cuts)].oot++;
    const bad = sum(bins.map(b => b.bad)), good = train.length - bad;
    const share = (n, N) => (n + .5) / (N + .5 * bins.length);
    for (const b of bins) {
      const g = share(b.n - b.bad, good), d = share(b.bad, bad);
      const t = share(b.n, train.length), o = share(b.oot, oot.length);
      b.woe = Math.log(g / d);
      b.iv = (g - d) * b.woe;
      b.psi = (o - t) * Math.log(o / t);
      b.rate = b.n ? b.bad / b.n : null;
    }
    return { id: f.id, cuts: f.cuts, bins, iv: sum(bins.map(b => b.iv)), psi: sum(bins.map(b => b.psi)) };
  }
  const models = ['full', 'compact', 'woe'];
  const rules = {
    dpd: { min: 5, max: 60, step: 5, hit: (r, t) => r.dpd >= t },
    miss: { min: 1, max: 5, step: 1, hit: (r, t) => missedPayments(r) >= t },
    util: { min: 50, max: 100, step: 1, hit: (r, t) => utilisation(r) >= t },
    pd: { min: 2, max: 40, step: 1, hit: (r, t) => r.p * 100 >= t }
  };
  const ids = Object.keys(rules);
  const baseline = Object.freeze({
    model: 'full', dpd: 30, miss: 3, util: 95, pd: 12,
    order: Object.freeze([...ids]), off: Object.freeze([])
  });
  const defaults = Object.freeze({
    ...baseline, dpd: 35, util: 92, pd: 16,
    order: Object.freeze([...ids]), off: Object.freeze([]),
    down: 20, lgd: 45, ratio: 2
  });
  const ranges = {
    ...rules,
    down: { min: 0, max: 80, step: 5 },
    lgd: { min: 10, max: 90, step: 5 },
    ratio: { min: 1.5, max: 4, step: 0.25 }
  };

  function validate(c) {
    for (const [key, s] of Object.entries(ranges)) {
      if (!Number.isFinite(c[key]) || c[key] < s.min || c[key] > s.max || !Number.isInteger((c[key] - s.min) / s.step))
        throw Error('Invalid ' + key);
    }
    if (!models.includes(c.model))
      throw Error('Invalid model');
    for (const key of ['order', 'off']) {
      if (!Array.isArray(c[key]) || c[key].some(v => !ids.includes(v)) || new Set(c[key]).size !== c[key].length)
        throw Error('Invalid ' + key);
    }
    if (c.order.length !== ids.length)
      throw Error('Incomplete order');
    if (Object.keys(c).some(k => !Object.hasOwn(defaults, k)))
      throw Error('Unknown parameter');
  }

  function prepare() {
    const train = sample(cohorts.train);
    const validation = sample(cohorts.validation);
    const oot = sample(cohorts.oot);
    const profiles = features.map(feature => profile(train, oot, feature));
    const transform = row => [
      1, ...features.map((feature, index) => {
        const bin = bucket(feature.value(row), feature.cuts);
        return profiles[index].bins[bin].woe;
      })
    ];
    const runs = {};
    for (const key of models) {
      const count = key === 'compact' ? 2 : features.length;
      const encode = key === 'woe' ? transform : row => row.x;
      const weights = fit(train.map(row => ({ x: encode(row), y: row.y })), count);
      const score = rows => rows.map((row, index) => ({
        ...row, id: index + 1, p: sigmoid(dot(encode(row), weights))
      }));
      const coefficients = weights.map((value, index) => {
        const name = key === 'woe' && index ? 'WOE ' + features[index - 1].id : names[index];
        return [name, value];
      });
      runs[key] = {
        rows: score(oot), coefficients,
        development: evaluate(score(train)),
        validation: evaluate(score(validation))
      };
    }
    return { profiles, runs };
  }
  // Keep additive quantities until the final division. Empty groups have no rate.
  function totals() {
    return { n: 0, bad: 0, ead: 0, badEad: 0, expected: 0 };
  }

  function add(group, row) {
    group.n++;
    group.bad += row.y;
    group.ead += row.ead;
    group.badEad += row.ead * row.y;
    group.expected += row.p;
    return group;
  }

  function summarize({ n, bad, ead, badEad, expected }) {
    return { n, bad, ead, badEad, rate: n ? bad / n : null, pd: n ? expected / n : null };
  }

  function group(rows) {
    return summarize(rows.reduce(add, totals()));
  }

  function hits(row, policy) {
    return policy.order.filter(id => !policy.off.includes(id) && rules[id].hit(row, policy[id]));
  }

  function reasonTotals(id, order) {
    return {
      id, any: totals(), primary: totals(), exclusive: totals(),
      overlap: Object.fromEntries(order.map(key => [key, 0])), previous: 0
    };
  }

  function recordReasons(byRule, row, previous, current) {
    if (previous.length)
      byRule[previous[0]].previous++;
    for (const id of current) {
      const rule = byRule[id];
      add(rule.any, row);
      for (const other of current)
        rule.overlap[other]++;
    }
    if (current.length)
      add(byRule[current[0]].primary, row);
    if (current.length === 1)
      add(byRule[current[0]].exclusive, row);
  }

  function replay(rows, reference, policy) {
    if (rows.length !== reference.length)
      throw Error('Cohort mismatch');
    const basePass = totals(), candidatePass = totals();
    const migration = Array.from({ length: 4 }, totals);
    const byRule = Object.fromEntries(policy.order.map(id => [id, reasonTotals(id, policy.order)]));
    const cases = [];
    let multi = 0;
    for (const [index, row] of rows.entries()) {
      const base = reference[index];
      if (row.id !== base.id)
        throw Error('Cohort mismatch');
      const old = hits(base, baseline);
      const now = hits(row, policy);
      const wasBlocked = old.length > 0;
      const isBlocked = now.length > 0;
      if (!wasBlocked)
        add(basePass, base);
      if (!isBlocked)
        add(candidatePass, row);
      // Matrix order is pass/pass, pass/block, block/pass, block/block.
      add(migration[2 * Number(wasBlocked) + Number(isBlocked)], row);
      recordReasons(byRule, row, old, now);
      if (now.length > 1)
        multi++;
      if (cases.length < 12 && (now.length > 1 || wasBlocked !== isBlocked)) {
        cases.push({
          id: row.id, old, now, dpd: row.dpd,
          util: utilisation(row), miss: missedPayments(row), pd: row.p
        });
      }
    }
    const oldPass = summarize(basePass), pass = summarize(candidatePass);
    const swap = migration.map(summarize);
    const reason = policy.order.map(id => {
      const rule = byRule[id];
      return {
        id, any: summarize(rule.any), primary: summarize(rule.primary),
        exclusive: summarize(rule.exclusive), overlap: rule.overlap, previous: rule.previous
      };
    });
    const blocked = sum(reason.map(rule => rule.primary.n));
    if (blocked + pass.n !== rows.length || swap[2].n - swap[1].n !== pass.n - oldPass.n) {
      throw Error('Policy totals disagree');
    }
    return { oldPass, pass, swap, reason, multi, cases };
  }

  function frontier(rows, policy) {
    const otherRules = { ...policy, off: [...policy.off, 'pd'] };
    const eligible = rows.filter(row => !hits(row, otherRules).length);
    const { min, max, step, hit } = rules.pd;
    const points = [];
    for (let cutoff = min; cutoff <= max; cutoff += step) {
      points.push({ cutoff, ...group(eligible.filter(row => !hit(row, cutoff))) });
    }
    return points;
  }
  // A separate population of fictional B2B applications. No account-model inputs.
  const markets = ['US', 'MX', 'EU'];
  const products = ['trade', 'equipment', 'line'];
  const thresholds = { business: 48, personal: 42 };
  const reasonRules = [
    { code: 'V10', matches: x => x.verification },
    { code: 'H20', matches: x => x.arrears },
    { code: 'T30', matches: x => x.shortHistory },
    { code: 'B01', matches: x => x.business === 'missing' },
    { code: 'B02', matches: x => x.business === 'low' && x.personal === 'low' },
    { code: 'B03', matches: x => x.business === 'low' },
    { code: 'B04', matches: x => x.personal === 'low' },
    { code: 'C40', matches: x => x.capacity }
  ];
  const catalogue = Object.freeze(reasonRules.map(rule => rule.code));

  function matchesFor(signals) {
    return reasonRules.filter(rule => rule.matches(signals)).map(rule => rule.code);
  }

  function checkOrder(order) {
    if (!Array.isArray(order) || order.length !== catalogue.length ||
        !catalogue.every(code => order.includes(code))) throw Error('Invalid reason order');
  }

  function reasonCode(status, business, personal, flags = {}, order = catalogue) {
    checkOrder(order);
    if (status !== 'declined') return { primary: null, all: [] };
    const hits = matchesFor({ ...flags, business, personal });
    const all = order.filter(code => hits.includes(code));
    return { primary: all[0] || 'UNMAPPED', all };
  }

  function scoreFlag(value, cutoff) {
    if (value == null) return 'missing';
    return value < cutoff ? 'low' : 'ok';
  }

  // Reproducible fixture. Market and product settings change the mix of inputs only.
  function applications(seed = 3107) {
    const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
    const noise = () => random() + random() + random() - 1.5;
    const scaled = n => Math.max(0, Math.min(100, Math.round(n)));
    const rows = [];
    for (const [m, market] of markets.entries()) {
      for (const [p, product] of products.entries()) {
        for (let month = 1; month <= 6; month++) {
          const volume = [[500, 300, 400], [350, 200, 250], [300, 400, 300]][m][p];
          for (let i = 0; i < volume; i++) {
            const common = 21 * noise() + [2, -2, 1][m] + [0, 3, -1][p] + (month - 3) * [0.6, -0.7, 0.2][m];
            const missing = random() < [0.03, 0.075, 0.046][m] + (p === 0 ? 0.015 : 0);
            const business = missing ? null : scaled(66 + common + 22 * noise());
            const personal = scaled(62 + common * 0.65 + 24 * noise());
            const signals = {
              business: scoreFlag(business, thresholds.business),
              personal: scoreFlag(personal, thresholds.personal),
              verification: random() < [0.021, 0.029, 0.038][m],
              arrears: random() < (common < -8 ? 0.09 : 0.017),
              shortHistory: random() < [0.035, 0.065, 0.025][m] * (p === 0 ? 1.5 : 1),
              capacity: random() < [0.025, 0.058, 0.046][p] + (common < -10 ? 0.07 : 0)
            };
            const hits = matchesFor(signals);
            rows.push({ market, product, month, business, personal, hits, declined: hits.length > 0 });
          }
        }
      }
    }
    return rows;
  }

  const ratioOf = (value, count) => count ? value / count : null;
  function decisionSummary(rows) {
    const n = rows.length;
    const declined = rows.reduce((count, row) => count + Number(row.declined), 0);
    return { n, declined, approved: n - declined, rate: ratioOf(declined, n) };
  }

  function scoreSummary(rows, field) {
    const valid = rows.filter(row => row[field] != null);
    const values = valid.map(row => row[field]).sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    const average = list => list.length ? mean(list.map(row => row[field])) : null;
    const bins = [0, 30, 40, 50, 60, 70, 80, 90].map((low, i, edges) => {
      const high = (edges[i + 1] ?? 101) - 1;
      return { low, high, ...decisionSummary(valid.filter(row => row[field] >= low && row[field] <= high)) };
    });
    return {
      count: valid.length,
      missing: decisionSummary(rows.filter(row => row[field] == null)),
      median: values.length ? (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2 : null,
      mean: average(valid),
      approved: average(valid.filter(row => !row.declined)),
      declined: average(valid.filter(row => row.declined)),
      bins
    };
  }

  function marketSummary(rows, order) {
    const summary = decisionSummary(rows);
    const reasons = order.map(code => ({ code, primary: 0, hits: 0, exclusive: 0, original: 0 }));
    const index = Object.fromEntries(reasons.map(reason => [reason.code, reason]));
    const scores = Object.fromEntries(order.map(code => [code, { n:0, business:0, personal:0 }]));
    let multi = 0, reassigned = 0;
    for (const row of rows) {
      if (!row.declined) continue;
      const primary = order.find(code => row.hits.includes(code));
      if (!primary) throw Error('Missing primary reason');
      const original = catalogue.find(code => row.hits.includes(code));
      index[primary].primary++;
      const score = scores[primary];
      if (row.business != null) {
        score.n++;
        score.business += row.business;
      }
      score.personal += row.personal;
      index[original].original++;
      if (primary !== original) reassigned++;
      if (row.hits.length > 1) multi++;
      else index[primary].exclusive++;
      for (const code of row.hits) index[code].hits++;
    }
    for (const reason of reasons) {
      reason.share = ratioOf(reason.primary, summary.declined);
      reason.incidence = ratioOf(reason.primary, summary.n);
      const score = scores[reason.code];
      reason.businessMean = ratioOf(score.business, score.n);
      reason.ownerMean = ratioOf(score.personal, reason.primary);
      reason.scored = score.n;
    }
    if (sum(reasons.map(reason => reason.primary)) !== summary.declined) throw Error('Attribution mismatch');
    return {
      ...summary, reasons, multi, reassigned,
      business: scoreSummary(rows, 'business'),
      personal: scoreSummary(rows, 'personal'),
      trend: Array.from({ length: 6 }, (_, i) => decisionSummary(rows.filter(row => row.month === i + 1)))
    };
  }

  function analyseApplications(rows, { product = 'all', market = 'all', order = catalogue } = {}) {
    checkOrder(order);
    if (product !== 'all' && !products.includes(product)) throw Error('Unknown product');
    if (market !== 'all' && !markets.includes(market)) throw Error('Unknown market');
    const pool = product === 'all' ? rows : rows.filter(row => row.product === product);
    const byMarket = Object.fromEntries(markets.map(key => [
      key, marketSummary(pool.filter(row => row.market === key), order)
    ]));
    const scope = market === 'all' ? pool : pool.filter(row => row.market === market);
    const focus = market === 'all' ? marketSummary(pool, order) : byMarket[market];
    const byProduct = products.map(key => {
      const subset = scope.filter(row => row.product === key);
      const scored = subset.filter(row => row.business != null);
      return { key, ...decisionSummary(subset), mean: scored.length ? mean(scored.map(row => row.business)) : null };
    });
    return { byMarket, focus, byProduct };
  }

  // Separate first-payment cohorts. Hold old weights fixed, then change the mix.
  function attribute(cells) {
    const totals = [0, 1].map(i => sum(cells.map(x => x.n[i])));
    if (cells.some(x => x.n.some(n => n <= 0)))
      throw Error('No common support');
    const rate = [0, 1].map(i => sum(cells.map(x => x.bad[i])) / totals[i]);
    const fixed = sum(cells.map(x => x.n[0] / totals[0] * x.bad[1] / x.n[1]));
    return { cells, totals, rate, fixed, within: fixed - rate[0], mix: rate[1] - fixed };
  }

  function run(c = {}, data) {
    c = structuredClone({ ...defaults, ...c });
    validate(c);
    data = data || prepare();
    const { rows, coefficients, development, validation } = data.runs[c.model];
    const compare = models.map(key => ({ key, ...data.runs[key].validation }));
    const selected = compare.slice().sort((a, b) => a.brier - b.brier)[0].key;
    const sorted = rows.slice().sort((a, b) => a.p - b.p || a.id - b.id);
    const bands = Array.from({ length: 5 }, (_, i) => {
      const start = Math.floor(i * sorted.length / 5);
      const end = Math.floor((i + 1) * sorted.length / 5);
      return { band: i + 1, ...group(sorted.slice(start, end)) };
    });
    const impairment = impair(rows, c.down / 100, c.lgd / 100, c.ratio);
    if (Math.abs(impairment.ecl - sum(impairment.scenarios.map(s => s.weight * s.ecl))) > .01)
      throw Error('ECL totals disagree');
    return {
      version: provenance.version, provenance, synthetic: true, inputs: c, baseline,
      cohorts: Object.values(cohorts).map(({ month, seed, size }) => [month, seed, size]),
      profiles: data.profiles, compare, selected, coefficients, development, validation, oot: evaluate(rows), bands,
      policy: replay(rows, data.runs.full.rows, c), sweep: frontier(rows, c), impairment,
      fpd: attribute([{ id: 'new', n: [2500, 4500], bad: [125, 234] }, { id: 'returning', n: [7500, 5500], bad: [75, 66] }])
    };
  }
  return {
    markets, products, thresholds, applications, analyseApplications, scoreFlag,
    catalogue, reasonCode, run, prepare, validate, models, rules, ranges, defaults, baseline, features, evaluate, hits, attribute, curve
  };
})();
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Studio;
  if (require.main === module) {
    const path = process.argv[2];
    const options = path ? JSON.parse(require('node:fs').readFileSync(path, 'utf8')) : {};
    if (!options || Array.isArray(options) || typeof options !== 'object')
      throw Error('Supply a JSON object');
    console.log(JSON.stringify(Studio.run(options), null, 2));
  }
}
