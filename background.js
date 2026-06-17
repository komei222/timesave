// Open side panel on extension icon click
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// When a tab navigates to a YouTube watch page, notify the side panel
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url?.includes('youtube.com/watch')) {
    chrome.tabs.sendMessage(tabId, { type: 'TAB_UPDATED', url: tab.url }).catch(() => {});
    // Notify side panel about the new video (side panel may not be open)
    try {
      chrome.runtime.sendMessage({ type: 'VIDEO_URL_CHANGED', url: tab.url, tabId }).catch(() => {});
    } catch {}
  }
});

// Relay seek messages from side panel → content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SEEK') {
    chrome.tabs.query({ url: '*://www.youtube.com/watch*' }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'SEEK', seconds: message.seconds }).catch(() => {});
      }
    });
  }

  if (message.type === 'GET_CURRENT_URL') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ url: tabs[0]?.url || null });
    });
    return true; // Keep message channel open for async response
  }
});
