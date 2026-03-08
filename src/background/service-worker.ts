import { REVIMO_URL } from "../constants";

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "OPEN_REVIMO_TAB") {
    chrome.tabs.create({ url: REVIMO_URL });
  }
});
