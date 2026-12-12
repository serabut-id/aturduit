import { qrisStaticToDynamic } from './qris-converter.mjs';

const encoder = new TextEncoder();
let keys;
let keysExpire = 0;

function decode(segment) {
  const base64 = segment.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

async function googleIdentity(token, clientId) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, claims, signature] = parts;
  const decoder = new TextDecoder();
  const data = JSON.parse(decoder.decode(decode(header)));
  if (data.alg !== 'RS256' || typeof data.kid !== 'string') return null;
  if (!keys || Date.now() >= keysExpire) {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
    if (!response.ok) throw new Error('Google keys unavailable');
    keys = (await response.json()).keys;
    const age = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] || 60);
    keysExpire = Date.now() + Math.min(age, 3600) * 1000;
  }
  const jwk = keys.find(key => key.kid === data.kid && key.kty === 'RSA');
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    'jwk', jwk, {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}, false, ['verify']
  );
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(signature), encoder.encode(header+'.'+claims))) return null;
  const identity = JSON.parse(decoder.decode(decode(claims)));
  if (!clientId || identity.aud !== clientId ||
      !['accounts.google.com','https://accounts.google.com'].includes(identity.iss) ||
      !Number.isSafeInteger(identity.exp) || identity.exp*1000 <= Date.now() ||
      identity.email_verified !== true || typeof identity.email !== 'string') return null;
  const email = identity.email.toLowerCase();
  if (!email.endsWith('@gmail.com') && identity.hd !== email.split('@')[1]) return null;
  const name = typeof identity.name === 'string' ? identity.name.trim().slice(0,120) : '';
  return {email,name};
}

function respond(status, data) {
  return Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
}

async function readBody(request) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let bytes = 0;
  let body = '';
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) return body + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 16384) return null;
      body += decoder.decode(value,{stream:true});
    }
  } finally {
    void reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}

async function api(request, env) {
  if (request.method !== 'POST' || request.headers.get('Origin') !== new URL(request.url).origin) {
    return respond(403,{error:'Permintaan ditolak.'});
  }
  const token = request.headers.get('Authorization')?.match(/^Bearer ([\w.-]{1,4096})$/)?.[1];
  let identity;
  try {
    identity = token && await googleIdentity(token,env.GOOGLE_CLIENT_ID);
  } catch {
    return respond(401,{error:'Sesi Google tidak dapat diverifikasi.'});
  }
  if (!identity) return respond(401,{error:'Masuk kembali dengan Google.'});
  const {email,name} = identity;
  let data;
  try {
    const body = await readBody(request);
    if (body === null) return respond(413,{error:'Permintaan terlalu besar.'});
    data = JSON.parse(body);
    if (!data || !['loadAturDuit','saveAturDuit','createDonationQris','getWorkspaceAccess'].includes(data.method) || !Array.isArray(data.args)) {
      return respond(400,{error:'Permintaan tidak valid.'});
    }
  } catch {
    return respond(400,{error:'Permintaan tidak valid.'});
  }

  const donation = data.method === 'createDonationQris';
  const [amount] = data.args;
  if (donation && (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000)) {
    return respond(400,{error:'Masukkan nominal Rp1 hingga Rp10.000.000.'});
  }

  try {
    const method = donation ? 'getWorkspaceAccess' : data.method;
    const args = donation ? [] : data.args;
    const key = await crypto.subtle.importKey(
      'raw',encoder.encode(env.ATURDUIT_BACKEND_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']
    );
    async function callBackend(action, parameters) {
      const payload = JSON.stringify({email,method:action,args:parameters,time:Date.now()});
      const signed = new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(payload)));
      const signature = Array.from(signed, byte=>byte.toString(16).padStart(2,'0')).join('');
      const response = await fetch(env.ATURDUIT_BACKEND_URL,{
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({payload,signature})
      });
      if (!response.ok) throw new Error('Apps Script unavailable');
      return response.json();
    }
    let result = await callBackend(method,args);
    if (method === 'getWorkspaceAccess' && !result.ok && result.error === 'Aksi tidak tersedia.') {
      result = await callBackend('loadAturDuit',[]);
      if (result.ok) {
        const {role,email,workspaceNames} = result.data;
        result.data = {role,email,workspaceNames:{family:workspaceNames?.family}};
      }
    }
    if (!result.ok) return respond(400,{error:result.error || 'Permintaan tidak dapat diproses.'});
    if (!donation) {
      if (name && result.data?.email === email && method !== 'getWorkspaceAccess') {
        result.data.profileName = name;
      }
      return respond(200,{data:result.data});
    }
    if (!['owner','editor'].includes(result.data?.role)) {
      return respond(403,{error:'Akun ini tidak punya akses ke menu Donasi.'});
    }
    if (!env.QRIS_STATIC) return respond(503,{error:'QRIS donasi belum dikonfigurasi.'});
    try {
      return respond(200,{data:{qrString:qrisStaticToDynamic(env.QRIS_STATIC,amount)}});
    } catch {
      return respond(503,{error:'Konfigurasi QRIS donasi tidak valid.'});
    }
  } catch {
    return respond(502,{error:'AturDuit belum bisa terhubung ke Google Sheets. Coba lagi.'});
  }
}

export default {
  fetch(request,env) {
    return new URL(request.url).pathname === '/api/aturduit'
      ? api(request,env)
      : env.ASSETS.fetch(request);
  }
};
