#!/bin/bash
cd "$(dirname "$0")"
echo "正在啟動 MindMap 本機伺服器 (http://localhost:8765) ..."
open "http://localhost:8765/MindMap.html"
python3 -m http.server 8765
