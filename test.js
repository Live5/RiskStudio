// © 2026 Liwu Dong. All rights reserved. No grant to Anthropic, PBC. See LICENSE.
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
test('score reason combinations, precedence and missing values', () => {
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
  const ui = { root: {}, bar: {}, nav: {} }, handlers = {};
  const document = {
    documentElement: {}, getElementById: id => ui[id], addEventListener: (k, f) => handlers[k] = f
  };
  const ctx = vm.createContext({ document, structuredClone, navigator: { language: 'en-US' }, window: { scrollTo() { } }, URL, Blob, setTimeout: f => f() });
  for (const src of scripts)
    vm.runInContext(src, ctx);
  const click = (dataset, id = '') => handlers.click({ target: { closest: () => ({ dataset, id }) } });
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 11; k++) {
      click({ page: String(k) });
      assert.ok(ui.root.innerHTML.includes('<h1>'));
      assert.doesNotMatch(ui.root.innerHTML, /NaN|undefined|Infinity/);
    }
    click({}, 'lang');
  }
  click({ page:'6' });
  click({ stress: '1' });
  assert.match(ui.root.innerHTML, /927/);
  assert.doesNotMatch(ui.bar.innerHTML, /CSV|JSON|Export|导出/);
  const change = (id,value,dataset={},checked=false) => handlers.change({target:{id,value,dataset,checked}});
  click({ page:'2' });
  assert.match(ui.root.innerHTML,/26.25%/);
  assert.match(ui.root.innerHTML,/38.96%/);
  assert.match(ui.root.innerHTML,/29.33%/);
  click({ market:'MX', reason:'B01' });
  assert.match(ui.root.innerHTML,/333/);
  assert.match(ui.root.innerHTML,/0 \/ 333/);
  click({ clear:'1' });
  change('product','equipment');
  change('market','MX');
  change('metric','incidence');
  assert.match(ui.root.innerHTML,/35.58%/);
  click({pane:'priority'});
  assert.match(ui.root.innerHTML,/427/);
  change('','',{flag:'V10'},true);
  assert.match(ui.root.innerHTML,/V10 → B02 → B03 → B04/);
  click({rank:'0,1'});
  assert.ok(vm.runInContext("review.order[0]==='H20'",ctx));
  click({original:'true'});
  assert.ok(vm.runInContext("review.order[0]==='V10'",ctx));
  click({pane:'scores'});
  assert.match(ui.root.innerHTML,/67.1/);
  click({score:'personal'});
  assert.match(ui.root.innerHTML,/Cutoff 42/);
  for (const lang of ['en','zh']) {
    for (const pane of ['markets','priority','scores']) {
      click({pane});
      assert.doesNotMatch(ui.root.innerHTML,/undefined|NaN|Infinity/);
      assert.equal(document.documentElement.lang.startsWith(lang),true);
    }
    click({},'lang');
  }
  click({}, 'reset');
  assert.match(ui.root.innerHTML,/5,520/);
  click({page:'7'});
  assert.equal(ui.root.innerHTML.match(/class="flowStrip"/g).length,4);
  assert.match(ui.root.innerHTML,/class="group flowLegend"/);
  assert.doesNotMatch(ui.root.innerHTML,/class="stack"/);
  change('lab-market','MX');
  change('lab-product','line');
  change('lab-first','B');
  click({page:'8'});
  change('lab-cap','20');
  click({page:'9'});
  change('lab-pricing','flat');
  click({page:'10'});
  click({},'runLab');
  assert.match(ui.root.innerHTML,/data-apply="0"/);
  const expected=vm.runInContext('search.best.params',ctx);
  click({apply:'0'});
  assert.match(ui.root.innerHTML,/Decision waterfall/);
  assert.equal(vm.runInContext('draft.cutoff',ctx),expected.cutoff);
  assert.equal(vm.runInContext('draft.pricing',ctx),'flat');
  click({page:'10'});
  change('lab-exposure','0');
  assert.doesNotMatch(ui.root.innerHTML,/data-apply=/);
  click({},'runLab');
  assert.match(ui.root.innerHTML,/No feasible policy/);
  assert.doesNotMatch(ui.root.innerHTML,/NaN|undefined|Infinity|data-apply=/);
  click({},'reset');
  assert.equal(vm.runInContext('segment.market',ctx),'all');
  assert.equal(vm.runInContext('draft.pricing',ctx),'tiered');
  assert.equal(vm.runInContext('search',ctx),null);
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

