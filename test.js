'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const s = require('./engine');
const data = s.prepare(), run = c => s.run(c, data), base = run({});
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
const sum = a => a.reduce((x, y) => x + y, 0);
test('v0.1 benchmark and ties', () => {
  const { oot, impairment } = base;
  assert.equal(oot.defaults, 173);
  close(oot.auc, .7500710530781829);
  close(oot.ks, .38405262221640624);
  close(oot.oe, 1.0763280842033334);
  const tied = s.evaluate([{ p: .5, y: 1 }, { p: .5, y: 0 }]);
  close(tied.auc, .5);
  close(tied.ks, 0);
  close(tied.brier, .25);
  assert.equal(impairment.stages[1].n, 755);
});
test('four standalone codes, precedence and missing values', () => {
  const check = (b, p) => s.reasonCode('declined', b, p);
  assert.deepEqual(check('low', 'low'), { primary: 'B02', all: ['B02', 'B03', 'B04'] });
  assert.deepEqual(check('missing', 'low'), { primary: 'B01', all: ['B01', 'B04'] });
  assert.equal(check('ok', 'low').primary, 'B04');
  assert.equal(check('low', 'ok').primary, 'B03');
  assert.equal(check('ok', 'ok').primary, 'UNMAPPED');
  assert.equal(s.reasonCode('approved', 'low', 'low').primary, null);
});
test('migration cells reconcile account counts, defaults and EAD', () => {
  const p = base.policy;
  assert.deepEqual(p.swap.map(x => x.n), [2000, 79, 47, 874]);
  for (const key of ['n', 'bad', 'ead', 'badEad']) {
    assert.equal(p.swap[0][key] + p.swap[1][key], p.oldPass[key]);
    assert.equal(p.swap[0][key] + p.swap[2][key], p.pass[key]);
  }
  assert.equal(sum(p.swap.map(x => x.bad)), 173);
  assert.equal(p.multi, 231);
  const same = run(s.baseline).policy;
  assert.equal(same.swap[1].n + same.swap[2].n, 0);
});
test('changing precedence changes reasons but never actions', () => {
  const p = run({ order: [...s.defaults.order].reverse() }).policy;
  assert.deepEqual(p.swap, base.policy.swap);
  assert.notEqual(p.reason[0].primary.n, base.policy.reason[3].primary.n);
  for (const r of p.reason) {
    assert.equal(r.any.n, r.overlap[r.id]);
    assert.equal(run({ off: [r.id] }).policy.pass.n - p.pass.n, r.exclusive.n);
  }
});
test('rule boundaries and all-off state', () => {
  assert.deepEqual(s.hits({ dpd: 35, x: [1, 0, .84, 1.5], p: .16 }, s.defaults), s.defaults.order);
  const p = run({ off: s.defaults.order }).policy;
  assert.equal(p.pass.n, 3000);
  assert.equal(p.swap[1].rate, null);
  assert.equal(base.sweep[14].n, base.policy.pass.n);
  assert.ok(base.sweep.every((r, i) => !i || r.n >= base.sweep[i - 1].n));
});
test('features, model comparisons and held-out scoring', () => {
  for (const f of base.profiles) {
    assert.equal(sum(f.bins.map(b => b.n)), 6000);
    assert.equal(sum(f.bins.map(b => b.oot)), 3000);
    assert.ok(f.iv > 0 && f.psi >= 0);
  }
  assert.equal(base.selected, base.compare.slice().sort((a, b) => a.brier - b.brier)[0].key);
  for (const model of s.models) {
    const r = run({ model });
    assert.equal(r.validation.n, 2500);
    assert.equal(r.oot.n, 3000);
    assert.equal(r.coefficients.length, model === 'compact' ? 3 : 5);
    assert.ok(r.oot.auc > .65 && r.oot.auc < 1);
    assert.deepEqual(r.policy.oldPass, base.policy.oldPass);
    assert.equal(sum(r.bands.map(b => b.bad)), 173);
  }
});
test('FPD change and fixed mix', () => {
  const f = base.fpd;
  close(f.fixed, .022);
  close(f.within, .002);
  close(f.mix, .008);
  close(f.within + f.mix, f.rate[1] - f.rate[0]);
  assert.throws(() => s.attribute([{ n: [0, 1], bad: [0, 0] }]));
});
test('scenario paths and weighted loss reconcile', () => {
  close(s.curve(.1)[2].cumulative, .271);
  const m = base.impairment;
  close(sum(m.scenarios.map(a => a.weight * a.ecl)), m.ecl);
  close(sum(m.stages.map(a => a.ecl)), m.ecl);
  close(run({ lgd: 90 }).impairment.ecl, 2 * m.ecl);
  assert.equal(run({ down: 50 }).impairment.stages[1].n, 927);
  assert.deepEqual(run({ down: 50 }).oot, base.oot);
  assert.deepEqual(run({ pd: 3, dpd: 5 }).impairment, m);
});
test('invalid configurations fail closed', () => {
  for (const c of [{ down: 90 }, { lgd: -1 }, { order: ['pd', 'pd'] }, { off: ['x'] }, { pd: NaN }, { model: 'unknown' }, { extra: 1 }])
    assert.throws(() => run(c));
});
test('offline bundle matches engine and renders each view in both languages', () => {
  const page = fs.readFileSync(__dirname + '/index.html', 'utf8');
  const scripts = Array.from(page.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g), m => m[1]);
  assert.equal(scripts[0].trim(), fs.readFileSync(__dirname + '/engine.js', 'utf8').trim());
  const ui = { root: {}, bar: {}, nav: {} }, handlers = {}, downloads = [];
  const document = {
    documentElement: {}, getElementById: id => ui[id], addEventListener: (k, f) => handlers[k] = f,
    createElement: () => ({ click() { downloads.push(this.download); } })
  };
  const ctx = vm.createContext({ document, structuredClone, navigator: { language: 'en-US' }, window: { scrollTo() { } }, URL, Blob, setTimeout: f => f() });
  for (const src of scripts)
    vm.runInContext(src, ctx);
  const click = (dataset, id = '') => handlers.click({ target: { closest: () => ({ dataset, id }) } });
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 7; k++) {
      click({ page: String(k) });
      assert.ok(ui.root.innerHTML.includes('<h1>'));
      assert.doesNotMatch(ui.root.innerHTML, /NaN|undefined|Infinity/);
    }
    click({}, 'lang');
  }
  click({ stress: '1' });
  assert.match(ui.root.innerHTML, /927/);
  click({}, 'csv');
  click({}, 'json');
  assert.deepEqual(downloads, ['RiskStudio-0.2.csv', 'RiskStudio-0.2.json']);
});
test('parameter file, CLI and independent model toggle', () => {
  const cfg = require('./candidate.json');
  assert.deepEqual(cfg, s.defaults);
  const cli = JSON.parse(require('node:child_process').execFileSync(process.execPath, [__dirname + '/engine.js', __dirname + '/candidate.json'], { encoding: 'utf8' }));
  assert.deepEqual(cli, base);
  const experiment = run({ model: 'woe', off: ['util'], pd: 14, down: 50 });
  assert.equal(experiment.policy.reason.find(r => r.id === 'util').any.n, 0);
  assert.equal(experiment.policy.oldPass.n, base.policy.oldPass.n);
  assert.equal(experiment.impairment.scenarios[2].weight, .5);
});

test('each replay keeps an independent policy snapshot', () => {
  const order = [...s.defaults.order];
  const off = ['miss'];
  const report = run({ order, off });
  order.reverse();
  off.push('util');
  assert.deepEqual(report.inputs.order, s.defaults.order);
  assert.deepEqual(report.inputs.off, ['miss']);
  report.inputs.order.reverse();
  assert.deepEqual(s.baseline.order, ['dpd', 'miss', 'util', 'pd']);
  assert.deepEqual(run({}).policy.swap, base.policy.swap);
});

test('all combinations of business and personal signals keep a single primary reason', () => {
  const expected = {
    missing: { low: 'B01', ok: 'B01' },
    low: { low: 'B02', ok: 'B03' },
    ok: { low: 'B04', ok: 'UNMAPPED' }
  };
  for (const [business, scores] of Object.entries(expected)) {
    for (const [owner, primary] of Object.entries(scores)) {
      const result = s.reasonCode('declined', business, owner);
      assert.equal(result.primary, primary);
      assert.equal(result.all[0] ?? 'UNMAPPED', primary);
      assert.deepEqual(s.reasonCode('approved', business, owner), { primary: null, all: [] });
    }
  }
});
