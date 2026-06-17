// Firebase auth via REST API — no SDK, no bundler, no CSP issues
// Uses chrome.identity.launchWebAuthFlow with Firebase's web OAuth client

const FIREBASE_API_KEY = 'AIzaSyDD2S4QrJ99N6SUBcmEWGQAYGfu_dm4EQ4';

export async function signInWithGoogle() {
  const oauthToken = await new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!token) {
        reject(new Error('No access token received'));
      } else {
        resolve(token);
      }
    });
  });

  const redirectUrl = chrome.identity.getRedirectURL();

  // Exchange Google token for Firebase token
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${FIREBASE_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        postBody: `access_token=${oauthToken}&providerId=google.com`,
        requestUri: redirectUrl,
        returnIdpCredential: true,
        returnSecureToken: true,
      }),
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Sign-in failed');
  }

  const data = await res.json();

  await chrome.storage.local.set({
    userId: data.localId,
    userEmail: data.email,
    displayName: data.displayName || data.email,
    photoUrl: data.photoUrl || null,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    tokenExpiry: Date.now() + parseInt(data.expiresIn) * 1000,
  });

  return {
    userId: data.localId,
    email: data.email,
    displayName: data.displayName || data.email,
    photoUrl: data.photoUrl || null,
  };
}

export async function signOut() {
  await chrome.storage.local.remove([
    'userId', 'userEmail', 'displayName', 'photoUrl',
    'idToken', 'refreshToken', 'tokenExpiry',
  ]);
}

export async function getAuthState() {
  return new Promise(resolve => {
    chrome.storage.local.get(
      ['userId', 'userEmail', 'displayName', 'photoUrl', 'tokenExpiry', 'refreshToken'],
      async (result) => {
        if (!result.userId) return resolve(null);

        if (result.tokenExpiry && Date.now() > result.tokenExpiry - 5 * 60 * 1000) {
          const ok = await refreshToken(result.refreshToken);
          if (!ok) return resolve(null);
        }

        resolve({
          userId: result.userId,
          email: result.userEmail,
          displayName: result.displayName,
          photoUrl: result.photoUrl,
        });
      }
    );
  });
}

async function refreshToken(token) {
  if (!token) return false;
  try {
    const res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${FIREBASE_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: token }),
      }
    );
    if (!res.ok) return false;
    const data = await res.json();
    await chrome.storage.local.set({
      idToken: data.id_token,
      refreshToken: data.refresh_token,
      tokenExpiry: Date.now() + parseInt(data.expires_in) * 1000,
    });
    return true;
  } catch {
    return false;
  }
}
