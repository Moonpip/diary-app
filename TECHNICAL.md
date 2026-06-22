# 日記アプリ v2.0.0 - 技術仕様書

## 🏗️ アーキテクチャ概要

```
┌─────────────────────────────────────────────────┐
│            User Interface (HTML/CSS)            │
├─────────────────────────────────────────────────┤
│  index.html (65KB)                              │
│  ├─ index 内の JavaScript (2200行以上)          │
│  └─ イベントリスナー & DOM操作                    │
├─────────────────────────────────────────────────┤
│         Storage Manager Layer                   │
├─────────────────────────────────────────────────┤
│  storage-manager.js (新・398行)                 │
│  ├─ IndexedDB 操作 (CRUD)                      │
│  ├─ localStorage バックアップ                    │
│  └─ ハイブリッド永続化ロジック                    │
├─────────────────────────────────────────────────┤
│         Browser Storage APIs                    │
├─────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │IndexedDB │  │localStorage│  │Service Worker│ │
│  │(メイン)   │  │(バックアップ) │  │(キャッシング)  │ │
│  └──────────┘  └──────────┘  └──────────────┘  │
└─────────────────────────────────────────────────┘
```

---

## 📊 データフロー

### 保存フロー
```
ユーザーが「保存」
    ↓
save() 関数が実行
    ↓
storageManager.save("appData", data)
    ├─ IndexedDB に保存（await）
    │  └─ 成功 ✓
    │
    ├─ localStorage にバックアップ（try-catch）
    │  └─ 容量超過時はスキップ可
    │
    └─ UI再描画（同期）
```

### 読み込みフロー
```
ページ読み込み
    ↓
storageManager.init()
    └─ IndexedDB データベース初期化
    
loadAppData()
    ├─ storageManager.load("appData")
    │  ├─ IndexedDB 確認
    │  │  └─ データあり → 返却 ✓
    │  │
    │  └─ IndexedDB 空 → localStorage 確認
    │     ├─ localStorage にあり → 復旧
    │     └─ 両方空 → null返却
    │
    └─ appDataReady イベント発火
```

---

## 🛢️ IndexedDB スキーマ

### Database 定義
```javascript
{
  name: "diaryAppDB",
  version: 1,
  objectStores: [
    {
      name: "appData",
      keyPath: "key",          // 主キー: "appData", "userId" など
      autoIncrement: false,
      indexes: [
        {
          name: "updated_at",
          keyPath: "updated_at",
          unique: false
        }
      ]
    }
  ]
}
```

### Record 構造
```javascript
{
  key: "appData",                          // String: 主キー
  value: {                                 // Any: 実データ
    "2025-06-22": {
      diary: "今日の日記...",
      costs: [
        { l: "食事", v: 1500 },
        { l: "交通", v: 500 }
      ],
      fixed: { "家賃": 80000 },
      memos: []
    },
    diaryBtns: ["食事", "交通"],
    costBtns: ["食事", "交通", "娯楽"],
    _income: { "2025-06": 250000 },
    _paidStatus: { "2025-06": { "家賃": true } },
    ...
  },
  updated_at: 1719038000000,              // Number: ミリ秒タイムスタンプ
  type: "object"                          // String: typeof value
}
```

---

## 💾 localStorage バックアップ方式

### キー名規則
```javascript
backup_appData    // 日記アプリのメインデータ
backup_userId    // デバイスID
```

### 容量管理
```
localStorage 容量制限: 5-10 MB
├─ appData: 最大 2-3 MB
├─ userId: <1 KB
└─ その他設定: 数KB
```

### 復旧ロジック
```javascript
if (IndexedDB.isEmpty && localStorage.has(backup_*)) {
  // 1. localStorage データを取得
  // 2. IndexedDB に再保存
  // 3. 以後は IndexedDB を使用
}
```

---

## 🔄 同期メカニズム

### リアルタイム同期
```javascript
// save() 関数内
async function save(noCalendar) {
  // 非同期で保存（待たない）
  if (storageManager) {
    storageManager.save("appData", data).catch(...);
  }
  // 同期的に UI を更新
  renderPartial() or renderAll();
}
```

**利点:**
- UI のブロッキングなし
- ユーザーが待たされない
- 保存失敗時も UI は更新

### エラーハンドリング
```javascript
try {
  await storageManager.save("appData", data);
  console.log("✓ 保存成功");
} catch (e) {
  console.error("❌ 保存失敗:", e);
  // フォールバック: localStorage のみ使用
  localStorage.setItem("appData", JSON.stringify(data));
}
```

---

## 🔐 ブラウザ削除シナリオ別

### シナリオ1: 履歴を削除（通常）
```
操作: Ctrl+Shift+Delete → チェック: 履歴, Cookie, キャッシュ → 削除

結果:
├─ IndexedDB  ✓ 保持
├─ localStorage ✓ 保持
└─ Service Worker キャッシュ ✗ 削除

→ データは全て残存！
```

### シナリオ2: サイトデータを削除（完全削除）
```
操作: 設定 → サイト設定 → diary.app → すべて削除

結果:
├─ IndexedDB ✗ 削除
├─ localStorage ✗ 削除
└─ Service Worker キャッシュ ✗ 削除

→ 全てが削除される（仕様通り）
→ ただし localStorage が削除される前に、
   IndexedDB から復旧しているため、
   削除直前のデータ復旧の可能性あり
```

### シナリオ3: シークレットモード（プライベート）
```
シークレットブラウザで開く

結果:
├─ IndexedDB ✓ セッション中のみ使用
├─ localStorage ✓ セッション中のみ使用
└─ ウィンドウ閉じる → 自動削除

→ セッション中は動作、閉じると全削除
```

