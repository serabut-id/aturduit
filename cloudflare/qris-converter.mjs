// Converter dari serabut-web/gas/qris-converter.gs.
// CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF) — dipakai tag 63 QRIS
function qrisCrc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
  }
  return ('0000' + crc.toString(16).toUpperCase()).slice(-4);
}

// Parse payload EMVCo jadi array [{id, value}] — throw jika struktur rusak
function qrisParseTLV(payload) {
  const tags = [];
  let i = 0;
  while (i < payload.length) {
    const id = payload.substr(i, 2);
    const lenStr = payload.substr(i + 2, 2);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) throw new Error('QRIS tidak valid (struktur TLV rusak)');
    const len = parseInt(lenStr, 10);
    if (i + 4 + len > payload.length) throw new Error('QRIS tidak valid (panjang tag ' + id + ' melebihi data)');
    tags.push({ id: id, value: payload.substr(i + 4, len) });
    i += 4 + len;
  }
  return tags;
}

// Konversi QRIS statis → dinamis dengan nominal (IDR, integer > 0)
// Return string QRIS dinamis siap di-encode jadi QR code
export function qrisStaticToDynamic(qrisStatic, amount) {
  const amt = Number(amount);
  if (!isFinite(amt) || amt <= 0 || Math.floor(amt) !== amt) throw new Error('Nominal tidak valid');

  const src = String(qrisStatic || '').trim();
  if (src.length < 20) throw new Error('QRIS statis tidak valid (terlalu pendek)');

  // Validasi CRC string asli (4 hex terakhir, dihitung atas payload + "6304")
  if (qrisCrc16(src.slice(0, -4)) !== src.slice(-4).toUpperCase()) {
    throw new Error('QRIS statis tidak valid (CRC salah)');
  }

  const tags = qrisParseTLV(src);
  if (!tags.some(function (t) { return t.id === '58'; })) {
    throw new Error('QRIS tidak valid (tag 58 tidak ditemukan)');
  }

  const out = [];
  tags.forEach(function (t) {
    if (t.id === '54' || t.id === '63') return;           // buang nominal lama & CRC lama
    if (t.id === '01') { out.push({ id: '01', value: '12' }); return; } // statis → dinamis
    if (t.id === '58') out.push({ id: '54', value: String(amt) });      // nominal sebelum country code
    out.push(t);
  });

  let payload = out.map(function (t) {
    return t.id + ('0' + t.value.length).slice(-2) + t.value;
  }).join('');
  payload += '6304';
  return payload + qrisCrc16(payload);
}
