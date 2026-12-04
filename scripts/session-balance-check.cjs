const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
let state;const requests=[];const exportsObject={};
const code=ts.transpileModule(fs.readFileSync('src/store/session.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(code,{exports:exportsObject,fetch:()=>new Promise(resolve=>requests.push(resolve)),require:id=>id==='zustand'?{create:fn=>{const set=update=>Object.assign(state,update);state=fn(set,()=>state);return {setState:set}}}:{DEFAULT_CURRENCY:'USDT',isCurrency:()=>true}});
const respond=(index,balances)=>requests[index]({ok:true,json:async()=>({user:{id:'test'},balances})});
(async()=>{
 state.setBalance('USDT','100');
 const first=state.refresh();state.setBalance('USDT','120');respond(0,{USDT:'100',ETH:'0.5'});await first;
 assert.equal(state.balances.USDT,'120');assert.equal(state.balances.ETH,'0.5');
 const old=state.refresh(),fresh=state.refresh();respond(2,{USDT:'119'});await fresh;respond(1,{USDT:'120'});await old;assert.equal(state.balances.USDT,'119');
 const duringBet=state.refresh();state.setBalance('USDT','118');respond(3,{USDT:'119'});await duringBet;assert.equal(state.balances.USDT,'118');
 console.log('Balance checks passed: cash-out credit, subsequent bet debit, independent currencies, and out-of-order refreshes.');
})().catch(error=>{console.error(error);process.exitCode=1});