---

## 🌐 Service Worker との連携

### キャッシング戦略
```javascript
// Network First → Cache として実装
// (ネットワーク優先で、オフライン時のみキャッシュ)

fetch(request)
  .then(response => {
    // キャッシュに保存
    caches.open(CACHE_NAME).then(cache => cache.put(...));
    return response;
  })
  .catch(() => {
    // ネットワーク失敗時キャッシュから返却
    return caches.match(request);
  });
```

### キャッシュ対象ファイル
```
STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
]
```

---

## 📈 パフォーマンス特性

### 保存パフォーマンス
```
localStorage のみ
  └─ 2-5ms (同期)

IndexedDB（IDB）
  ├─ 50-200ms (非同期・トランザクション)
  └─ ハイブリッド: 並列実行で容量増

実装での最適化:
  ├─ save() は非同期・待たない
  ├─ renderAll() は同期実行
  └─ UI ブロッキング 0ms ✓
```

### 読み込みパフォーマンス
```
起動フロー:
1. localStorage から即座に読み込み (0ms)
   → UI 初期化
2. IndexedDB から非同期で最新データを読み込み (50-100ms)
   → 自動で UI 更新

結果: UX 無視できる遅延
```

### 容量効率
```
単一日記エントリ: 約 500B
1年分（365日）: 約 180KB
5年分: 約 900KB

IndexedDB 上限: 50MB+
→ 十分な余裕
```

---

## 🔌 API リファレンス

### DiaryStorageManager クラス

#### 初期化
```javascript
const manager = new DiaryStorageManager();
await manager.init();  // IndexedDB オープン
```

#### 基本操作
```javascript
// 保存
await manager.save("key", value);

// 読み込み
const value = await manager.load("key");

// 削除
await manager.deleteFromIndexedDB("key");

// クリア（全削除）
await manager.clearIndexedDB();
```

#### 診断
```javascript
// ステータス確認
const status = await manager.getStatus();
// {
//   indexedDB: { items: 15, size: "24.50 KB", ready: true },
//   localStorage: { items: 8, size: "12.30 KB" },
//   timestamp: "2025年6月22日 10:30:45"
// }

// 全データ取得
const allData = await manager.loadAll();
```

---

## 🚨 エラーハンドリング

### IndexedDB エラー
```javascript
try {
  await manager.setToIndexedDB(key, value);
} catch (error) {
  console.error("IDB エラー:", error);
  // → localStorage フォールバック
  localStorage.setItem(`backup_${key}`, JSON.stringify(value));
}
```

### ネットワークエラー（クラウド同期）
```javascript
try {
  await syncToCloud();
} catch (e) {
  console.error("クラウド同期失敗:", e);
  // → ローカルデータはそのまま保持
  alert("❌ エラー: " + e.message);
}
```

---

## 🧪 テスト シナリオ

### ユニットテスト（推奨コマンド）
```javascript
// 保存と読込のテスト
const testData = { test: "data", timestamp: Date.now() };
await storageManager.save("testKey", testData);
const loaded = await storageManager.load("testKey");
console.assert(JSON.stringify(loaded) === JSON.stringify(testData), "データ不一致");

// 削除テスト
await storageManager.deleteFromIndexedDB("testKey");
const deleted = await storageManager.load("testKey");
console.assert(deleted === null, "削除失敗");

// クリアテスト
await storageManager.clearIndexedDB();
const all = await storageManager.getAllFromIndexedDB();
console.assert(Object.keys(all).length === 0, "クリア失敗");
```

### 統合テスト
```javascript
// ページをリロードしてデータ永続化を確認
// 1. データを保存
// 2. ページをリロード
// 3. データが復旧されたか確認

// ブラウザ履歴を削除してデータが残るか確認
// Ctrl+Shift+Delete → クリア → リロード → 確認
```

---

## 📚 参考: v1 からの変更点

### 変更前（v1）
```javascript
// 単純な localStorage のみ
let data = JSON.parse(localStorage.getItem("appData") || "{}");

function save(noCalendar) {
  localStorage.setItem("appData", JSON.stringify(data));
  // ...
}
```

### 変更後（v2）
```javascript
// IndexedDB ハイブリッド方式
let data = {};  // 非同期でロード

async function loadAppData() {
  const idbData = await storageManager.load("appData");
  if (idbData) data = idbData;
}

async function save(noCalendar) {
  // 非同期保存（UI をブロックしない）
  storageManager.save("appData", data).catch(console.error);
  renderAll();
}
```

**利点:**
- ✅ IndexedDB で 50MB+ の容量
- ✅ localStorage バックアップで冗長性
- ✅ 非同期処理で UI 反応性向上
- ✅ エラー時の自動フォールバック

---

## 🔮 将来の拡張案

### 1. IndexedDB の複数オブジェクトストア
```javascript
// 現在: "appData" のみ
// 将来: "diaryEntries", "settings", "cache" など分離
```

### 2. 同期キュー
```javascript
// オフライン時の操作をキューに入れる
// オンライン復帰時に自動同期
```

### 3. 全文検索
```javascript
// IndexedDB のインデックスを活用
// 日記内容から高速検索
```

### 4. データ暗号化
```javascript
// Web Crypto API で IndexedDB データを暗号化
// セキュリティ強化
```

---

**作成日**: 2025年6月22日  
**バージョン**: v2.0.0  
**最終更新**: v2.0.0 (IndexedDB統合版)
