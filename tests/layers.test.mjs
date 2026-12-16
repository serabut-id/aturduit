import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {familyService} from '../cloudflare/family-preview/service.mjs';

const domain = vm.createContext({});
vm.runInContext(readFileSync('cloudflare/dashboard/domain.js','utf8'),domain);
test('Monthly balance excludes other periods and deducts savings',()=>{
  const rows = ['Income','Expense','Savings','Income'].map((kind,i)=>({
    kind,date:i===3?'2026-11-02':'2026-12-02',amount:[100,20,30,50][i],category:'Food'
  }));
  const result = domain.monthSummary(rows,'2026-12');
  assert.equal(result.cash,50);
  assert.equal(result.categories.get('Food'),20);
});
test('End of month and limit threshold',()=>{
  const plan = {id:'a',due:'2024-01-31',repeat:'monthly'};
  assert.equal(domain.occurrences(plan,'2024-02')[0].due,'2024-02-29');
  assert.equal(domain.budgetState(80,100)[0],'near');
});
test('Migration preview rejects writes before network',async()=>{
  const service = familyService({readOnly:true},()=>{throw Error('unexpected token read')});
  await assert.rejects(service.createFamily('test'),/hanya bisa dilihat/);
});

test('Business plans ignore family cash',()=>{
  const ctx = vm.createContext({});
  for (const name of ['state','domain']) vm.runInContext(readFileSync('cloudflare/dashboard/'+name+'.js','utf8'),ctx);
  vm.runInContext(`
    activeWorkspace='business';
    syncState({today:'2026-12-01',rows:[{kind:'Income',date:'2026-12-01',amount:100}],
      plans:[{id:'a',workspace:'business',due:'2026-12-02',amount:80}],budgets:[]});
  `,ctx);
  assert.equal(vm.runInContext("planSummary('2026-12',monthSummary(rows,'2026-12').cash).shortfall",ctx),80);
  assert.equal(vm.runInContext("planSummary('2026-12',businessCash('2026-12-31')).shortfall",ctx),80);
});

test('Editors can maintain categories but only owners control workspace identity and activation',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(readFileSync('apps-script/Code.gs','utf8'),ctx);
  let saved;
  const access={role:'editor',properties:{getProperty:()=>saved,setProperty:(_,value)=>saved=value}};
  const payload={family:'Keluarga',business:'Serabut Store',businessEnabled:true,
    income:'A',expense:'B',borrow:'C',repay:'D',lend:'E',collect:'F'};
  for(const change of [{family:'Baru'},{business:'Baru'},{businessEnabled:false}])
    assert.throws(()=>ctx.saveWorkspaces_(access,{...payload,...change}),/pemilik/);
  assert.equal(saved,undefined);
  ctx.saveWorkspaces_(access,payload);
  assert.deepEqual(JSON.parse(saved).categories.expense,['B']);
  ctx.saveWorkspaces_({...access,role:'owner'},{...payload,businessEnabled:false});
  assert.equal(JSON.parse(saved).businessEnabled,false);
});

test('Owner sees every permission page',async t=>{
  const service=familyService({},()=> 'test');
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/permissions')) return Response.json(url.includes('pageToken=a%2Bb')
      ? {permissions:[{role:'reader'}]} : {permissions:[{role:'owner'}],nextPageToken:'a+b'});
    if(url.includes('/values/')) return Response.json({});
    return Response.json({id:'x',ownedByMe:true,mimeType:'application/vnd.google-apps.spreadsheet',
      appProperties:{aturduitFamily:'ready'},capabilities:{canEdit:false}});
  });
  assert.equal((await service.openFamily('x')).acl.permissions.length,2);
});

test('Invalid sessions never reach the Worker',async t=>{
  const service=familyService({dashboardPath:'/',clientId:'app'});
  const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  t.after(()=>previous?Object.defineProperty(globalThis,'sessionStorage',previous):delete globalThis.sessionStorage);
  t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected request'));
  for(const expiresAt of [undefined,null,0,'invalid',String(Date.now()+60000)]){
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
      getItem:()=>JSON.stringify({clientId:'app',token:'test',expiresAt})}});
    assert.equal(await service.loadExistingWorkspace(),null);
  }
});

test('Retry after lost append response reuses the saved row',async t=>{
  const service=familyService({},()=> 'test');
  const rows=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url.includes(':append')){
      rows.push(...JSON.parse(options.body).values);
      throw Error('connection lost');
    }
    return Response.json({values:rows});
  });
  const file={id:'family'};
  const row=['2026-12-01','Pengeluaran','A','','',25000];
  await assert.rejects(service.appendTransaction(file,row),/connection lost/);
  await service.appendTransaction(file,row);
  assert.equal(rows.length,1);
});

test('Dashboard commands preserve revisions, enforce amount limits and remove form-only fields',()=>{
  const ctx=vm.createContext({});
  for(const name of ['state','domain','commands'])
    vm.runInContext(readFileSync('cloudflare/dashboard/'+name+'.js','utf8'),ctx);
  vm.runInContext("editing={id:'x',rev:'v2'};businessRows=[{id:'a',date:'2026-11-01',kind:'income',amount:100}]",ctx);
  assert.deepEqual({...ctx.transactionCommand({amount:'1.000',categoryChoice:'x'})},{amount:1000,id:'x',rev:'v2'});
  assert.equal(ctx.transactionCommand({amount:'0'}),null);
  assert.equal(ctx.businessCommand({amount:'101',date:'2026-12-01'},'transfer','b'),null);
  assert.equal(ctx.businessCommand({amount:'100',date:'2026-12-01'},'transfer','b').amount,100);
  assert.equal(vm.runInContext("validDonation(10000001)",ctx),false);
  assert.equal(ctx.planCommand({repeat:'once',due:'2026-12-01',end:'2027-01-01'}).payload.end,'');
});
