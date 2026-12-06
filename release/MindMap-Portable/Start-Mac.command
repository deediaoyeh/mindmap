#!/bin/bash
cd "$(dirname "$0")"
open "http://localhost:8765/mindmap.html"
python3 -m http.server 8765
