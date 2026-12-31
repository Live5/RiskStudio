// RiskStudio 0.2 · Liwu Dong · https://github.com/Live5/RiskStudio
'use strict';
const Studio = (() => {
const provenance={author:'Liwu Dong',project:'RiskStudio',version:'0.2',repository:'https://github.com/Live5/RiskStudio',officialUrl:'https://live5.github.io/privatesample/#riskstudio'};

// Each snapshot contains independent performing loans with 36 months remaining.
const sigmoid = z => 1/(1+Math.exp(-z));
const sum = a => a.reduce((s,v)=>s+v,0);
const mean = a => sum(a)/a.length;
const dot = (x,b) => sum(b.map((v,i)=>v*x[i]));
const names = ['Intercept','Current DPD / 30','Utilisation (centred)','Missed payments / 2','Score decline / 50'];
function sample(seed,n,shift){
  const rand=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  return Array.from({length:n},()=>{
    const u=rand(), dpd=rand()<.76?0:1+Math.floor(rand()*59);
    const missed=Math.floor(rand()**3*5), decline=Math.round(120*rand()-50);
    const x=[1,dpd/30,2*u-1,missed/2,decline/50];
    const original=sigmoid(-3.65+1.05*x[2]);
    const p=sigmoid(dot(x,[-4.05+shift,1.22,1.05,.65,.55]));
    return {x,dpd,original,ead:Math.round(2000+rand()*23000),y:Number(rand()<p)};
  });
}
// Batch gradient descent on logistic loss. Only development rows enter this function.
function fit(rows,k){
  const b=Array(k+1).fill(0);
  b[0]=-3;
  for(let t=0;t<240;t++){
    const g=b.map(()=>0);
    for(const r of rows){
      let z=0;
      for(let j=0;j<b.length;j++) z+=r.x[j]*b[j];
      const error=sigmoid(z)-r.y;
      for(let j=0;j<b.length;j++) g[j]+=error*r.x[j];
    }
    for(let j=0;j<b.length;j++) b[j]-=1.8*g[j]/rows.length;
  }
  return b;
}
function evaluate(rows){
  const a=rows.slice().sort((l,r)=>l.p-r.p);
  const bad=sum(a.map(r=>r.y)),good=a.length-bad;
  if(!bad||!good) throw Error('Both outcome classes required');
  let i=0,pos=0,neg=0,wins=0,ks=0;
  while(i<a.length){
    let j=i,b=0;
    while(j<a.length&&a[j].p===a[i].p) b+=a[j++].y;
    const g=j-i-b;
    wins+=b*(neg+g/2);
    pos+=b;neg+=g;
    ks=Math.max(ks,Math.abs(pos/bad-neg/good));i=j;
  }
  const pd=mean(a.map(r=>r.p));
  return {n:a.length,defaults:bad,rate:bad/a.length,pd,auc:wins/(bad*good),ks,
    oe:bad/(a.length*pd),brier:mean(a.map(r=>(r.p-r.y)**2))};
}
// Annual default buckets. Fixed balance, bullet maturity and year-end losses.
function curve(q){
  let survival=1;
  return [1,2,3].map(year=>{
    const marginal=survival*q;
    survival*=1-q;
    return {year,marginal,cumulative:1-survival};
  });
}
function impair(rows,down,lgd,ratio){
  const stages=[1,2].map(stage=>({stage,n:0,ead:0,ecl:0}));
  const scenarios=[['Upside',.2,.75],['Base',.8-down,1],['Downside',down,1.8]]
    .map(([name,weight,odds])=>({name,weight,odds,ecl:0,pd:[0,0,0]}));
  for(const r of rows){
    const paths=scenarios.map(s=>curve(r.p*s.odds/(1-r.p+r.p*s.odds)));
    const lifetime=sum(paths.map((c,i)=>c[2].cumulative*scenarios[i].weight));
    const sicr=r.dpd>30 || lifetime>=ratio*curve(r.original)[2].cumulative;
    const group=stages[Number(sicr)];
    group.n++;group.ead+=r.ead;
    scenarios.forEach((s,i)=>{
      paths[i].forEach(({year,marginal,cumulative})=>{
        s.pd[year-1]+=cumulative/rows.length;
        if(!sicr&&year>1)return;
        const loss=r.ead*lgd*marginal/1.05**year;
        group.ecl+=loss*s.weight;s.ecl+=loss;
      });
    });
  }
  return {stages,scenarios,ecl:sum(stages.map(s=>s.ecl))};
}
// Fixed business bins. Each lower bound is inclusive. Features are available at the snapshot.
const features=[
  {id:'dpd', cuts:[1,8,16,31,46], value:r=>r.dpd},
  {id:'util',cuts:[20,40,60,80,90],value:r=>(r.x[2]+1)*50},
  {id:'miss',cuts:[1,2,3,4],value:r=>r.x[3]*2},
  {id:'drop',cuts:[0,15,30,45,60],value:r=>Math.round(r.x[4]*50)}
];
const bucket=(v,cuts)=>cuts.filter(c=>v>=c).length;
function profile(train,oot,f){
  const bins=[...f.cuts,null].map((high,i)=>({low:f.cuts[i-1]??null,high,n:0,bad:0,oot:0}));
  for(const r of train){
    const cell=bins[bucket(f.value(r),f.cuts)];
    cell.n++;
    cell.bad+=r.y;
  }
  for(const r of oot)bins[bucket(f.value(r),f.cuts)].oot++;
  const bad=sum(bins.map(b=>b.bad)),good=train.length-bad;
  const share=(n,N)=>(n+.5)/(N+.5*bins.length);
  for(const b of bins){
    const g=share(b.n-b.bad,good),d=share(b.bad,bad);
    const t=share(b.n,train.length),o=share(b.oot,oot.length);
    b.woe=Math.log(g/d);
    b.iv=(g-d)*b.woe;
    b.psi=(o-t)*Math.log(o/t);
    b.rate=b.n?b.bad/b.n:null;
  }
  return {id:f.id, cuts:f.cuts, bins,iv:sum(bins.map(b=>b.iv)),psi:sum(bins.map(b=>b.psi))};
}
const models=['full','compact','woe'];
const rules={
  dpd:{min:5,max:60,step:5,hit:(r,t)=>r.dpd>=t},
  miss:{min:1,max:5,step:1,hit:(r,t)=>r.x[3]*2>=t},
  util:{min:50,max:100,step:1,hit:(r,t)=>features[1].value(r)>=t},
  pd:{min:2,max:40,step:1,hit:(r,t)=>r.p*100>=t}
};
const ids=Object.keys(rules);
const baseline={model:'full',dpd:30,miss:3,util:95,pd:12,order:ids,off:[]};
const defaults={...baseline,dpd:35,miss:3,util:92,pd:16,down:20,lgd:45,ratio:2};
function validate(c){
  const specs={...rules,down:{min:0,max:80,step:5},lgd:{min:10,max:90,step:5},ratio:{min:1.5,max:4,step:.25}};
  for(const [key,s] of Object.entries(specs)){
    if(!Number.isFinite(c[key])||c[key]<s.min||c[key]>s.max||!Number.isInteger((c[key]-s.min)/s.step))throw Error('Invalid '+key);
  }
  if(!models.includes(c.model))throw Error('Invalid model');
  for(const key of ['order','off']){
    if(!Array.isArray(c[key])||c[key].some(v=>!ids.includes(v))||new Set(c[key]).size!==c[key].length)throw Error('Invalid '+key);
  }
  if(c.order.length!==ids.length)throw Error('Incomplete order');
  if(Object.keys(c).some(k=>!Object.hasOwn(defaults,k)))throw Error('Unknown parameter');
}
function prepare(){
  const train=sample(41,6000,0),validation=sample(58,2500,.05),oot=sample(73,3000,.12);
  const profiles=features.map(f=>profile(train,oot,f));
  const transform=r=>[1,...features.map((f,i)=>profiles[i].bins[bucket(f.value(r),f.cuts)].woe)];
  const runs={};
  for(const key of models){
    const k=key==='compact'?2:4;
    const encode=r=>key==='woe'?transform(r):r.x;
    const b=fit(train.map(r=>({x:encode(r),y:r.y})),k);
    const score=rows=>rows.map((r,i)=>({...r,id:i+1,p:sigmoid(dot(encode(r),b))}));
    const rows=score(oot);
    runs[key]={rows,coefficients:b.map((value,i)=>[key==='woe'&&i?'WOE '+features[i-1].id:names[i],value]),
      development:evaluate(score(train)),validation:evaluate(score(validation))};
  }
  return {profiles,runs};
}
function group(rows){
  const n=rows.length,bad=sum(rows.map(r=>r.y)),ead=sum(rows.map(r=>r.ead));
  return {n,bad,ead,badEad:sum(rows.map(r=>r.ead*r.y)),rate:n?bad/n:null,pd:n?mean(rows.map(r=>r.p)):null};
}
function hits(r,c){
  return c.order.filter(id=>!c.off.includes(id)&&rules[id].hit(r,c[id]));
}
function replay(rows,ref,c){
  const records=rows.map((r,i)=>{
    if(r.id!==ref[i].id)throw Error('Cohort mismatch');
    return {r,old:hits(ref[i],baseline),now:hits(r,c)};
  });
  const subset=fn=>group(records.filter(fn).map(x=>x.r));
  const reason=c.order.map(id=>{
    const any=subset(x=>x.now.includes(id)),primary=subset(x=>x.now[0]===id),exclusive=subset(x=>x.now[0]===id&&x.now.length===1);
    const overlap=Object.fromEntries(c.order.map(j=>[j,records.filter(x=>x.now.includes(id)&&x.now.includes(j)).length]));
    return {id,any,primary,exclusive,overlap,previous:subset(x=>x.old[0]===id).n};
  });
  const oldPass=group(ref.filter(r=>!hits(r,baseline).length)),pass=subset(x=>!x.now.length);
  const swap=[0,1,2,3].map(k=>subset(x=>(x.old.length?2:0)+(x.now.length?1:0)===k));
  const multi=records.filter(x=>x.now.length>1).length;
  const cases=records.filter(x=>x.now.length>1||!!x.old.length!==!!x.now.length).slice(0,12)
    .map(({r,old,now})=>({id:r.id,old,now,dpd:r.dpd,util:features[1].value(r),miss:r.x[3]*2,pd:r.p}));
  if(sum(reason.map(o=>o.primary.n))+pass.n!==rows.length||swap[2].n-swap[1].n!==pass.n-oldPass.n)throw Error('Policy totals disagree');
  return {oldPass,pass,swap,reason,multi,cases};
}
function frontier(rows,c){
  const eligible=rows.filter(r=>!hits(r,{...c,off:[...c.off,'pd']}).length);
  return Array.from({length:39},(_,i)=>{
    const cutoff=i+2;
    return {cutoff,...group(eligible.filter(r=>!rules.pd.hit(r,cutoff)))};
  });
}
// Four illustrative reason codes for reporting only. These flags do not change a decision.
const catalogue=['B01','B02','B03','B04'];
function reasonCode(status,business,owner){
  if(status!=='declined')return {primary:null,all:[]};
  const lowB=business==='low',lowP=owner==='low';
  const all=catalogue.filter((_,i)=>[business==='missing',lowB&&lowP,lowB,lowP][i]);
  return {primary:all[0]||'UNMAPPED',all};
}

// Separate first-payment cohorts. Hold old weights fixed, then change the mix.
function attribute(cells){
  const totals=[0,1].map(i=>sum(cells.map(x=>x.n[i])));
  if(cells.some(x=>x.n.some(n=>n<=0)))throw Error('No common support');
  const rate=[0,1].map(i=>sum(cells.map(x=>x.bad[i]))/totals[i]);
  const fixed=sum(cells.map(x=>x.n[0]/totals[0]*x.bad[1]/x.n[1]));
  return {cells,totals,rate,fixed,within:fixed-rate[0],mix:rate[1]-fixed};
}
function run(c={},data){
  c={...defaults,...c};
  validate(c);
  data=data||prepare();
  const {rows,coefficients,development,validation}=data.runs[c.model];
  const compare=models.map(key=>({key,...data.runs[key].validation}));
  const selected=compare.slice().sort((a,b)=>a.brier-b.brier)[0].key;
  const sorted=rows.slice().sort((a,b)=>a.p-b.p||a.id-b.id);
  const bands=Array.from({length:5},(_,i)=>({band:i+1,...group(sorted.slice(i*600,i*600+600))}));
  const impairment=impair(rows,c.down/100,c.lgd/100,c.ratio);
  if(Math.abs(impairment.ecl-sum(impairment.scenarios.map(s=>s.weight*s.ecl)))>.01)throw Error('ECL totals disagree');
  return {version:provenance.version,provenance,synthetic:true,inputs:c,baseline,
    cohorts:[['2022-12',41,6000],['2024-01',58,2500],['2025-02',73,3000]],
    profiles:data.profiles,compare,selected,coefficients,development,validation,oot:evaluate(rows),bands,
    policy:replay(rows,data.runs.full.rows,c),sweep:frontier(rows,c),impairment,
    fpd:attribute([{id:'new',n:[2500,4500],bad:[125,234]},{id:'returning',n:[7500,5500],bad:[75,66]}])};
}
return {catalogue,reasonCode,run,prepare,validate,models,rules,defaults,baseline,features,evaluate,hits,attribute,curve};
})();
if(typeof module!=='undefined'&&module.exports){
  module.exports=Studio;
  if(require.main===module){
    const path=process.argv[2];
    const options=path?JSON.parse(require('node:fs').readFileSync(path,'utf8')):{};
    if(!options||Array.isArray(options)||typeof options!=='object')throw Error('Supply a JSON object');
    console.log(JSON.stringify(Studio.run(options),null,2));
  }
}
