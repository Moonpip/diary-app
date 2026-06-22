# 日記アプリ ブリッジサーバー 起動スクリプト (PowerShell)

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   日記アプリ ブリッジサーバー" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 現在のディレクトリを表示
Write-Host "作業フォルダ: $PWD" -ForegroundColor Yellow
Write-Host ""

# Python が存在するか確認
$pythonCheck = python --version 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "エラー: Python が見つかりません" -ForegroundColor Red
    Write-Host ""
    Write-Host "解決方法:" -ForegroundColor Yellow
    Write-Host "1. https://www.python.org から Python をインストール"
    Write-Host "2. インストール時に『Add Python to PATH』をチェック"
    Write-Host "3. PowerShell を再起動"
    Write-Host ""
    Read-Host "何かキーを押してください"
    exit 1
}

Write-Host "✓ Python が見つかりました" -ForegroundColor Green
Write-Host $pythonCheck
Write-Host ""

# bridge_server_dev.py が存在するか確認
if (-not (Test-Path "bridge_server_dev.py")) {
    Write-Host "エラー: bridge_server_dev.py が見つかりません" -ForegroundColor Red
    Write-Host ""
    Write-Host "このフォルダに以下のファイルが必要です:" -ForegroundColor Yellow
    Write-Host "  - bridge_server_dev.py"
    Write-Host "  - android_storage_wrapper.js"
    Write-Host "  - index.html"
    Write-Host ""
    Read-Host "何かキーを押してください"
    exit 1
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "起動モードを選択してください" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "1) ブリッジサーバーのみ起動"
Write-Host "2) HTMLサーバーも同時起動（推奨）"
Write-Host "3) テストを実行"
Write-Host "4) 終了"
Write-Host ""

$choice = Read-Host "選択 (1-4)"

switch ($choice) {
    "1" {
        Clear-Host
        Write-Host "ブリッジサーバーを起動します..." -ForegroundColor Green
        Write-Host "ポート: 19191"
        Write-Host "Ctrl+C で停止"
        Write-Host ""
        python bridge_server_dev.py
        Read-Host "何かキーを押してください"
    }
    "2" {
        Clear-Host
        Write-Host "ブリッジサーバーを起動します..." -ForegroundColor Green
        
        # ブリッジサーバーをバックグラウンドで起動
        Start-Process python -ArgumentList "bridge_server_dev.py" -NoNewWindow
        
        Start-Sleep -Seconds 2
        
        Write-Host ""
        Write-Host "HTMLサーバーを起動します..." -ForegroundColor Green
        Write-Host "ブラウザで開く: http://localhost:8000" -ForegroundColor Yellow
        Write-Host "Ctrl+C で停止"
        Write-Host ""
        
        # HTMLサーバーを起動（フォアグラウンド）
        python -m http.server 8000
    }
    "3" {
        Clear-Host
        Write-Host "テストを実行します..." -ForegroundColor Green
        Write-Host ""
        python test_server_windows.py
        Read-Host "何かキーを押してください"
    }
    "4" {
        Write-Host "終了します" -ForegroundColor Yellow
        exit 0
    }
    default {
        Write-Host "無効な選択です" -ForegroundColor Red
        Read-Host "何かキーを押してください"
        exit 1
    }
}
