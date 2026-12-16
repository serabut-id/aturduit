import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});
vm.runInContext(readFileSync('apps-script/Code.gs','utf8'),ctx);
const date='2026-12-15';
const old={rows:[{kind:'Income',date,amount:100},{kind:'Savings',date,amount:20},{kind:'Income',businessTransfer:true,date,amount:40}],
 business:[{kind:'income',date,amount:200},{kind:'expense',date,amount:50},{kind:'transfer',date,amount:40}]};
function balance(events=[]){return ctx.walletSnapshot_({...old,walletEvents:events},date)}
const event=(kind,wallet,amount)=>({date,kind,wallet,amount});
test('legacy mirror, savings and transfers are not revenue',()=>{
 const s=balance();
 assert.equal(s.family,120);assert.equal(s.business,110);assert.equal(s.saved,20);
 assert.equal(s.income,300);assert.equal(s.expense,50);
});
test('round trips conserve cash and isolate capital, savings and loan principal',()=>{
 const events=[event('capital','family',50),event('transfer','business',10),event('save','business',25),
 event('withdraw','family',10),event('loan','business',40),event('return','family',15)];
 const s=balance(events);
 assert.equal(s.family,115);assert.equal(s.business,100);assert.equal(s.saved,35);
 assert.equal(s.family+s.business+s.saved,250);assert.equal(s.capital,50);
 assert.equal(s.owed.family,25);assert.equal(s.income-s.expense,250);
});
test('invalid withdrawals, transfers and repayments fail',()=>{
 for(const e of [event('withdraw','family',21),event('transfer','business',111),event('return','family',10),event('capital','business',2)])
 assert.throws(()=>ctx.checkWalletEvent_(old,e));
});

test('wallet retry writes one physical record and refuses changed payloads',()=>{
 const sandbox=vm.createContext({});
 vm.runInContext(readFileSync('apps-script/Code.gs','utf8'),sandbox);
 const stored=[];
 const table={getLastRow:()=>stored.length+1,getRange:(row,col,height,width)=>({
   getValues:()=>row===1?[['ID','Tanggal','Jenis','Dompet','Rupiah','Catatan JSON']]:stored,
   setValues:values=>stored.push(...values)
 })};
 const access={sheet:{getSheetByName:()=>table}};
 sandbox.date_=d=>d;
 sandbox.readState_=a=>({...old,today:date,businessEnabled:true,walletEvents:sandbox.readWallets_(a)});
 const e={...event('transfer','family',25),id:'12345678-abcd-1234-abcd-123456789abc',note:'=test'};
 sandbox.saveWallet_(access,e);
 sandbox.saveWallet_(access,e);
 assert.equal(stored.length,1);
 assert.equal(stored[0][5],'"=test"');
 assert.throws(()=>sandbox.saveWallet_(access,{...e,amount:50}),/ID sudah/);
 assert.equal(stored.length,1);
});
test('prior month remains in cash, excludes internal and external debt from income',()=>{
 const s=ctx.walletSnapshot_({...old,walletEvents:[event('borrow','family',90),event('repay','family',15),
 event('lend','business',45),event('collect','business',25)]},'2027-01-31');
 assert.equal(s.income,0);assert.equal(s.expense,0);
 assert.equal(s.family,195);assert.equal(s.business,90);
 assert.equal(s.debt.family,75);assert.equal(s.receivable.business,20);
});
