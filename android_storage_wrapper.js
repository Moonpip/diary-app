/* ============================================
   Android端末保存機能ラッパー
   （index.htmlの直後に読み込む）
============================================ */

// 元のlocalStorage.setItemを保存
const originalSetItem = localStorage.setItem.bind(localStorage);

// グローバル設定
const ANDROID_SERVER_URL = "http://127.0.0.1:19191";
let androidSaveTimeout = null;

// Android端末に保存
async function saveToAndroid() {
  try {
    const data = localStorage.getItem("appData");
    if (!data) return;

    const response = await fetch(ANDROID_SERVER_URL + "/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: data
    });

    if (response.ok) {
      console.log("✓ Android端末に保存完了");
    }
  } catch (e) {
    console.warn("⚠ Android保存失敗（サーバー未起動またはオフライン）", e.message);
  }
}

// Android端末から読み込み
async function loadFromAndroid() {
  try {
    const response = await fetch(ANDROID_SERVER_URL + "/load");
    if (!response.ok) return null;
    
    const data = await response.json();
    console.log("✓ Android端末から読み込み完了");
    return data;
  } catch (e) {
    console.warn("⚠ Android読み込み失敗", e.message);
    return null;
  }
}

// localStorage.setItemをオーバーライド
// → appData変更時に、自動で端末に保存（デバウンス）
localStorage.setItem = function(key, value) {
  originalSetItem(key, value);

  if (key === "appData") {
    // デバウンス：連続保存を1秒にまとめる
    clearTimeout(androidSaveTimeout);
    androidSaveTimeout = setTimeout(() => {
      saveToAndroid();
    }, 1000);
  }
};

// アプリ起動時：端末から読み込み試行
(async function initAndroidLoad() {
  try {
    const remoteData = await loadFromAndroid();
    if (remoteData) {
      originalSetItem("appData", JSON.stringify(remoteData));
      console.log("→ ページをリロードします");
      location.reload();
    }
  } catch (e) {
    console.error("初期ロード失敗", e);
  }
})();

// ページ離脱時に即座に保存
window.addEventListener("beforeunload", () => {
  clearTimeout(androidSaveTimeout);
  saveToAndroid();
});

// 画面が非表示になったときも保存
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    clearTimeout(androidSaveTimeout);
    saveToAndroid();
  }
});

console.log("✓ Android保存機能を初期化しました");