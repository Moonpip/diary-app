#!/usr/bin/env python3
"""
日記アプリ データ ブリッジサーバー (SQLite対応)
- JSON ではなく SQLite データベースに保存
- Windows / Mac / Linux 対応
"""

from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
import sys
import sqlite3
from pathlib import Path
from datetime import datetime

# 実行環境を判定
IS_WINDOWS = sys.platform.startswith('win')
IS_ANDROID = os.path.exists('/storage/emulated/0') if not IS_WINDOWS else False

# 保存先ディレクトリを決定
if IS_ANDROID:
    STORAGE_DIR = "/storage/emulated/0/日記アプリ"
else:
    STORAGE_DIR = os.path.dirname(os.path.abspath(__file__))

DB_PATH = os.path.join(STORAGE_DIR, "diary.db")
BACKUP_DIR = os.path.join(STORAGE_DIR, "backups")

def ensure_storage_dir():
    """ストレージディレクトリを確保"""
    try:
        Path(STORAGE_DIR).mkdir(parents=True, exist_ok=True)
        Path(BACKUP_DIR).mkdir(parents=True, exist_ok=True)
        print(f"✓ ディレクトリ確保: {STORAGE_DIR}")
    except Exception as e:
        print(f"⚠ ディレクトリ作成失敗: {e}")

def init_database():
    """データベースを初期化"""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # テーブルを作成
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS app_data (
                id INTEGER PRIMARY KEY,
                key TEXT UNIQUE NOT NULL,
                value TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        ''')
        
        conn.commit()
        conn.close()
        print(f"✓ データベース初期化: {DB_PATH}")
    except Exception as e:
        print(f"⚠ データベース初期化失敗: {e}")

def create_backup():
    """バックアップを作成"""
    try:
        if not os.path.exists(DB_PATH):
            return
        
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_path = os.path.join(BACKUP_DIR, f"diary_{timestamp}.db")
        
        # ファイルコピー
        with open(DB_PATH, 'rb') as src:
            with open(backup_path, 'wb') as dst:
                dst.write(src.read())
        
        # 古いバックアップを削除（最新10個のみ保持）
        backups = sorted(Path(BACKUP_DIR).glob("diary_*.db"))
        for old_backup in backups[:-10]:
            old_backup.unlink()
        
        print(f"✓ バックアップ作成: {backup_path}")
    except Exception as e:
        print(f"⚠ バックアップ失敗: {e}")

def json_to_db(data):
    """JSON データをデータベースに保存"""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # 既存データをクリア
        cursor.execute("DELETE FROM app_data")
        
        # JSON のキーバリューをテーブルに保存
        for key, value in data.items():
            json_value = json.dumps(value, ensure_ascii=False)
            cursor.execute(
                "INSERT INTO app_data (key, value) VALUES (?, ?)",
                (key, json_value)
            )
        
        conn.commit()
        conn.close()
        
    except Exception as e:
        print(f"❌ DB保存エラー: {e}")
        raise

def db_to_json():
    """データベースから JSON 形式でデータを取得"""
    try:
        if not os.path.exists(DB_PATH):
            return {}
        
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        cursor.execute("SELECT key, value FROM app_data")
        rows = cursor.fetchall()
        conn.close()
        
        data = {}
        for key, value in rows:
            data[key] = json.loads(value)
        
        return data
    except Exception as e:
        print(f"❌ DB読み込みエラー: {e}")
        return {}

class BridgeHandler(BaseHTTPRequestHandler):
    
    def do_POST(self):
        """ブラウザからのデータを受け取って保存"""
        if self.path != "/save":
            self.send_response(404)
            self.end_headers()
            return
        
        try:
            content_length = int(self.headers.get("Content-Length", 0))
            if content_length == 0:
                self.send_response(400)
                self.end_headers()
                return
            
            body = self.rfile.read(content_length)
            
            # JSON 検証
            try:
                data = json.loads(body.decode('utf-8'))
            except json.JSONDecodeError as e:
                print(f"❌ JSON解析失敗: {e}")
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps({"error": "Invalid JSON"}).encode())
                return
            
            # バックアップを作成
            create_backup()
            
            # データベースに保存
            ensure_storage_dir()
            json_to_db(data)
            
            print(f"✓ 保存完了: {len(body)} bytes → SQLite")
            
            # 成功レスポンス
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(json.dumps({"status": "saved"}).encode())
            
        except Exception as e:
            print(f"❌ 保存エラー: {e}")
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode())
    
    def do_GET(self):
        """データベースからデータを取得してブラウザに返す"""
        if self.path != "/load":
            self.send_response(404)
            self.end_headers()
            return
        
        try:
            # データベースから読み込み
            data = db_to_json()
            
            if not data:
                print(f"⚠ データベースが空 → 空データを返します")
            else:
                print(f"✓ 読み込み完了: {len(json.dumps(data))} bytes")
            
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(json.dumps(data).encode('utf-8'))
            
        except Exception as e:
            print(f"❌ 読み込みエラー: {e}")
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode())
    
    def do_OPTIONS(self):
        """CORS対応"""
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
    
    def log_message(self, format, *args):
        """ログ出力抑制"""
        pass

if __name__ == "__main__":
    ensure_storage_dir()
    init_database()
    
    print("\n" + "="*60)
    print("   📱 日記アプリ データ ブリッジサーバー")
    print("="*60)
    
    if IS_ANDROID:
        print("🏢 環境: Android")
    else:
        print("💻 環境: PC (開発モード)")
    
    print(f"🔗 起動中... http://0.0.0.0:19191")
    print(f"💾 保存形式: SQLite データベース")
    print(f"📦 保存先: {DB_PATH}")
    print(f"📦 バックアップ: {BACKUP_DIR}")
    print("="*60)
    print("✓ サーバーを待ち受けています（Ctrl+Cで終了）\n")
    
    server = HTTPServer(("0.0.0.0", 19191), BridgeHandler)
    
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n\n🛑 サーバーを停止しました")
        server.server_close()
