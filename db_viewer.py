#!/usr/bin/env python3
"""
日記アプリ データベース確認ツール
- SQLite データベースの内容を確認
- JSON 形式でエクスポート
"""

import sqlite3
import json
import os
from pathlib import Path

DB_PATH = os.path.join(os.path.dirname(__file__), "diary.db")

def view_database():
    """データベースの内容を表示"""
    if not os.path.exists(DB_PATH):
        print(f"❌ データベースが見つかりません: {DB_PATH}")
        return
    
    print(f"\n📦 データベース: {DB_PATH}\n")
    
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # テーブル情報を取得
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = cursor.fetchall()
        
        print(f"✓ テーブル数: {len(tables)}\n")
        
        for table_name in tables:
            table = table_name[0]
            print(f"📋 テーブル: {table}")
            print("-" * 60)
            
            # データを取得
            cursor.execute(f"SELECT COUNT(*) FROM {table}")
            count = cursor.fetchone()[0]
            print(f"   行数: {count}\n")
            
            if table == "app_data":
                cursor.execute("SELECT key, value, updated_at FROM app_data")
                rows = cursor.fetchall()
                
                for key, value, updated_at in rows:
                    print(f"   🔑 {key}")
                    print(f"      更新: {updated_at}")
                    
                    # JSON を見やすく表示
                    try:
                        obj = json.loads(value)
                        if isinstance(obj, dict) and len(str(obj)) > 100:
                            print(f"      値: (JSON オブジェクト, {len(value)} bytes)")
                        else:
                            print(f"      値: {obj}")
                    except:
                        print(f"      値: {value[:100]}...")
                    print()
        
        conn.close()
        
    except Exception as e:
        print(f"❌ エラー: {e}")

def export_json():
    """データベースを JSON ファイルにエクスポート"""
    if not os.path.exists(DB_PATH):
        print(f"❌ データベースが見つかりません: {DB_PATH}")
        return
    
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        cursor.execute("SELECT key, value FROM app_data")
        rows = cursor.fetchall()
        conn.close()
        
        data = {}
        for key, value in rows:
            data[key] = json.loads(value)
        
        export_path = os.path.join(os.path.dirname(__file__), "export.json")
        with open(export_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        
        print(f"✓ エクスポート完了: {export_path}")
        print(f"  データサイズ: {len(json.dumps(data))} bytes")
        
    except Exception as e:
        print(f"❌ エラー: {e}")

if __name__ == "__main__":
    print("\n" + "="*60)
    print("   📱 日記アプリ データベース確認ツール")
    print("="*60)
    
    view_database()
    
    print("\n" + "="*60)
    print("   📤 JSON エクスポート")
    print("="*60)
    
    export_json()
    
    print("\n" + "="*60)
    print("✓ 完了")
    print("="*60 + "\n")
