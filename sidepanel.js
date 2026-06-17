import { signInWithGoogle, signOut, getAuthState } from './auth.js';

const API_URL = 'https://describeperfect.com/api/summarize';
// const API_URL = 'http://localhost:3000/api/summarize';
const CREDITS_URL = 'https://describeperfect.com/api/credits?source=timesave';
const CHECKOUT_URL = 'https://describeperfect.com/api/timesave/checkout';
const PORTAL_URL = 'https://describeperfect.com/api/timesave/portal';

// ── State ──────────────────────────────────────────────────────────────────────

let currentVideoId = null;
let currentUrl = null;
let currentUser = null;
let progressInterval = null;
let currentProgress = 0;

// ── DOM refs ───────────────────────────────────────────────────────────────────

const states = {
  idle:    document.getElementById('state-idle'),
  ready:   document.getElementById('state-ready'),
  loading: document.getElementById('state-loading'),
  result:  document.getElementById('state-result'),
  error:   document.getElementById('state-error'),
};

function showState(name) {
  Object.entries(states).forEach(([key, el]) => {
    el.classList.toggle('hidden', key !== name);
  });
  // Hide upgrade button whenever we leave error state
  if (name !== 'error') {
    document.getElementById('btn-upgrade').classList.add('hidden');
  }
}

// ── Progress ───────────────────────────────────────────────────────────────────

function setProgress(value) {
  currentProgress = value;
  const bar = document.getElementById('progress-bar');
  const pct = document.getElementById('progress-pct');
  if (bar) bar.style.width = `${value}%`;
  if (pct) pct.textContent = `${Math.round(value)}%`;
}

function startProgressAnimation(from, to, durationMs) {
  if (progressInterval) clearInterval(progressInterval);
  const actualFrom = Math.max(from, currentProgress);
  if (actualFrom >= to) return;
  const steps = 20;
  const increment = (to - actualFrom) / steps;
  const intervalMs = durationMs / steps;
  let current = actualFrom;
  progressInterval = setInterval(() => {
    current += increment;
    if (current >= to) {
      current = to;
      clearInterval(progressInterval);
      progressInterval = null;
    }
    setProgress(Math.round(current));
  }, intervalMs);
}

function resetProgress() {
  if (progressInterval) clearInterval(progressInterval);
  progressInterval = null;
  currentProgress = 0;
  setProgress(0);
}

// ── Utilities ──────────────────────────────────────────────────────────────────

