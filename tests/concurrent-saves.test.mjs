import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { transactionRevisions, transactionUpdate } from '../cloudflare/family-preview/transaction-write.mjs';

const backend = readFileSync(new URL('../apps-script/Code.gs',import.meta.url),'utf8');

function dashboard({onRead = ()=>{},onWrite = ()=>{}} = {}) {
  let held = false;
  let uuid = 0;
  let reads = 0;
  let writes = 0;
  const versions = new Map();
  const lock = {
    waitLock() {
      assert.equal(held,false);
      held = true;
    },
    tryLock() {
      this.waitLock();
      return true;
    },
    releaseLock() {
      assert.equal(held,true);
      held = false;
    }
  };
  const context = vm.createContext({
    console:{warn(){}},
    LockService:{getScriptLock:()=>lock},
    SpreadsheetApp:{flush:()=>assert.equal(held,true)},
    Utilities:{getUuid:()=>String(++uuid)}
  });
  vm.runInContext(backend,context);
  context.access_ = ()=>({
    role:'owner',
    properties:{
      getProperty:key=>versions.get(key),
      setProperty:(key,value)=>versions.set(key,value)
    }
  });
  context.saveTransaction_ = ()=>{
    assert.equal(held,true);
    onWrite();
    writes++;
  };
  context.readState_ = ()=>{
    assert.equal(held,false);
    const state = {count:writes};
    onRead(++reads,context);
    return state;
  };
  return {context,save:()=>context.saveFor_('owner@example.com','transaction',{}),isLocked:()=>held};
}

test('save flushes under lock and reads the dashboard after release',()=>{
  const app = dashboard();
  assert.deepEqual(app.save(),{count:1});
  assert.equal(app.isLocked(),false);
});

test('a concurrent commit invalidates the dashboard read without replaying either write',()=>{
  const app = dashboard({onRead(read,context){
    if (read === 1) context.saveFor_('owner@example.com','transaction',{});
  }});
  assert.deepEqual(app.save(),{count:2});
  assert.equal(app.isLocked(),false);
});

test('a committed write requests a refresh when its dashboard read fails',()=>{
  const app = dashboard({onRead(){throw new Error('read failed');}});
  assert.equal(app.save().refreshRequired,true);
  assert.equal(app.isLocked(),false);
});

test('a rejected write releases the lock and skips the dashboard read',()=>{
  const app = dashboard({onWrite(){throw new Error('write failed');},onRead(){assert.fail();}});
  assert.throws(app.save,/write failed/);
  assert.equal(app.isLocked(),false);
});

test('family edits bootstrap once, then require and replace the exact prior revision',async ()=>{
  const original = ['2026-12-07','Pengeluaran','Uji','','Awal',100,'legacy-id','plan'];
  const next = [...original];
  next[4] = '=literal note';
  const first = await transactionUpdate(0,1,original,next);
  const competingFirst = await transactionUpdate(0,1,original,next);
  assert.equal(first[0].addNamedRange.namedRange.namedRangeId,competingFirst[0].addNamedRange.namedRange.namedRangeId);
  const revision = first[1].addNamedRange.namedRange;
  assert.equal(transactionRevisions([first[0].addNamedRange.namedRange,revision],0).get(1),revision);
  const edit = await transactionUpdate(0,1,original,next,revision);
  assert.equal(edit[0].updateNamedRange.namedRange.namedRangeId,revision.namedRangeId);
  assert.equal(edit[1].deleteNamedRange.namedRangeId,revision.namedRangeId);
  assert.notEqual(edit[2].addNamedRange.namedRange.namedRangeId,revision.namedRangeId);
  const cells = edit[3].updateCells.rows[0].values;
  assert.deepEqual(cells[4],{userEnteredValue:{stringValue:'=literal note'}});
  assert.deepEqual(cells[5],{userEnteredValue:{numberValue:100}});
  assert.deepEqual(cells[7],{userEnteredValue:{stringValue:'plan'}});
});
