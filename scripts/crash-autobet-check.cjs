// Offline component harness: no server calls and no wagers.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
function compile(path, require) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require });
  return exports;
}
const money = compile('src/lib/currencies.ts', () => ({}));
function harness() {
  let slots = [], cursor = 0, effects = [], dirty = true, tree;
  const session = { user: { username: 'test' }, balances: { USDT: '100' }, currency: 'USDT', openAuth() {} };
  const messages = [], bets = [];
  const same = (a,b) => a && b && a.length === b.length && a.every((v,i) => Object.is(v,b[i]));
  const react = {
    useState(initial) { const i=cursor++; if (!(i in slots)) slots[i]=initial; return [slots[i], value=>{const next=typeof value==='function'?value(slots[i]):value;if(!Object.is(next,slots[i])){slots[i]=next;dirty=true;}}]; },
    useRef(initial) {const i=cursor++;return slots[i] ??= {current:initial};},
    useMemo(fn,deps) {const i=cursor++;if(!slots[i]||!same(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value;},
    useCallback(fn,deps) {return react.useMemo(()=>fn,deps);},
    useEffect(fn,deps) {const i=cursor++;if(!slots[i]||!same(slots[i].deps,deps)){slots[i]={deps};effects.push(fn);}},
  };
  const jsx=(type,props)=>({type,props});
  const {CrashControls}=compile('src/components/games/crash/CrashControls.tsx', id=>{
    if(id==='react')return react;
    if(id==='react/jsx-runtime')return {jsx,jsxs:jsx};
    if(id.includes('currencies'))return money;
    if(id.includes('session'))return {useSession:fn=>fn(session)};
    if(id.includes('toast'))return {toast:{info:m=>messages.push(m),error:m=>messages.push(m)}};
    if(id.includes('constants'))return {HOUSE_EDGE:.01};
    if(id.includes('utils'))return {cn:()=>'',formatMultiplier:n=>n+'x'};
    return {Button:'Button',Tabs:'Tabs'};
  });
  const props={phase:'betting',roundId:'1',mode:'auto',multiplier:1,hasBet:false,myBet:null,busy:false,lastOutcome:null,onBet:async req=>{bets.push(req);return true;},onCashout:async()=>{}};
  function render() {dirty=true;let n=0;while(dirty){assert.ok(n++<30,'render loop');dirty=false;cursor=0;effects=[];tree=CrashControls(props);effects.forEach(fn=>fn());}return tree;}
  function nodes(node=tree) {if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(n=>nodes(n));return [node,...nodes(node.props?.children ?? null)];}
  function field(label,value) {const n=nodes().find(n=>n.props?.ariaLabel===label);assert.ok(n,label);n.props.onChange(value);render();}
  function click(label) {const target=label==='Start Auto Bet'?'Run':label==='Stop Auto Bet'?'Stop':label;const n=nodes().filter(n=>n.props?.children===target && n.props.onClick).at(-1);assert.ok(n,label);assert.ok(!n.props.disabled,label+' disabled');n.props.onClick();render();}
  async function flush() {await new Promise(resolve=>setImmediate(resolve));render();}
  function outcome(payout,won=true) {props.phase='crashed';props.lastOutcome={roundId:props.roundId,payout,won,multiplier:2};render();}
  function next(id) {props.phase='betting';props.roundId=id;render();}
  function runScript(name) { const row=nodes().find(n=>Array.isArray(n.props?.children)&&n.props.children[0]?.props?.children===name&&n.props.children[2]?.props?.children==='Run');assert.ok(row,name);row.props.children[2].props.onClick();render(); }
  function stat(label) {return nodes().find(n=>n.props?.label===label&&'value' in n.props)?.props.value;}
  render();assert.equal(nodes().filter(n=>n.props?.children==='Run').length,3);assert.ok(!nodes().some(n=>n.props?.ariaLabel==='Number of bets'));click('Add a script');return {props,render,field,click,flush,outcome,next,stat,bets,messages,nodes,session,runScript};
}
(async()=>{
  let h=harness();h.field('Number of bets','2');h.field('Stop on win','0');h.field('Stop on loss','0');h.click('Start Auto Bet');await h.flush();assert.equal(h.bets.length,1);h.render();assert.equal(h.bets.length,1);h.outcome('2.12345678');assert.equal(h.stat('Profit'),'1.12');h.next('2');await h.flush();assert.equal(h.bets.length,2);h.outcome('0',false);h.next('3');await h.flush();assert.equal(h.bets.length,2);assert.equal(h.stat('Played'),'2');
  h=harness();h.field('Stop on loss','1');h.click('Start Auto Bet');await h.flush();assert.equal(h.bets.length,0);assert.ok(h.messages.some(m=>m.includes('next bet')));
  h=harness();h.field('Stop on win','1');h.click('Start Auto Bet');await h.flush();h.outcome('2');h.next('2');await h.flush();assert.equal(h.bets.length,1);
  h=harness();let resolve;h.props.onBet=req=>{h.bets.push(req);return new Promise(r=>resolve=r);};h.render();h.click('Start Auto Bet');h.click('Stop Auto Bet');assert.ok(h.nodes().some(n=>n.props?.children==='Wait'&&n.props.disabled));resolve(true);await h.flush();h.outcome('2');assert.equal(h.stat('Played'),'1');assert.equal(h.stat('Profit'),'1.00');h.next('2');await h.flush();assert.equal(h.bets.length,1);
  h=harness();h.click('Start Auto Bet');await h.flush();h.props.lastOutcome={roundId:'older',payout:'999',won:true,multiplier:999};h.render();assert.equal(h.stat('Played'),'0');h.outcome('0',false);h.props.mode='manual';h.next('2');await h.flush();assert.equal(h.bets.length,1);
  h=harness();let progression=h.nodes().find(n=>n.props?.label==='On loss');progression.props.onModeChange('increase');h.render();h.click('Start Auto Bet');await h.flush();h.outcome('0',false);h.next('2');await h.flush();assert.equal(h.bets[1].stake,'2.00');h.outcome('4');h.next('3');await h.flush();assert.equal(h.bets[2].stake,'1.00');
  h=harness();h.props.onBet=async()=>false;h.render();h.click('Start Auto Bet');await h.flush();assert.ok(h.messages.some(m=>m.includes('could not be placed')));
  h=harness();let late;h.props.onBet=req=>{h.bets.push(req);return new Promise(r=>late=r);};h.render();h.click('Start Auto Bet');h.outcome('2');late(true);await h.flush();assert.equal(h.stat('Played'),'1');
  h=harness();h.runScript('Martingale');await h.flush();h.outcome('0',false);h.next('2');await h.flush();assert.equal(h.bets[1].stake,'2.00');h.outcome('4');h.next('3');await h.flush();assert.equal(h.bets[2].stake,'1.00');
  h=harness();h.runScript('Payout Martingale');await h.flush();h.outcome('0',false);h.next('2');await h.flush();assert.equal(h.bets[1].stake,'1.00');assert.equal(h.bets[1].autoCashout,4);h.outcome('4');h.next('3');await h.flush();assert.equal(h.bets[2].autoCashout,2);
  console.log('Crash auto-bet checks passed: finite runs, zero limits, exact payout accounting, duplicate updates, pre-bet loss limit, profit stop, in-flight stop, stale outcomes, and mode changes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