function extractVideoId(url) {
  const match = url?.match(/(?:v=|\/shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function thumbUrl(videoId) {
  return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Auth UI ────────────────────────────────────────────────────────────────────

async function initAuth() {
  currentUser = await getAuthState();
  renderAuthHeader();
  loadCredits();
}

function renderAuthHeader() {
  const area = document.getElementById('auth-area');
  if (!currentUser) {
    area.innerHTML = `
      <span id="credits-badge" class="credits-badge">…</span>
      <button class="btn-signin" id="btn-signin">Sign in</button>
    `;
    document.getElementById('btn-signin').addEventListener('click', handleSignIn);
  } else {
    const initial = (currentUser.displayName || currentUser.email || '?')[0].toUpperCase();
    area.innerHTML = `
      <div class="auth-user">
        <span id="credits-badge" class="credits-badge">…</span>
        <button class="btn-upgrade-header hidden" id="btn-upgrade-header">Upgrade</button>
        <div class="user-avatar" title="${escapeHtml(currentUser.email || '')}">
          ${currentUser.photoUrl
            ? `<img src="${escapeHtml(currentUser.photoUrl)}" alt="" />`
            : `<span>${escapeHtml(initial)}</span>`
          }
        </div>
        <button class="btn-signout" id="btn-signout">Sign out</button>
        <button class="btn-manage-sub hidden" id="btn-manage-sub">Manage</button>
      </div>
    `;
    document.getElementById('btn-signout').addEventListener('click', handleSignOut);
    document.getElementById('btn-upgrade-header').addEventListener('click', handleUpgrade);
    document.getElementById('btn-manage-sub').addEventListener('click', handleManageSubscription);
  }
}

async function handleSignIn() {
  const area = document.getElementById('auth-area');
  area.innerHTML = `<span class="auth-loading">Signing in…</span>`;
  try {
    currentUser = await signInWithGoogle();
    renderAuthHeader();
    await loadCredits();
  } catch (err) {
    console.error('Sign-in failed:', err);
    area.innerHTML = `<span class="auth-loading" style="color:#f87171">${err.message || 'Sign-in failed'}</span>`;
    setTimeout(renderAuthHeader, 4000);
  }
}

async function handleSignOut() {
  await signOut();
  currentUser = null;
  renderAuthHeader();
}

async function loadCredits() {
  try {
    const url = currentUser
      ? `${CREDITS_URL}&userId=${currentUser.userId}`
      : CREDITS_URL;
    const res = await fetch(url);
    const data = await res.json();
    updateCreditsBadge(data);
  } catch {
    // Non-critical — ignore
  }
}

function updateCreditsBadge(data) {
  const badge = document.getElementById('credits-badge');
  const upgradeHeaderBtn = document.getElementById('btn-upgrade-header');
  const upgradeBanner = document.getElementById('upgrade-banner');
  if (!badge) return;
  if (data.unlimited) {
    badge.textContent = 'Pro';
    badge.className = 'credits-badge pro';
    upgradeHeaderBtn?.classList.add('hidden');
    upgradeBanner?.classList.add('hidden');
    const manageBtn = document.getElementById('btn-manage-sub');
    if (data.canManage) {
      manageBtn?.classList.remove('hidden');
    } else {
      manageBtn?.classList.add('hidden');
    }
  } else {
    badge.textContent = `${data.credits} left`;
    badge.className = 'credits-badge' + (data.credits <= 2 ? ' low' : '');
    upgradeHeaderBtn?.classList.remove('hidden');
    upgradeBanner?.classList.remove('hidden');
  }
}

// ── Video detected ─────────────────────────────────────────────────────────────

function onVideoDetected(url) {
  const videoId = extractVideoId(url);
  if (!videoId || videoId === currentVideoId) return;

  currentVideoId = videoId;
  currentUrl = url;

  const thumb = thumbUrl(videoId);
  document.getElementById('video-thumb').src = thumb;
  document.getElementById('result-thumb').src = thumb;
  document.getElementById('video-title').textContent = 'YouTube video detected';
  document.getElementById('video-channel').textContent = '';
  showState('ready');
}

// ── Summarize ──────────────────────────────────────────────────────────────────

async function summarize() {
  if (!currentUrl) return;

  showState('loading');
  resetProgress();

  const loadingMsgs = [
    'Fetching transcript…',
    'Reading through the video…',
    'Identifying key moments…',
    'Almost done…',
  ];
  // Progress targets for each message phase [from, to, durationMs]
  const progressPhases = [
    [5,  38, 3000],
    [38, 62, 3000],
    [62, 82, 3000],
    [82, 93, 6000],
  ];

  let msgIdx = 0;
  const loadingEl = document.getElementById('loading-msg');
  loadingEl.textContent = loadingMsgs[0];
  startProgressAnimation(0, progressPhases[0][1], progressPhases[0][2]);

  const msgInterval = setInterval(() => {
    msgIdx = (msgIdx + 1) % loadingMsgs.length;
    loadingEl.textContent = loadingMsgs[msgIdx];
    const [from, to, dur] = progressPhases[msgIdx];
    startProgressAnimation(from, to, dur);
  }, 3000);

  try {
    const userId = currentUser?.userId || null;

    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ youtubeUrl: currentUrl, userId, source: 'timesave' }),
    });

    clearInterval(msgInterval);
    if (progressInterval) clearInterval(progressInterval);

    if (res.status === 402) {
      showError('You\'ve used your 10 free summaries.');
      document.getElementById('btn-upgrade').classList.remove('hidden');
      return;
    }

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Server error ${res.status}`);
    }

    const data = await res.json();
    setProgress(100);
    renderResult(data);

    // Refresh credit count after a successful summary
    loadCredits();

  } catch (err) {
    clearInterval(msgInterval);
    if (progressInterval) clearInterval(progressInterval);
    showError(err.message || 'Something went wrong. Please try again.');
  }
}

// ── Render result ──────────────────────────────────────────────────────────────

function renderResult(data) {
  document.getElementById('result-title').textContent = data.title || 'Video';
  document.getElementById('result-channel').textContent = data.channel || '';
  document.getElementById('result-summary').textContent = data.summary || '';

  const list = document.getElementById('moments-list');
  list.innerHTML = '';

  (data.keyMoments || []).forEach(moment => {
    const item = document.createElement('div');
    item.className = 'moment';
    item.innerHTML = `
      <div class="moment-ts">${escapeHtml(moment.timestamp)}</div>
      <div class="moment-body">
        <div class="moment-title">${escapeHtml(moment.title)}</div>
        <div class="moment-desc">${escapeHtml(moment.description)}</div>
      </div>
    `;
    item.addEventListener('click', () => seekTo(moment.seconds));
    list.appendChild(item);
  });

  showState('result');
}

// ── Seek ───────────────────────────────────────────────────────────────────────

function seekTo(seconds) {
  chrome.runtime.sendMessage({ type: 'SEEK', seconds });
}

// ── Error ──────────────────────────────────────────────────────────────────────

function showError(msg) {
  document.getElementById('error-msg').textContent = msg;
  showState('error');
}

// ── Manage subscription ────────────────────────────────────────────────────────

async function handleManageSubscription() {
  if (!currentUser) return;
  const btn = document.getElementById('btn-manage-sub');
  const originalText = btn?.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Opening…';
  }
  try {
    const res = await fetch(PORTAL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.userId }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    const { url } = await res.json();
    if (url) chrome.tabs.create({ url });
  } catch (err) {
    console.error('Portal error:', err);
    alert(`Could not open subscription portal: ${err.message}\n\nIf this persists, email komeiw222@gmail.com to cancel manually.`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalText || 'Manage';
    }
  }
}

// ── Upgrade ───────────────────────────────────────────────────────────────────

async function handleUpgrade() {
  if (!currentUser) {
    // Prompt sign-in first
    await handleSignIn();
    if (!currentUser) return;
  }

  try {
    document.getElementById('btn-upgrade').textContent = 'Opening checkout…';
    document.getElementById('btn-upgrade').disabled = true;

    const res = await fetch(CHECKOUT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser.userId,
        email: currentUser.email,
        successUrl: 'https://nicerec.app?timesave=upgraded',
        cancelUrl: 'https://nicerec.app?timesave=canceled',
      }),
    });

    if (!res.ok) throw new Error('Checkout failed');

    const { url } = await res.json();
    if (url) chrome.tabs.create({ url });
  } catch (err) {
    console.error('Upgrade error:', err);
  } finally {
    document.getElementById('btn-upgrade').textContent = 'Upgrade to Pro — $5/mo';
    document.getElementById('btn-upgrade').disabled = false;
  }
}

// ── Listeners ──────────────────────────────────────────────────────────────────

document.getElementById('btn-summarize').addEventListener('click', summarize);
document.getElementById('btn-upgrade').addEventListener('click', handleUpgrade);
document.getElementById('btn-upgrade-banner').addEventListener('click', handleUpgrade);

document.getElementById('btn-retry').addEventListener('click', () => {
  if (currentVideoId) showState('ready');
  else showState('idle');
});

document.getElementById('btn-new').addEventListener('click', () => {
  if (currentVideoId) showState('ready');
  else showState('idle');
});

// Listen for URL changes from background
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'VIDEO_URL_CHANGED' && message.url) {
    onVideoDetected(message.url);
  }
});

// ── Init ───────────────────────────────────────────────────────────────────────

await initAuth();

chrome.runtime.sendMessage({ type: 'GET_CURRENT_URL' }, (response) => {
  if (response?.url?.includes('youtube.com/watch')) {
    onVideoDetected(response.url);
  } else {
    showState('idle');
  }
});
