  const googleSessionKey = 'aturduit.identitySession';
  const lastSignInKey = 'aturduit.lastSignIn';
  let googleToken;
  let googleTokenExpiresAt = 0;
  function restoreGoogleSession() {
    try {
      const session = JSON.parse(sessionStorage.getItem(googleSessionKey));
      if (typeof session?.token === 'string' && session.token &&
          Number.isFinite(session.expiresAt) && session.expiresAt > Date.now() &&
          session.clientId === googleConfig.clientId) {
        googleToken = session.token;
        googleTokenExpiresAt = session.expiresAt;
      } else {
        sessionStorage.removeItem(googleSessionKey);
      }
    } catch {
      // Login still works in browsers that block session storage.
    }
  }

  function rememberGoogleSession(response) {
    googleToken = response.credential;
    googleTokenExpiresAt = Date.now() + 55 * 60 * 1000;
    try {
      if (googleTokenExpiresAt) {
        sessionStorage.setItem(googleSessionKey, JSON.stringify({
          token: googleToken,
          expiresAt: googleTokenExpiresAt,
          clientId: googleConfig.clientId
        }));
      } else {
        sessionStorage.removeItem(googleSessionKey);
      }
    } catch {
      // The token remains available in memory for this page.
    }
  }

  function clearGoogleSession() {
    googleToken = undefined;
    googleTokenExpiresAt = 0;
    try {
      sessionStorage.removeItem(googleSessionKey);
    } catch {
      // The in-memory session is already cleared.
    }
  }

  function expiredGoogleSession() {
    clearGoogleSession();
    setGoogleLoading();
    return new Error('Sesi Google berakhir. Masuk kembali lalu ulangi tindakan.');
  }
  function rpc(method, args) {
    if (!googleConfig) {
      return new Promise((resolve, reject) => {
        google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[method](...args);
      });
    }
    return runAppsScript(method, args);
  }
  async function runAppsScript(method, args) {
    if (!googleToken) throw new Error('Masuk dengan akun Google yang diberi akses.');
    if (googleTokenExpiresAt && googleTokenExpiresAt <= Date.now()) throw expiredGoogleSession();
    const response = await fetch('/api/aturduit',{
      method:'POST',
      headers:{Authorization:'Bearer '+googleToken,'Content-Type':'application/json'},
      body:JSON.stringify({method,args})
    });
    if (response.status === 401) throw expiredGoogleSession();
    const result = await response.json();
    if (!response.ok || !result.data) {
      const error = new Error(result.error || 'Data AturDuit gagal dimuat.');
      error.rejected = response.status >= 400 && response.status < 500;
      throw error;
    }
    return result.data;
  }
