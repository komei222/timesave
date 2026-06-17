function seekVideo(seconds) {
  const video = document.querySelector('video');
  if (video) {
    video.currentTime = Number(seconds);
    video.play().catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'SEEK') {
    seekVideo(message.seconds);
  }
});

// Notify side panel when YouTube navigates to a new video (SPA navigation)
let lastUrl = location.href;
new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    if (location.href.includes('youtube.com/watch')) {
      try {
        chrome.runtime.sendMessage({ type: 'VIDEO_URL_CHANGED', url: location.href }).catch(() => {});
      } catch {}
    }
  }
}).observe(document.body, { subtree: true, childList: true });
