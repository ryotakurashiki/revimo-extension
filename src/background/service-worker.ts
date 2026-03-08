// TODO: Revimoアプリの実際のURLに変更する
const REVIMO_URL = "https://app.revimo.ai";

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "OPEN_REVIMO_TAB") {
    chrome.tabs.create({ url: REVIMO_URL });
  }
});
