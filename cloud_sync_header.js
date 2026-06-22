/* ============================================
   日記アプリ × クラウド同期機能
   【ヘッダー版・1ボタンのみ】
   - ヘッダーの右側に表示
   - クリックで自動保存 + 読み込み（切り替え）
============================================ */

// Supabase 設定（後で設定）
const SUPABASE_URL = "YOUR_SUPABASE_URL";
const SUPABASE_KEY = "YOUR_SUPABASE_KEY";

// ユーザーID を取得（デバイス固有）
async function getUserId() {
  let userId;
  
  if (window.storageManager?.isReady) {
    userId = await window.storageManager.load("userId");
  } else {
    userId = localStorage.getItem("userId");
  }
  
  if (!userId) {
    userId = "user_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
    
    if (window.storageManager?.isReady) {
      await window.storageManager.save("userId", userId);
    } else {
      localStorage.setItem("userId", userId);
    }
  }
  
  return userId;
}

// 【同期ボタン】クラウドに保存
async function syncToCloud() {
  try {
    // Supabase が設定されているか確認
    if (!SUPABASE_URL || SUPABASE_URL.includes("YOUR_")) {
      alert("⚠️ Supabase が設定されていません\n\ncloud_sync_header.js を編集して API キーを設定してください");
      return;
    }

    const userId = await getUserId();

    // ローカルデータを取得
    let data;
    if (window.storageManager?.isReady) {
      data = await window.storageManager.load("appData") || {};
    } else {
      data = JSON.parse(localStorage.getItem("appData") || "{}");
    }
    
    data._syncTime = Date.now();
    data._device = navigator.userAgent;

    // Supabase に送信
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/diary_data?user_id=eq.${userId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${SUPABASE_KEY}`
        },
        body: JSON.stringify({
          data: data,
          updated_at: new Date().toISOString()
        })
      }
    );

    if (response.ok) {
      console.log("✓ クラウドに保存しました");
      alert("✅ クラウドに保存しました");
      return true;
    } else {
      const error = await response.text();
      console.error("❌ 保存失敗:", error);
      alert("❌ クラウド保存に失敗しました");
      return false;
    }
  } catch (e) {
    console.error("エラー:", e);
    alert("❌ エラー: " + e.message);
    return false;
  }
}

// 【同期ボタン】クラウドから読み込み
async function syncFromCloud() {
  try {
    // Supabase が設定されているか確認
    if (!SUPABASE_URL || SUPABASE_URL.includes("YOUR_")) {
      alert("⚠️ Supabase が設定されていません");
      return false;
    }

    const userId = await getUserId();

    // Supabase から読み込み
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/diary_data?user_id=eq.${userId}`,
      {
        headers: {
          "apikey": SUPABASE_KEY,
          "Authorization": `Bearer ${SUPABASE_KEY}`
        }
      }
    );

    if (!response.ok) {
      alert("❌ クラウドから読み込めません");
      return false;
    }
    
    const data = await response.json();
    if (data.length > 0) {
      // クラウドのデータをローカルに上書き
      const appData = data[0].data;
      
      if (window.storageManager?.isReady) {
        await window.storageManager.save("appData", appData);
      } else {
        localStorage.setItem("appData", JSON.stringify(appData));
      }
      
      console.log("✓ クラウドから読み込みました");
      alert("✅ クラウドから読み込みました\n\nページをリロードします");
      
      // ページをリロード
      setTimeout(() => {
        location.reload();
      }, 1500);
      
      return true;
    } else {
      alert("⚠️ クラウドにデータがありません");
      return false;
    }
  } catch (e) {
    console.error("エラー:", e);
    alert("❌ エラー: " + e.message);
    return false;
  }
}

// 【同期ボタン】保存と読み込みを切り替え
let syncMode = "save"; // "save" または "load"

async function toggleSync() {
  if (syncMode === "save") {
    const success = await syncToCloud();
    if (success) {
      syncMode = "load";
      updateSyncButtonText();
    }
  } else {
    const success = await syncFromCloud();
    if (success) {
      syncMode = "save";
      updateSyncButtonText();
    }
  }
}

function updateSyncButtonText() {
  const btn = document.getElementById("cloudSyncBtn");
  if (!btn) return;
  
  if (syncMode === "save") {
    btn.innerHTML = "☁️ 保存";
    btn.style.background = "linear-gradient(165deg, #3b82f6, #2563eb)";
  } else {
    btn.innerHTML = "📥 読込";
    btn.style.background = "linear-gradient(165deg, #8b5cf6, #7c3aed)";
  }
}

// 【UI】ヘッダーにボタンを追加
async function addCloudSyncButton() {
  // 既存のボタンがあるか確認
  if (document.getElementById("cloudSyncBtn")) {
    return;
  }

  // ヘッダーを探す
  const header = document.querySelector(".app-header");
  if (!header) {
    console.warn("⚠ ヘッダーが見つかりません");
    return;
  }

  // ボタンを作成
  const btn = document.createElement("button");
  btn.id = "cloudSyncBtn";
  btn.innerHTML = "☁️ 保存";
  btn.style.cssText = `
    position: absolute;
    top: 20px;
    right: 20px;
    padding: 10px 16px;
    background: linear-gradient(165deg, #3b82f6, #2563eb);
    color: white;
    border: none;
    border-radius: 10px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
    transition: all 0.2s ease;
    z-index: 100;
  `;
  
  btn.onmouseover = () => {
    btn.style.transform = "scale(1.05)";
    btn.style.boxShadow = "0 6px 16px rgba(59, 130, 246, 0.5)";
  };
  
  btn.onmouseout = () => {
    btn.style.transform = "scale(1)";
    btn.style.boxShadow = "0 4px 12px rgba(59, 130, 246, 0.4)";
  };
  
  btn.onclick = toggleSync;

  // ヘッダーに追加
  header.style.position = "relative";
  header.appendChild(btn);

  console.log("✓ クラウド同期ボタンをヘッダーに追加しました");
  
  // デバイスIDをログ出力
  const userId = await getUserId();
  console.log("📱 デバイスID:", userId);
}

// ページロード時にボタンを追加
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", addCloudSyncButton);
} else {
  addCloudSyncButton();
}

// グローバル関数として公開
window.syncToCloud = syncToCloud;
window.syncFromCloud = syncFromCloud;
window.toggleSync = toggleSync;

console.log("✓ クラウド同期機能を初期化しました（ヘッダー版）");
console.log("🔄 同期ボタン: ヘッダーの右上");