test('every product and market reconciles across months, codes and score bands', () => {
  const records = s.applications();
  assert.equal(records.length, 18000);
  assert.deepEqual(records, s.applications());
  for (const market of ['all', ...s.markets]) {
    for (const product of ['all', ...s.products]) {
      const { focus, byProduct, byMarket } = s.analyseApplications(records, { market, product });
      const rows = records.filter(row => (market === 'all' || row.market === market)
        && (product === 'all' || row.product === product));
      assert.equal(focus.n, rows.length);
      assert.equal(focus.declined, rows.filter(row => row.declined).length);
      for (const r of focus.reasons) {
        const bucket = rows.filter(row => row.hits[0] === r.code);
        assert.equal(bucket.length, r.primary);
        const scores = bucket.map(row => row.business).filter(score => score !== null);
        assert.equal(scores.length, r.scored);
        if (scores.length) close(sum(scores)/scores.length, r.businessMean);
        else assert.equal(r.businessMean, null);
      }
      assert.equal(sum(focus.reasons.map(r => r.primary)), focus.declined);
      assert.equal(sum(focus.trend.map(r => r.declined)), focus.declined);
      assert.equal(sum(focus.trend.map(r => r.n)), focus.n);
      assert.equal(sum(byProduct.map(r => r.n)), focus.n);
      if (market === 'all') assert.equal(sum(Object.values(byMarket).map(r => r.n)), focus.n);
      close(sum(focus.reasons.map(r => r.share)), 1);
      close(sum(focus.reasons.map(r => r.incidence)), focus.rate);
      for (const field of ['business', 'personal']) {
        const score = focus[field];
        assert.equal(score.count + score.missing.n, focus.n);
        assert.equal(sum(score.bins.map(r => r.n)), score.count);
        assert.equal(sum(score.bins.map(r => r.declined)) + score.missing.declined, focus.declined);
        const valid = rows.filter(row => row[field] != null);
        close(sum(valid.map(row => row[field])) / valid.length, score.mean);
        assert.ok(score.median >= 0 && score.median <= 100);
      }
    }
  }
});

test('rank changes move primary codes without changing outcomes or bin counts', () => {
  const records = s.applications();
  const current = s.analyseApplications(records).focus;
  const order = [...s.catalogue].reverse();
  const changed = s.analyseApplications(records, { order }).focus;
  assert.equal(changed.declined, 5520);
  assert.equal(changed.declined, current.declined);
  assert.equal(changed.reassigned, current.multi);
  assert.ok(changed.reassigned > 0);
  assert.deepEqual(changed.business, current.business);
  assert.deepEqual(changed.personal, current.personal);
  for (const r of changed.reasons) {
    const old = current.reasons.find(x => x.code === r.code);
    assert.equal(r.hits, old.hits);
    assert.equal(r.original, old.primary);
    assert.equal(r.exclusive, old.exclusive);
  }
  assert.throws(() => s.analyseApplications(records, { order: ['B01'] }));
  assert.throws(() => s.analyseApplications(records, { product: 'unknown' }));
});

test('missing files, threshold equality and additional reason signals', () => {
  assert.equal(s.scoreFlag(null, 48), 'missing');
  assert.equal(s.scoreFlag(0, 48), 'low');
  assert.equal(s.scoreFlag(48, 48), 'ok');
  const flags = { verification: true, capacity: true };
  assert.deepEqual(s.reasonCode('declined', 'missing', 'low', flags),
    { primary: 'V10', all: ['V10','B01','B04','C40'] });
  assert.equal(s.reasonCode('approved', 'low', 'low', flags).all.length, 0);
  const missing = s.analyseApplications([
    { market:'US', product:'line', month:1, business:null, personal:55, hits:['B01'], declined:true }
  ]).focus.business;
  assert.equal(missing.median, null);
  assert.equal(missing.mean, null);
  assert.equal(missing.missing.n, 1);
});

