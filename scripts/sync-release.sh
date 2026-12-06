#!/bin/bash
set -e

export PATH="/Users/deediao/.local/node/bin:$PATH"
cd "$(dirname "$0")/.."

VERSION=$(node -e "const fs=require('fs'); const s=fs.readFileSync('src/version.ts','utf8'); console.log((s.match(/v[0-9.-]+/)||['v1'])[0])")
echo "==> [1/4] 執行單元測試 ($VERSION)..."
npm test

echo "==> [2/4] 建置網頁版 (dist/)..."
npm run build

echo "==> [3/4] 同步更新本機跨平台測試包 (Mac & Windows)..."
npm run build:portable
REL_DIR="release/mindmap-portable"
rm -rf release/MindMap-Portable release/MindMap-Latest-Mac-Win.zip "$REL_DIR"
mkdir -p "$REL_DIR"
cp dist-portable/index.html "$REL_DIR/mindmap.html"
cp TUTORIAL.md "$REL_DIR/TUTORIAL.md"

cat > "$REL_DIR/Start-Mac.command" <<'EOF'
#!/bin/bash
cd "$(dirname "$0")"
open "http://localhost:8765/mindmap.html"
python3 -m http.server 8765
EOF
chmod +x "$REL_DIR/Start-Mac.command"

cat > "$REL_DIR/Start-Windows.bat" <<'EOF'
@echo off
cd /d "%~dp0"
start "" "mindmap.html"
EOF

(cd release && rm -f mindmap-latest-mac-win.zip && zip -rq mindmap-latest-mac-win.zip mindmap-portable)

echo "==> [4/4] 同步推送至 GitHub (自動觸發 GitHub Pages 更新)..."
git add -A
if ! git diff --cached --quiet; then
  git commit -m "Sync release $VERSION (Local + Portable + GitHub Pages)"
  git push origin main
  echo "✓ 已推送至 GitHub 並觸發線上網頁版同步更新！"
else
  echo "✓ 檔案無變更，本機與 GitHub 線上版已保持一致。"
fi
