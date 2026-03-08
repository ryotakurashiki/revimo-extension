chrome.storage.local.get("revimoInput", (result) => {
  console.log("[revimo-extension] content script loaded, result:", result);
  if (!result.revimoInput) return;

  console.log("[revimo-extension] revimoInput:", result.revimoInput);

  // sessionStorageに書いておくことで、Reactのマウントが間に合わなくても
  // コンポーネント側がマウント時に読み取れる
  sessionStorage.setItem("revimoInput", JSON.stringify(result.revimoInput));

  // すでにリスナーが登録済みの場合はイベントでも拾えるようにする
  window.dispatchEvent(
    new CustomEvent("revimo:input", { detail: result.revimoInput })
  );

  chrome.storage.local.remove("revimoInput");
});