test('waterfalls conserve volume, charge on missing files and stop on hard flags',()=>{
  const hard=s.applications().filter(a=>a.hits.some(k=>['V10','H20'].includes(k))).length;
  for(const first of ['A','B']) for(const missing of ['review','decline','owner']) {
    const p=s.lab.simulate({first,missing});
    assert.equal(p.approved+p.declined+p.review,18000);
    assert.equal(p.stages[0].declined,hard);
    assert.equal(p.stages[1].key,first);
    let n=p.n, fees=0;
    for(const r of p.stages) {
      assert.equal(r.entered,n);
      assert.equal(r.approved+r.declined+r.review+r.next,n);
      fees+=r.entered*({verify:0,A:1.5,B:2.5,owner:3})[r.key];
      n=r.next;
    }
    assert.equal(n,0);
    assert.equal(p.fees,fees);
    assert.equal(p.reviewCost,22*p.review);
  }
  const a=s.lab.simulate(),b=s.lab.simulate({missing:'decline'});
  assert.equal(a.approved,11718);
  assert.equal(a.review-b.review,429);
  assert.equal(b.declined-a.declined,429);
  assert.notEqual(a.fees,s.lab.simulate({first:'B'}).fees);
});
test('simulation filters use the original application cohorts',()=>{
  const all=s.lab.simulate();
  const slices=s.markets.flatMap(market=>s.products.map(product=>s.lab.simulate({},{market,product})));
  for(const k of ['n','approved','review','declined','fees','profit','loss','ead'])
    close(sum(slices.map(p=>p[k])),all[k]);
  assert.throws(()=>s.lab.simulate({cutoff:39}));
  assert.throws(()=>s.lab.simulate({method:'unknown'}));
  assert.throws(()=>s.lab.simulate({margin:3.2}));
  assert.throws(()=>s.lab.simulate({},{market:'unknown'}));
  assert.throws(()=>s.lab.optimize({},{risk:-1}));
});
test('line options respect the cap and blended offers use the minimum',()=>{
  const p=s.lab.simulate();
  for(const method of s.lab.choices.method) {
    const high=s.lab.simulate({method}),low=s.lab.simulate({method,cap:5});
    assert.equal(low.approved,p.approved);
    assert.ok(low.offers<=low.approved*5000 && low.offers<=high.offers);
    assert.ok(high.offers>=p.offers);
    assert.equal(high.offers%100,0);
  }
});
test('rate sensitivity, utilisation, expected loss, net income and capital reconcile',()=>{
  const p=s.lab.simulate({pricing:'flat',margin:7});
  close(p.take,.8);
  close(p.ead,p.offers*.8*.6);
  close(p.interest,p.ead*.12);
  close(p.profit,p.interest-p.ead*.05-p.loss-p.booked*55-p.fees-p.reviewCost);
  close(p.raroc,p.profit/(p.ead*.12));
  close(s.lab.simulate({pricing:'flat',margin:7,loss:90}).loss,p.loss*2);
  const tiered=s.lab.simulate({margin:7});
  assert.deepEqual(tiered.tiers.map(x=>x.rate),[.12,.14,.17]);
  assert.ok(tiered.take<p.take);
  close(s.lab.simulate({margin:7,sensitivity:0}).take,.8);
});
test('grid optimum and frontier are feasible and replayable',()=>{
  const o=s.lab.optimize();
  assert.equal(o.points.length,360);
  assert.equal(o.feasible.length,204);
  assert.equal(o.best.profit,Math.max(...o.feasible.map(p=>p.profit)));
  assert.equal(o.best.profit,s.lab.simulate(o.best.params).profit);
  for (const p of o.frontier) {
    assert.ok(p.approval>=.6 && p.meanRisk<=.035 && p.manual<=.15 && p.ead<=120e6);
    assert.ok(!o.feasible.some(q=>q.profit>=p.profit && q.loss<=p.loss && (q.loss<p.loss||q.profit>p.profit)));
  }
  const empty=s.lab.optimize({margin:4},{exposure:0},{market:'MX',product:'trade'});
  assert.equal(empty.points.length,480);
  assert.equal(empty.best,null);
  assert.equal(empty.frontier.length,0);
  assert.equal(empty.breaches.exposure,480);
});
