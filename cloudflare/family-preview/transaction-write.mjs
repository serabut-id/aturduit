const prefix = 'AturDuitTxn_';
const bootstrapPrefix = 'AturDuitLegacy_';

export function transactionRevisions(namedRanges, sheetId) {
  return new Map(namedRanges.filter(({name,range})=>
    name.startsWith(prefix) && range.sheetId === sheetId && range.startColumnIndex === 6 &&
    range.endColumnIndex === 7 && range.endRowIndex === range.startRowIndex+1
  ).map(range=>[range.range.startRowIndex,range]));
}

export async function transactionUpdate(sheetId, rowIndex, original, next, revision) {
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(original[6]));
  const key = Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  const name = prefix+key;
  const range = {sheetId,startRowIndex:rowIndex,endRowIndex:rowIndex+1,startColumnIndex:6,endColumnIndex:7};
  const requests = [];
  if (revision) {
    if (revision.name !== name) throw new Error('Transaksi sudah berubah. Muat ulang Aktivitas.');
    // Require the exact revision to still exist before replacing it.
    const namedRangeId = revision.namedRangeId;
    requests.push({updateNamedRange:{namedRange:{namedRangeId,name},fields:'name'}});
    requests.push({deleteNamedRange:{namedRangeId}});
  } else {
    // Keep this marker so a late first edit can never bootstrap the same row again.
    const legacy = bootstrapPrefix+key;
    requests.push({addNamedRange:{namedRange:{namedRangeId:legacy,name:legacy,range}}});
  }
  requests.push({addNamedRange:{namedRange:{namedRangeId:prefix+crypto.randomUUID(),name,range}}});
  requests.push({updateCells:{
    start:{sheetId,rowIndex,columnIndex:0},
    fields:'userEnteredValue',
    rows:[{values:next.map(value=>({userEnteredValue:typeof value === 'number'
      ? {numberValue:value} : {stringValue:value}}))}]
  }});
  return requests;
}
