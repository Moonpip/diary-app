/* ============================================
   日記アプリ × ストレージマネージャー
   IndexedDB + localStorage ハイブリッド永続化
   Chromeで履歴消しても消えない仕様
============================================ */

class DiaryStorageManager {
  constructor() {
    this.dbName = "diaryAppDB";
    this.storeName = "appData";
    this.version = 1;
    this.db = null;
    this.isReady = false;
  }

  /**
   * IndexedDB を初期化
   */
  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => {
        console.error("❌ IndexedDB初期化失敗:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        this.isReady = true;
        console.log("✓ IndexedDB 初期化成功");
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // オブジェクトストアを作成
        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, { keyPath: "key" });
          store.createIndex("updated_at", "updated_at", { unique: false });
          console.log("✓ オブジェクトストア作成");
        }
      };
    });
  }

  /**
   * IndexedDB にデータを保存
   */
  async setToIndexedDB(key, value) {
    if (!this.isReady) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);

      const data = {
        key: key,
        value: value,
        updated_at: Date.now(),
        type: typeof value
      };

      const request = store.put(data);

      request.onerror = () => {
        console.error("❌ IndexedDB保存失敗:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        console.log(`✓ IndexedDB保存: ${key}`);
        resolve(true);
      };
    });
  }

  /**
   * IndexedDB からデータを読み込み
   */
  async getFromIndexedDB(key) {
    if (!this.isReady) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], "readonly");
      const store = transaction.objectStore(this.storeName);
      const request = store.get(key);

      request.onerror = () => {
        console.error("❌ IndexedDB読込失敗:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        const result = request.result;
        if (result) {
          console.log(`✓ IndexedDB読込: ${key}`);
          resolve(result.value);
        } else {
          resolve(null);
        }
      };
    });
  }

  /**
   * 全データを IndexedDB から取得
   */
  async getAllFromIndexedDB() {
    if (!this.isReady) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], "readonly");
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onerror = () => {
        console.error("❌ IndexedDB全取得失敗:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        const results = request.result;
        const data = {};
        results.forEach(item => {
          data[item.key] = item.value;
        });
        console.log(`✓ IndexedDB全取得: ${results.length}件`);
        resolve(data);
      };
    });
  }

  /**
   * IndexedDB からデータを削除
   */
  async deleteFromIndexedDB(key) {
    if (!this.isReady) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(key);

      request.onerror = () => {
        console.error("❌ IndexedDB削除失敗:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        console.log(`✓ IndexedDB削除: ${key}`);
        resolve(true);
      };
    });
  }

  /**
   * IndexedDB をクリア（全削除）
   */
  async clearIndexedDB() {
    if (!this.isReady) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.storeName], "readwrite");
      const store = transaction.objectStore(this.storeName);
      const request = store.clear();

      request.onerror = () => {
        console.error("❌ IndexedDBクリア失敗:", request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        console.log("✓ IndexedDB クリア完了");
        resolve(true);
      };
    });
  }

  /**
   * 【ハイブリッド】データを保存
   * 優先順: IndexedDB > localStorage
   */
  async save(key, value) {
    try {
      // IndexedDB に保存
      await this.setToIndexedDB(key, value);
      
      // localStorage にもバックアップ（サイズ制限あり）
      try {
        localStorage.setItem(`backup_${key}`, JSON.stringify(value));
      } catch (e) {
        console.warn("⚠ localStorage バックアップ失敗（容量超過？）");
      }

      return true;
    } catch (e) {
      console.error("❌ 保存失敗:", e);
      return false;
    }
  }

  /**
   * 【ハイブリッド】データを読み込み
   * 優先順: IndexedDB > localStorage > null
   */
  async load(key) {
    try {
      // IndexedDB から読み込み
      const idbData = await this.getFromIndexedDB(key);
      if (idbData !== null) {
        return idbData;
      }

      // localStorage から復旧
      const localData = localStorage.getItem(`backup_${key}`);
      if (localData) {
        console.log(`⚠ localStorage から復旧: ${key}`);
        const parsed = JSON.parse(localData);
        // IndexedDB に保存し直す
        await this.setToIndexedDB(key, parsed);
        return parsed;
      }

      return null;
    } catch (e) {
      console.error("❌ 読込失敗:", e);
      return null;
    }
  }

  /**
   * 【ハイブリッド】全データを読み込み
   */
  async loadAll() {
    try {
      const idbData = await this.getAllFromIndexedDB();
      if (Object.keys(idbData).length > 0) {
        return idbData;
      }

      // IndexedDB が空なら localStorage から復旧
      const data = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith("backup_")) {
          const originalKey = key.replace("backup_", "");
          try {
            data[originalKey] = JSON.parse(localStorage.getItem(key));
          } catch (e) {
            console.warn(`⚠ localStorage パース失敗: ${key}`);
          }
        }
      }

      // 復旧したデータを IndexedDB に保存
      if (Object.keys(data).length > 0) {
        console.log(`⚠ localStorage から ${Object.keys(data).length} 件復旧`);
        for (const [k, v] of Object.entries(data)) {
          await this.setToIndexedDB(k, v);
        }
      }

      return data;
    } catch (e) {
      console.error("❌ 全データ読込失敗:", e);
      return {};
    }
  }

  /**
   * ストレージの状態を確認
   */
  async getStatus() {
    try {
      const idbData = await this.getAllFromIndexedDB();
      const idbCount = Object.keys(idbData).length;
      const idbSize = JSON.stringify(idbData).length;

      let localCount = 0;
      let localSize = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith("backup_")) {
          localCount++;
          localSize += localStorage.getItem(key).length;
        }
      }

      const status = {
        indexedDB: {
          items: idbCount,
          size: `${(idbSize / 1024).toFixed(2)} KB`,
          ready: this.isReady
        },
        localStorage: {
          items: localCount,
          size: `${(localSize / 1024).toFixed(2)} KB`
        },
        timestamp: new Date().toLocaleString("ja-JP")
      };

      console.table(status);
      return status;
    } catch (e) {
      console.error("❌ ステータス確認失敗:", e);
      return null;
    }
  }
}

// グローバル インスタンスを作成
const storageManager = new DiaryStorageManager();

// ページロード時に初期化
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    storageManager.init().then(() => {
      console.log("✓ ストレージマネージャー初期化完了");
      window.dispatchEvent(new Event("storageManagerReady"));
    });
  });
} else {
  storageManager.init().then(() => {
    console.log("✓ ストレージマネージャー初期化完了");
    window.dispatchEvent(new Event("storageManagerReady"));
  });
}

// グローバル に公開
window.storageManager = storageManager;
window.DiaryStorageManager = DiaryStorageManager;

console.log("✓ ストレージマネージャー読み込み完了");
