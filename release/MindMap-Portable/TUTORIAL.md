# MindMap 使用教學（TUTORIAL）

歡迎使用 **MindMap** —— 一款以 TypeScript + React + SVG 打造的極簡禪意心智圖工具，支援 XMind `.xmind` 格式、多層資料夾管理、Google Drive 自動同步與 Gemini / NotebookLM 整合。

---

## 1. 工作區管理介面（All Maps）

- **側邊欄導覽**：
  - `Recents`：依最近開啟時間排列心智圖。
  - `All Maps`：瀏覽所有資料夾與心智圖。
  - `Starred`：查看已加星號（`★`）的重點心智圖。
  - `Trash`：垃圾桶，可「還原」或「永久刪除」。
- **多層子資料夾與拖曳分類**：
  - 點擊 **「+ 新增資料夾」**（進入資料夾後顯示 **「+ 新增子資料夾」**）即可建立巢狀分類。
  - 上方會顯示可點擊的階層麵包屑（例如 `All Maps / 研究 / 論文`）。
  - 直接**拖曳心智圖卡片或資料夾卡片**到其他資料夾、麵包屑或左側 `All Maps` 即可移動分類。
- **範本快速建立**：
  - 上方範本列支援一鍵建立 **Mind Map（平衡圖）**、**Logic Chart（邏輯圖）**、**Brace Map（括號圖）**、**Org Chart（組織圖）**、**Tree Chart（樹狀圖）**、**Timeline（時間軸）**。

---

## 2. 編輯器基本操作與快捷鍵

| 操作 / 快捷鍵 | 功能說明 |
| --- | --- |
| `Tab` | 新增子主題 |
| `Enter` | 新增同級主題 |
| `雙擊節點` 或 `F2` | 編輯節點文字（`Enter` 儲存、`Esc` 取消） |
| `↑ / ↓ / ← / →` | 依空間位置切換選取節點 |
| `Delete` / `Backspace` | 刪除選取節點（含多選） |
| `Cmd/Ctrl + Z` / `Cmd/Ctrl + Shift + Z` | 復原（Undo）/ 重做（Redo） |
| `Cmd/Ctrl + C / X / V / D` | 複製、剪下、貼上為子節點、原地複製（Duplicate） |
| `Cmd/Ctrl + /` | 折疊 / 展開目前節點子樹 |
| `Cmd/Ctrl + Alt + /` | 展開所有子分支 |
| `Cmd/Ctrl + ;` | 僅顯示目前分支（Show Branch Only） |
| `空白處左鍵拖曳` | 框選大量子節點 |
| `Space + 左鍵拖曳` / `滾輪` | 平移畫布 / 縮放畫布 |

---

## 3. 多選與拖曳重組節點

1. **框選大量子節點**：直接在空白畫布上按住**滑鼠左鍵拖曳**，即可拉出藍色框選區一次選取多個子節點（若需平移畫布，可按住 `Space + 左鍵拖曳` 或 `右鍵/中鍵拖曳空白處`）。
2. **點選多選**：按住 **`Ctrl + 滑鼠左鍵`**（Mac 也支援 `Cmd + 滑鼠左鍵`）點擊多個子節點即可逐一加入/取消選取。
3. **拖曳搬移**：直接**拖曳**選取的單一或多個節點，放到其他節點上方（目標節點會亮起綠色虛線框）後放開，即可將它們移動成為該節點的新子節點。

---

## 4. 右鍵選單與 14 種插入項目

在任一節點上**按滑鼠右鍵**，或點擊上方中央工具列的 **`＋ ▾`**：

- **Zone**：為節點及其子樹加上虛線分區外框與標題。
- **Note / Comment**：附加筆記或評論。
- **Label**：附加標籤（逗號分隔可新增多個）。
- **Callout**：在節點右上方顯示醒目的黃色標註氣泡。
- **To-Do / Task**：加入可點擊勾選的待辦核取方塊，或設定任務優先級（`P1/P2/P3`）與完成度（`%`）。
- **Link / Embed Link**：加入可點擊開啟的超連結或嵌入網站標籤。
- **Attachment**：附加本機檔案，點擊標籤即可下載。
- **Sticker / Illustration / Local Image**：加入貼紙、插圖或上傳本機圖片縮圖。
- **Equation**：以等寬數學樣式顯示公式（如 `E = mc^2`）。

---

## 5. 禪意模式（Zen Mode）

- 編輯器預設使用低干擾的**半透明懸浮膠囊（Floating Zen HUD）**與柔白無格點畫布，滑鼠移上圖示才會顯示中文操作提示。
- 點擊右上角 **`禪`** 或按 **`Cmd/Ctrl + .`** 可隱藏所有控制項，進入 100% 純淨專注模式。

---

## 5. 本機存檔、`.xmind` / `.md`、Google Drive 與 Gemini / NotebookLM

- **直接儲存至本機電腦（`Cmd/Ctrl + S`）**：
  - 在 `☰` 選單點擊「**儲存到本機 .xmind**」或按 **`Cmd/Ctrl + S`**，即可選擇電腦上的資料夾直接存成 `.xmind` 檔案；開啟或儲存過本機 `.xmind` 後，後續編輯也會**自動同步寫回該本機檔案**。
  - 若使用不支援原生檔案存取的瀏覽器（如 Safari），會自動改為下載 `.xmind` 檔案。
- **檔案匯入 / 匯出**：支援標準 `.xmind`（新版 JSON 與 XMind 8 XML 皆相容）與 Markdown（`.md`）雙向匯入匯出。
- **Google Drive 自動同步**：在 `☰ → Google Drive / NotebookLM` 設定 Google OAuth Client ID 並勾選「編輯時自動同步到 Google Drive」，之後每次編輯會在 1.8 秒後自動備份 `.xmind` 至你的雲端硬碟。
- **Gemini & NotebookLM**：
  - 可一鍵匯出/複製為 Google NotebookLM 專用 Markdown 來源，或貼上 NotebookLM 產生的大綱直接轉成心智圖。
  - 填入 Gemini API Key 後，右鍵選單即可使用 **Grow Ideas**、**Work Breakdown** 與 **Explain**。
