/**
 * CC0 1.0 Public Domain Vector Asset Catalog for MindMap
 * Generates 730+ copyright-free SVG graphics (`data:image/svg+xml;utf8,...`)
 * organized across 3 tabs:
 *  - Marker: 246 categorized circular/geometric status & tag badges
 *  - Sticker: 252 categorized die-cut vector stickers & text stamps
 *  - Illustration: 240 categorized flat duotone vector scene cards
 *
 * License: CC0 1.0 Universal (Public Domain Dedication) — 100% free of copyright restrictions.
 */

export interface AssetItem {
  id: string;
  label: string;
  dataUrl: string;
}

export interface AssetCategory {
  id: string;
  name: string;
  items: AssetItem[];
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PALETTE_16: Array<{ name: string; hex: string; soft: string }> = [
  { name: '緋紅', hex: '#ef4444', soft: '#fee2e2' },
  { name: '珊瑚', hex: '#f43f5e', soft: '#ffe4e6' },
  { name: '暖橘', hex: '#f97316', soft: '#ffedd5' },
  { name: '琥珀', hex: '#f59e0b', soft: '#fef3c7' },
  { name: '金黃', hex: '#eab308', soft: '#fef9c3' },
  { name: '青檸', hex: '#84cc16', soft: '#ecfccb' },
  { name: '翠綠', hex: '#22c55e', soft: '#dcfce7' },
  { name: '祖母綠', hex: '#10b981', soft: '#d1fae5' },
  { name: '青綠', hex: '#14b8a6', soft: '#ccfbf1' },
  { name: '天青', hex: '#06b6d4', soft: '#cffafe' },
  { name: '天藍', hex: '#0ea5e9', soft: '#e0f2fe' },
  { name: '寶藍', hex: '#2563eb', soft: '#dbeafe' },
  { name: '靛藍', hex: '#6366f1', soft: '#e0e7ff' },
  { name: '紫羅蘭', hex: '#8b5cf6', soft: '#ede9fe' },
  { name: '洋紅', hex: '#d946ef', soft: '#fae8ff' },
  { name: '石板灰', hex: '#64748b', soft: '#f1f5f9' },
];

/* ============================================================================
 * 1. MARKERS (~246 CC0 Vector Badges across 10 Categories)
 * ========================================================================== */

function makeCircleBadgeSvg(bg: string, fgText: string, fontSize = 15): string {
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="14" fill="${bg}"/>
      <text x="16" y="16.5" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="system-ui,sans-serif" font-size="${fontSize}" font-weight="700">${escapeXml(fgText)}</text>
    </svg>`,
  );
}

function makePieProgressSvg(percent: number, color: string): string {
  const clamped = Math.max(0, Math.min(100, percent));
  if (clamped === 0) {
    return svgToDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="13" fill="#ffffff" stroke="${color}" stroke-width="2.5"/>
      </svg>`,
    );
  }
  if (clamped >= 100) {
    return svgToDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="14" fill="${color}"/>
        <path d="M10 16.5l4 4 8-8.5" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    );
  }
  const angle = (clamped / 100) * Math.PI * 2 - Math.PI / 2;
  const r = 13;
  const x = (16 + r * Math.cos(angle)).toFixed(2);
  const y = (16 + r * Math.sin(angle)).toFixed(2);
  const largeArc = clamped > 50 ? 1 : 0;
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="13" fill="#ffffff" stroke="${color}" stroke-width="2.2"/>
      <path d="M16 16 L16 3 A13 13 0 ${largeArc} 1 ${x} ${y} Z" fill="${color}"/>
    </svg>`,
  );
}

function makeFlagBadgeSvg(color: string, style: 'solid' | 'outline'): string {
  return style === 'solid'
    ? svgToDataUrl(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="14" fill="${color}"/>
          <path d="M11 8v16M11 9h11l-2.5 4 2.5 4H11" fill="#ffffff" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`,
      )
    : svgToDataUrl(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="13.5" fill="#ffffff" stroke="${color}" stroke-width="2"/>
          <path d="M11 8v16M11 9h11l-2.5 4 2.5 4H11" fill="${color}" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`,
      );
}

function makeStarBadgeSvg(color: string, inverted: boolean): string {
  const bg = inverted ? '#ffffff' : color;
  const fg = inverted ? color : '#ffffff';
  const stroke = inverted ? `stroke="${color}" stroke-width="2"` : '';
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="13.5" fill="${bg}" ${stroke}/>
      <polygon points="16,7 18.8,12.7 25,13.6 20.5,18 21.6,24.2 16,21.2 10.4,24.2 11.5,18 7,13.6 13.2,12.7" fill="${fg}"/>
    </svg>`,
  );
}

function buildMarkerCategories(): AssetCategory[] {
  // 1. Color Tags (32)
  const colorTags: AssetItem[] = [];
  for (const c of PALETTE_16) {
    colorTags.push({
      id: `m-tag-circle-${c.hex}`,
      label: `${c.name}圓標`,
      dataUrl: svgToDataUrl(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="${c.hex}"/></svg>`,
      ),
    });
    colorTags.push({
      id: `m-tag-diamond-${c.hex}`,
      label: `${c.name}菱標`,
      dataUrl: svgToDataUrl(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="7" y="7" width="18" height="18" rx="4" transform="rotate(45 16 16)" fill="${c.hex}"/></svg>`,
      ),
    });
  }

  // 2. Priority (27)
  const priorities: AssetItem[] = [];
  for (let n = 1; n <= 9; n += 1) {
    const col = PALETTE_16[(n - 1) * 1 % PALETTE_16.length].hex;
    priorities.push({
      id: `m-prio-${n}`,
      label: `優先級 ${n}`,
      dataUrl: makeCircleBadgeSvg(col, String(n), 16),
    });
  }
  for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'S']) {
    const idx = letter.charCodeAt(0) % PALETTE_16.length;
    priorities.push({
      id: `m-grade-${letter}`,
      label: `等級 ${letter}`,
      dataUrl: makeCircleBadgeSvg(PALETTE_16[idx].hex, letter, 15),
    });
  }
  for (const p of ['P0', 'P1', 'P2', 'P3', 'P4', 'OK', 'NG', 'QA', 'VIP']) {
    const col =
      p === 'P0' || p === 'NG'
        ? '#ef4444'
        : p === 'P1'
          ? '#f97316'
          : p === 'OK'
            ? '#10b981'
            : '#2563eb';
    priorities.push({
      id: `m-code-${p}`,
      label: `代碼 ${p}`,
      dataUrl: makeCircleBadgeSvg(col, p, 11),
    });
  }

  // 3. Task Progress (24)
  const taskProgress: AssetItem[] = [];
  const pctSteps = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100];
  for (const pct of pctSteps) {
    taskProgress.push({
      id: `m-prog-green-${pct}`,
      label: `進度 ${pct}%`,
      dataUrl: makePieProgressSvg(pct, '#10b981'),
    });
  }
  for (const pct of [0, 25, 50, 75, 100]) {
    taskProgress.push({
      id: `m-prog-blue-${pct}`,
      label: `藍色進度 ${pct}%`,
      dataUrl: makePieProgressSvg(pct, '#2563eb'),
    });
  }
  for (const [id, lbl, col, sym] of [
    ['play', '進行中', '#10b981', '▶'],
    ['pause', '暫停', '#f59e0b', '❚❚'],
    ['stop', '停止', '#ef4444', '■'],
    ['wait', '等待', '#64748b', '…'],
    ['redo', '重試', '#0ea5e9', '↻'],
    ['block', '阻擋', '#dc2626', '✕'],
  ]) {
    taskProgress.push({
      id: `m-state-${id}`,
      label: lbl,
      dataUrl: makeCircleBadgeSvg(col, sym, 13),
    });
  }

  // 4. Flags (32)
  const flags: AssetItem[] = [];
  for (const c of PALETTE_16) {
    flags.push({
      id: `m-flag-solid-${c.hex}`,
      label: `${c.name}實心旗`,
      dataUrl: makeFlagBadgeSvg(c.hex, 'solid'),
    });
    flags.push({
      id: `m-flag-out-${c.hex}`,
      label: `${c.name}空心旗`,
      dataUrl: makeFlagBadgeSvg(c.hex, 'outline'),
    });
  }

  // 5. Stars (32)
  const stars: AssetItem[] = [];
  for (const c of PALETTE_16) {
    stars.push({
      id: `m-star-solid-${c.hex}`,
      label: `${c.name}星章`,
      dataUrl: makeStarBadgeSvg(c.hex, false),
    });
    stars.push({
      id: `m-star-inv-${c.hex}`,
      label: `${c.name}白底星`,
      dataUrl: makeStarBadgeSvg(c.hex, true),
    });
  }

  // 6. Arrows & Trends (24)
  const arrows: AssetItem[] = [];
  const arrowGlyphs = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  for (const [prefix, name, col] of [
    ['up', '綠系方向', '#10b981'],
    ['down', '紅系方向', '#ef4444'],
    ['nav', '藍系方向', '#2563eb'],
  ]) {
    arrowGlyphs.forEach((g, idx) => {
      arrows.push({
        id: `m-arr-${prefix}-${idx}`,
        label: `${name} ${g}`,
        dataUrl: makeCircleBadgeSvg(col, g, 16),
      });
    });
  }

  // 7. Audit & Symbols (28)
  const symbols: AssetItem[] = [];
  const symDefs: Array<[string, string, string]> = [
    ['✓', '核准通過', '#10b981'],
    ['✕', '退回修正', '#ef4444'],
    ['!', '重要警示', '#f97316'],
    ['?', '待確認疑問', '#3b82f6'],
    ['★', '重點精選', '#eab308'],
    ['♥', '喜愛肯定', '#f43f5e'],
    ['⚡', '高效率閃電', '#f59e0b'],
    ['✦', '關鍵亮點', '#8b5cf6'],
    ['◎', '核心目標', '#0ea5e9'],
    ['▲', '上升注意', '#22c55e'],
    ['▼', '下降注意', '#ef4444'],
    ['◆', '里程節點', '#6366f1'],
    ['●', '紀錄點', '#475569'],
    ['❖', '模組組合', '#14b8a6'],
    ['⊕', '新增擴充', '#2563eb'],
    ['⊖', '精簡刪減', '#f43f5e'],
    ['⊗', '衝突互斥', '#dc2626'],
    ['⊙', '聚焦中心', '#d946ef'],
    ['✓', '深藍完成', '#1d4ed8'],
    ['!', '紫色提醒', '#7c3aed'],
    ['?', '橘色提問', '#ea580c'],
    ['#', '標籤編號', '#0891b2'],
    ['@', '指派對象', '#059669'],
    ['$', '預算成本', '#ca8a04'],
    ['%', '比率指標', '#4f46e5'],
    ['&', '關聯連結', '#64748b'],
    ['§', '法規條款', '#334155'],
    ['¶', '段落備註', '#9333ea'],
  ];
  symDefs.forEach(([sym, lbl, col], idx) => {
    symbols.push({
      id: `m-sym-${idx}`,
      label: lbl,
      dataUrl: makeCircleBadgeSvg(col, sym, 15),
    });
  });

  // 8. Calendar, Quarters & Weekdays (27)
  const calendar: AssetItem[] = [];
  for (let m = 1; m <= 12; m += 1) {
    calendar.push({
      id: `m-month-${m}`,
      label: `${m}月`,
      dataUrl: makeCircleBadgeSvg('#0284c7', `${m}M`, 11),
    });
  }
  for (const q of ['Q1', 'Q2', 'Q3', 'Q4']) {
    calendar.push({
      id: `m-quarter-${q}`,
      label: `季度 ${q}`,
      dataUrl: makeCircleBadgeSvg('#7c3aed', q, 12),
    });
  }
  for (const w of ['W1', 'W2', 'W3', 'W4']) {
    calendar.push({
      id: `m-week-${w}`,
      label: `週次 ${w}`,
      dataUrl: makeCircleBadgeSvg('#0d9488', w, 11),
    });
  }
  for (const d of ['一', '二', '三', '四', '五', '六', '日']) {
    const isWeekend = d === '六' || d === '日';
    calendar.push({
      id: `m-day-${d}`,
      label: `星期${d}`,
      dataUrl: makeCircleBadgeSvg(isWeekend ? '#f43f5e' : '#475569', d, 14),
    });
  }

  // 9. Math & Logic (20)
  const mathItems: AssetItem[] = [
    '+',
    '−',
    '×',
    '÷',
    '=',
    '≠',
    '≈',
    '>',
    '<',
    '≥',
    '≤',
    '±',
    '∞',
    '∑',
    '∏',
    '√',
    '∆',
    'π',
    '∩',
    '∪',
  ].map((op, i) => ({
    id: `m-math-${i}`,
    label: `符號 ${op}`,
    dataUrl: makeCircleBadgeSvg('#334155', op, 15),
  }));

  return [
    { id: 'marker-tags', name: '色彩標籤 (Color Tags)', items: colorTags },
    { id: 'marker-prio', name: '優先順序與等級 (Priority)', items: priorities },
    { id: 'marker-task', name: '任務進度 (Task Progress)', items: taskProgress },
    { id: 'marker-flag', name: '旗標 (Flags)', items: flags },
    { id: 'marker-star', name: '星級評等 (Stars)', items: stars },
    { id: 'marker-arrow', name: '方向與趨勢 (Arrows)', items: arrows },
    { id: 'marker-sym', name: '狀態與檢核 (Status & Audit)', items: symbols },
    { id: 'marker-cal', name: '月份季度與星期 (Calendar)', items: calendar },
    { id: 'marker-math', name: '數學與邏輯 (Math & Logic)', items: mathItems },
  ];
}

/* ============================================================================
 * 2. STICKERS (~252 CC0 Die-Cut Stickers & Stamps across 10 Categories)
 * ========================================================================== */

function makeDieCutStickerSvg(
  glyph: string,
  bgSoft: string,
  borderHex: string,
): string {
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
      <rect x="3" y="3" width="34" height="34" rx="11" fill="${bgSoft}" stroke="${borderHex}" stroke-width="2.2"/>
      <text x="20" y="21" text-anchor="middle" dominant-baseline="central" font-size="20">${escapeXml(glyph)}</text>
    </svg>`,
  );
}

function makeStampStickerSvg(text: string, bg: string): string {
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32">
      <rect x="2" y="4" width="44" height="24" rx="7" fill="${bg}" stroke="#ffffff" stroke-width="2"/>
      <rect x="4" y="6" width="40" height="20" rx="5" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1" stroke-dasharray="3 2"/>
      <text x="24" y="16.5" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="system-ui,sans-serif" font-size="11" font-weight="800">${escapeXml(text)}</text>
    </svg>`,
  );
}

const STICKER_SETS: Array<{
  id: string;
  name: string;
  colorIdx: number;
  entries: Array<[string, string]>;
}> = [
  {
    id: 'st-emotion',
    name: '情緒與回饋 (Reactions)',
    colorIdx: 4,
    entries: [
      ['😀', '開心'], ['😄', '微笑'], ['😁', '燦笑'], ['🥳', '慶祝'], ['😎', '自信'],
      ['🤔', '思考'], ['🧐', '觀察'], ['🤩', '驚艷'], ['😊', '溫暖'], ['🙌', '歡呼'],
      ['👏', '鼓掌'], ['👍', '讚許'], ['👌', '沒問題'], ['🤝', '合作'], ['💪', '加油'],
      ['🙏', '感謝'], ['🫡', '收到'], ['😮', '驚訝'], ['😴', '休息'], ['🤯', '腦洞大開'],
      ['❤️', '紅心'], ['🧡', '橘心'], ['💛', '黃心'], ['💚', '綠心'], ['💙', '藍心'],
      ['💜', '紫心'],
    ],
  },
  {
    id: 'st-office',
    name: '辦公與商務 (Office & Work)',
    colorIdx: 11,
    entries: [
      ['💼', '公事包'], ['📁', '資料夾'], ['📂', '開啟檔案'], ['📄', '文件'], ['📊', '報表'],
      ['📈', '成長趨勢'], ['📉', '下降趨勢'], ['📋', '清單'], ['📌', '圖釘'], ['📍', '定位'],
      ['📎', '迴紋針'], ['✂️', '剪裁'], ['📏', '尺規'], ['📐', '三角板'], ['🖊️', '鋼筆'],
      ['✏️', '鉛筆'], ['📝', '備忘錄'], ['📬', '信箱'], ['📧', '電子郵件'], ['☎️', '電話'],
      ['📅', '日曆'], ['📆', '撕頁曆'], ['📇', '索引卡'], ['🗄️', '檔案櫃'], ['🏢', '辦公大樓'],
      ['🪪', '識別證'],
    ],
  },
  {
    id: 'st-agile',
    name: '專案與敏捷目標 (Project & Goals)',
    colorIdx: 0,
    entries: [
      ['🎯', '精準目標'], ['🚀', '快速啟動'], ['🔥', '熱門焦點'], ['⭐', '核心重點'], ['🌟', '閃耀亮點'],
      ['💡', '創新點子'], ['⚡', '即時行動'], ['🏆', '冠軍成果'], ['🥇', '第一名'], ['🥈', '第二名'],
      ['🥉', '第三名'], ['🎖️', '榮譽勳章'], ['🏅', '獎牌'], ['🚩', '里程旗'], ['🏁', '終點旗'],
      ['🧭', '策略指南'], ['⚓', '穩定錨點'], ['🔑', '關鍵鑰匙'], ['🔓', '解鎖'], ['🔒', '鎖定保護'],
      ['🛡️', '安全防護'], ['⚙️', '機制設定'], ['🧩', '模組拼圖'], ['🧱', '基礎積木'], ['🪜', '階梯成長'],
    ],
  },
  {
    id: 'st-edu',
    name: '學習與研究 (Education & Science)',
    colorIdx: 7,
    entries: [
      ['📚', '書籍堆'], ['📖', '展開書本'], ['📘', '藍皮書'], ['📗', '綠皮書'], ['📙', '橘皮書'],
      ['📕', '紅皮書'], ['📓', '筆記本'], ['🎓', '畢業帽'], ['🏫', '學校'], ['🔬', '顯微鏡'],
      ['🔭', '望遠鏡'], ['🧪', '試管實驗'], ['🧫', '培養皿'], ['🧬', '基因雙股'], ['⚛️', '原子核心'],
      ['🧮', '算盤計算'], ['🧠', '大腦思維'], ['🌍', '地球視野'], ['🗺️', '世界地圖'], ['🏛️', '博物館'],
      ['🎨', '美術調色'], ['🎭', '戲劇藝術'], ['🎵', '音符'], ['🎹', '鍵盤音樂'], ['🎤', '演講麥克風'],
    ],
  },
  {
    id: 'st-tech',
    name: '科技與數位開發 (Tech & AI)',
    colorIdx: 12,
    entries: [
      ['💻', '筆記型電腦'], ['🖥️', '桌上型螢幕'], ['⌨️', '鍵盤輸入'], ['🖱️', '滑鼠操作'], ['📱', '智慧手機'],
      ['📲', '行動推播'], ['🔋', '電池電力'], ['🔌', '電源連接'], ['💾', '儲存磁片'], ['💿', '光碟資料'],
      ['📡', '衛星通訊'], ['🛜', '無線網路'], ['🤖', 'AI 機器人'], ['👾', '互動遊戲'], ['🕹️', '搖桿控制'],
      ['📷', '數位相機'], ['🎥', '攝影機'], ['🎬', '影片剪輯'], ['🎧', '耳機聆聽'], ['🔊', '擴音喇叭'],
      ['🔍', '放大搜尋'], ['🔎', '細節檢視'], ['🛠️', '開發工具'], ['🔧', '扳手調整'], ['🔨', '建構打造'],
    ],
  },
  {
    id: 'st-life',
    name: '生活與健康運動 (Health & Sports)',
    colorIdx: 6,
    entries: [
      ['🏃', '跑步運動'], ['🚴', '單車騎行'], ['🏊', '游泳'], ['🧘', '冥想專注'], ['⚽', '足球'],
      ['🏀', '籃球'], ['🎾', '網球'], ['🏐', '排球'], ['🏓', '桌球'], ['🏸', '羽球'],
      ['🥊', '拳擊挑戰'], ['⛳', '高爾夫'], ['🎣', '釣魚休閒'], ['🏕️', '露營戶外'], ['🩺', '健康檢查'],
      ['💊', '保健補給'], ['🩹', '修復貼布'], ['🧬', '生技健康'], ['🛌', '充足睡眠'], ['🚿', '清爽盥洗'],
      ['🧹', '整理清掃'], ['🧺', '收納籃'], ['🪴', '室內盆栽'], ['🛋️', '居家沙發'], ['🏠', '溫馨家庭'],
    ],
  },
  {
    id: 'st-travel',
    name: '旅遊與交通運輸 (Travel & Transit)',
    colorIdx: 10,
    entries: [
      ['✈️', '飛機航班'], ['🚄', '高速鐵路'], ['🚆', '火車通勤'], ['🚇', '捷運地鐵'], ['🚌', '公車巴士'],
      ['🚗', '汽車自駕'], ['🚕', '計程車'], ['🚲', '腳踏車'], ['🛵', '機車'], ['🚢', '郵輪航行'],
      ['⛵', '帆船探索'], ['🚁', '直升機'], ['🚀', '太空探索'], ['🧳', '旅行箱'], ['🎒', '後背包'],
      ['🏖️', '海灘度假'], ['🏔️', '高山百岳'], ['🌋', '火山地景'], ['🏝️', '無人島嶼'], ['🗽', '地標建築'],
      ['🗼', '高塔地標'], ['🏰', '古堡文化'], ['⛩️', '神社文化'], ['🌉', '跨海大橋'], ['⛺', '營地帳篷'],
    ],
  },
  {
    id: 'st-nature',
    name: '自然生態與天氣 (Nature & Weather)',
    colorIdx: 8,
    entries: [
      ['☀️', '晴朗太陽'], ['🌤️', '晴時多雲'], ['⛅', '多雲'], ['🌧️', '下雨'], ['⛈️', '雷陣雨'],
      ['❄️', '雪花冰晶'], ['🌈', '彩虹希望'], ['🌙', '彎月夜晚'], ['⭐', '星空'], ['🌊', '海洋波浪'],
      ['💧', '水滴資源'], ['🌱', '新芽成長'], ['🌿', '草本綠葉'], ['🍀', '四葉幸運草'], ['🌲', '常青樹'],
      ['🌳', '大樹根基'], ['🌴', '棕櫚樹'], ['🌵', '仙人掌'], ['🌸', '櫻花盛開'], ['🌻', '向日葵'],
      ['🌺', '扶桑花'], ['🌷', '鬱金香'], ['🍁', '楓葉秋天'], ['🍄', '森林蘑菇'], ['🦋', '蝴蝶蛻變'],
    ],
  },
  {
    id: 'st-food',
    name: '餐飲與節慶禮物 (Food & Party)',
    colorIdx: 2,
    entries: [
      ['☕', '熱咖啡'], ['🍵', '品茶時光'], ['🧋', '珍珠奶茶'], ['🧃', '果汁飲品'], ['🍎', '紅蘋果'],
      ['🍊', '柑橘'], ['🍋', '黃檸檬'], ['🍇', '葡萄'], ['🍓', '草莓'], ['🍑', '水蜜桃'],
      ['🥑', '酪梨健康'], ['🥐', '可頌麵包'], ['🍞', '吐司早餐'], ['🥗', '生菜沙拉'], ['🍱', '精緻便當'],
      ['🍜', '熱湯麵'], ['🍕', '披薩分享'], ['🍰', '切片蛋糕'], ['🎂', '生日蛋糕'], ['🍪', '手工餅乾'],
      ['🎁', '驚喜禮物'], ['🎈', '派對氣球'], ['🎉', '拉炮慶賀'], ['🎊', '彩球歡慶'], ['🕯️', '溫馨燭光'],
    ],
  },
];

function buildStickerCategories(): AssetCategory[] {
  const categories: AssetCategory[] = STICKER_SETS.map((set) => {
    const pal = PALETTE_16[set.colorIdx % PALETTE_16.length];
    return {
      id: set.id,
      name: set.name,
      items: set.entries.map(([glyph, label], idx) => ({
        id: `${set.id}-${idx}`,
        label,
        dataUrl: makeDieCutStickerSvg(glyph, pal.soft, pal.hex),
      })),
    };
  });

  // 10. Text Stamp Stickers (27)
  const stamps: Array<[string, string]> = [
    ['HOT', '#ef4444'], ['NEW', '#10b981'], ['TOP', '#f97316'], ['VIP', '#eab308'],
    ['OK', '#22c55e'], ['TODO', '#3b82f6'], ['DONE', '#059669'], ['WIP', '#f59e0b'],
    ['BUG', '#dc2626'], ['FIX', '#0ea5e9'], ['IDEA', '#8b5cf6'], ['GOAL', '#f43f5e'],
    ['KEY', '#6366f1'], ['MUST', '#e11d48'], ['RISK', '#d97706'], ['SAFE', '#14b8a6'],
    ['PRO', '#0f172a'], ['WIN', '#ca8a04'], ['BETA', '#7c3aed'], ['MVP', '#2563eb'],
    ['V1.0', '#475569'], ['V2.0', '#0284c7'], ['AI', '#9333ea'], ['SYNC', '#0891b2'],
    ['NOTE', '#64748b'], ['PASS', '#16a34a'], ['HOLD', '#ea580c'],
  ];

  categories.push({
    id: 'st-stamps',
    name: '文字印章貼紙 (Text Stamps)',
    items: stamps.map(([txt, col]) => ({
      id: `st-stamp-${txt}`,
      label: `${txt} 印章`,
      dataUrl: makeStampStickerSvg(txt, col),
    })),
  });

  return categories;
}

/* ============================================================================
 * 3. ILLUSTRATIONS (~240 CC0 Flat Duotone Vector Scene Cards across 10 Categories)
 * ========================================================================== */

const SCENE_SHAPES: Array<(fg: string, accent: string) => string> = [
  // 0: Bar chart card
  (fg, ac) =>
    `<rect x="10" y="24" width="5" height="12" rx="1.5" fill="${fg}"/><rect x="18" y="17" width="5" height="19" rx="1.5" fill="${ac}"/><rect x="26" y="11" width="5" height="25" rx="1.5" fill="${fg}"/><rect x="34" y="19" width="5" height="17" rx="1.5" fill="${ac}"/>`,
  // 1: Rising trend line
  (fg, ac) =>
    `<polyline points="9,32 18,24 25,27 37,13" fill="none" stroke="${fg}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="37" cy="13" r="4" fill="${ac}"/>`,
  // 2: Donut / Pie chart
  (fg, ac) =>
    `<circle cx="24" cy="24" r="12" fill="none" stroke="${ac}" stroke-width="5"/><path d="M24 12 A12 12 0 1 1 12 24" fill="none" stroke="${fg}" stroke-width="5" stroke-linecap="round"/>`,
  // 3: Target bullseye
  (fg, ac) =>
    `<circle cx="24" cy="24" r="13" fill="none" stroke="${fg}" stroke-width="2.5"/><circle cx="24" cy="24" r="7.5" fill="none" stroke="${ac}" stroke-width="2.5"/><circle cx="24" cy="24" r="3" fill="${fg}"/>`,
  // 4: Browser / App window
  (fg, ac) =>
    `<rect x="8" y="11" width="32" height="26" rx="4" fill="#ffffff" stroke="${fg}" stroke-width="2"/><line x1="8" y1="18" x2="40" y2="18" stroke="${fg}" stroke-width="2"/><circle cx="13" cy="14.5" r="1.5" fill="${ac}"/><rect x="13" y="22" width="14" height="10" rx="2" fill="${ac}" opacity="0.45"/>`,
  // 5: Cloud node
  (fg, ac) =>
    `<path d="M15 32h19a6 6 0 0 0 .5-12A9 9 0 0 0 17 17a7 7 0 0 0-2 15z" fill="#ffffff" stroke="${fg}" stroke-width="2.2"/><circle cx="24" cy="25" r="3" fill="${ac}"/>`,
  // 6: Layered stack / Database
  (fg, ac) =>
    `<ellipse cx="24" cy="14" rx="12" ry="4.5" fill="${ac}"/><path d="M12 14v10c0 2.5 5.4 4.5 12 4.5s12-2 12-4.5V14" fill="none" stroke="${fg}" stroke-width="2.2"/><path d="M12 21v10c0 2.5 5.4 4.5 12 4.5s12-2 12-4.5V21" fill="none" stroke="${fg}" stroke-width="2.2"/>`,
  // 7: Lightbulb idea
  (fg, ac) =>
    `<path d="M24 10a9 9 0 0 0-5 16.5V31h10v-4.5A9 9 0 0 0 24 10z" fill="${ac}" stroke="${fg}" stroke-width="2"/><line x1="20" y1="35" x2="28" y2="35" stroke="${fg}" stroke-width="2.5" stroke-linecap="round"/>`,
  // 8: Open book / Document
  (fg, ac) =>
    `<path d="M9 13h12a3 3 0 0 1 3 3v19a3 3 0 0 0-3-3H9z" fill="#ffffff" stroke="${fg}" stroke-width="2"/><path d="M39 13H27a3 3 0 0 0-3 3v19a3 3 0 0 1 3-3h12z" fill="${ac}" opacity="0.35" stroke="${fg}" stroke-width="2"/>`,
  // 9: Shield check
  (fg, ac) =>
    `<path d="M24 9l12 4.5v9c0 7.5-5.2 13.5-12 16-6.8-2.5-12-8.5-12-16v-9z" fill="#ffffff" stroke="${fg}" stroke-width="2.2"/><path d="M18.5 24l4 4 7-7.5" fill="none" stroke="${ac}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  // 10: Network hierarchy
  (fg, ac) =>
    `<rect x="19" y="9" width="10" height="8" rx="2" fill="${fg}"/><rect x="9" y="29" width="10" height="8" rx="2" fill="${ac}"/><rect x="29" y="29" width="10" height="8" rx="2" fill="${ac}"/><path d="M24 17v6M14 23h20M14 23v6M34 23v6" stroke="${fg}" stroke-width="2"/>`,
  // 11: Calendar milestone
  (fg, ac) =>
    `<rect x="10" y="12" width="28" height="25" rx="4" fill="#ffffff" stroke="${fg}" stroke-width="2"/><rect x="10" y="12" width="28" height="7" rx="2" fill="${fg}"/><circle cx="18" cy="26" r="2.5" fill="${ac}"/><circle cx="26" cy="26" r="2.5" fill="${fg}"/><circle cx="32" cy="31" r="2.5" fill="${ac}"/>`,
];

const ILLUSTRATION_CATEGORIES_META: Array<{
  id: string;
  name: string;
  baseColorIdx: number;
  topics: string[];
}> = [
  {
    id: 'il-analytics',
    name: '商業分析與圖表 (Analytics & Charts)',
    baseColorIdx: 11,
    topics: [
      '營收長條圖', '月度趨勢線', '市場佔比圓餅', '年度目標達成', '數據儀表板', '雲端指標庫',
      '資料倉儲分析', '洞察靈感報告', '財務雙頁報表', '風控合規檢核', '組織績效樹', '季度排程表',
      '轉換漏斗圖', '客群成長曲線', '預算配置比例', '北極星指標', '即時監控面板', '預測模型雲',
      '多維度資料集', '策略亮點摘要', '產業研究手冊', '稽核認證標章', '跨部門指標網', '里程碑時程卡',
    ],
  },
  {
    id: 'il-tech',
    name: '軟體架構與 AI 雲端 (Cloud, Dev & AI)',
    baseColorIdx: 12,
    topics: [
      '伺服器負載圖', '流量監控曲線', '資源分配環', '精準演算法', '前端應用視窗', '混合雲架構',
      '關聯式資料庫', 'AI 模型推理', 'API 規格文件', '資安防護盾', '微服務拓撲', '版本發佈計畫',
      '容器叢集狀態', '延遲最佳化', '快取命中率', '核心模組定位', '後台管理介面', '邊緣運算節點',
      '向量知識庫', '自動化工作流', '開源技術手冊', '零信任安全', '分散式節點網', '迭代衝刺週期',
    ],
  },
  {
    id: 'il-edu',
    name: '教育閱讀與學術研究 (Education & Research)',
    baseColorIdx: 7,
    topics: [
      '學習成效統計', '進步曲線追蹤', '學分結構比例', '核心素養目標', '數位學習平台', '雲端圖書資源',
      '文獻資料庫', '研究假設發想', '精讀筆記雙頁', '學術倫理認證', '知識概念圖譜', '學期課表規劃',
      '閱讀量分析', '理解力成長', '多元領域分佈', '考題重點鎖定', '線上課程視窗', '共享教材空間',
      '實驗數據彙整', '創新教案靈感', '專題論文架構', '評量檢核通過', '跨學科連結網', '讀書會進度表',
    ],
  },
  {
    id: 'il-creative',
    name: '創意設計與多媒體 (Creative & Media)',
    baseColorIdx: 14,
    topics: [
      '色彩權重分佈', '動態節奏曲線', '版面黃金比例', '視覺焦點中心', '設計畫布視窗', '雲端素材庫',
      '圖層資產管理', '創意靈感火花', '品牌故事跨頁', '原創授權保護', '設計系統架構', '製作排程甘特',
      '聲波頻率圖', '流量互動走勢', '色相環配置', '受眾定位核心', '剪輯預覽視窗', '串流媒體雲',
      '字型樣式目錄', '概念草圖發想', '分鏡腳本手冊', '品質完稿確認', '多通路發佈網', '展演活動日曆',
    ],
  },
  {
    id: 'il-goals',
    name: '目標管理與時間規劃 (Goals & Productivity)',
    baseColorIdx: 2,
    topics: [
      '習慣累積柱狀', '專注力成長線', '時間分配圓餅', 'OKR 核心目標', '每日任務看板', '雲端同步備份',
      '知識卡片盒', '高效行動點子', '週復盤雙頁誌', '自律達成徽章', '目標拆解結構', '月度打卡日曆',
      '能量管理統計', '複利效應曲線', '生活平衡輪', '第一優先靶心', '番茄鐘工作窗', '跨裝置任務雲',
      '專案歸檔清單', '突破瓶頸靈感', '年度願景手冊', '里程驗收完成', '行動依賴關係', '關鍵截止日程',
    ],
  },
  {
    id: 'il-team',
    name: '團隊協作與專案溝通 (Teamwork & Agile)',
    baseColorIdx: 9,
    topics: [
      '團隊產能圖表', '衝刺燃盡曲線', '角色分工佔比', '共識對齊目標', '協作白板視窗', '共享雲端空間',
      '會議紀錄歸檔', '腦力激盪提案', '交接手冊雙頁', '團隊公約認證', '組織匯報架構', '雙週迭代日曆',
      '滿意度調查圖', '溝通效率提升', '資源投入比例', '專案北極星', '遠距視訊介面', '跨國協作雲',
      '需求池資料庫', '創新工作坊', '新人引導指南', '品質互評通過', '利害關係人網', '發佈時程規劃',
    ],
  },
  {
    id: 'il-finance',
    name: '金融理財與電子商務 (Finance & Commerce)',
    baseColorIdx: 4,
    topics: [
      '營收損益柱圖', '資產淨值走勢', '投資組合配置', '獲利目標達成', '電商商品櫥窗', '雲端金流服務',
      '帳務明細帳冊', '商機開發構想', '財報損益雙頁', '交易安全認證', '供應鏈通路網', '結算報稅日曆',
      '客單價對比圖', '回購率成長線', '成本結構分析', '核心定價策略', '購物車結帳頁', '跨境物流雲',
      '庫存盤點資料', '促銷企劃點子', '合約條款手冊', '風控審核通過', '分銷合作體系', '檔期促銷時程',
    ],
  },
  {
    id: 'il-health',
    name: '健康生活與運動科學 (Wellness & Lifestyle)',
    baseColorIdx: 6,
    topics: [
      '每日步數統計', '心率變化曲線', '營養攝取比例', '健康體態目標', '運動紀錄面板', '雲端健康日誌',
      '體檢數據檔案', '舒壓正念靈感', '飲食食譜手冊', '安心防護認證', '身心平衡系統', '訓練週期課表',
      '睡眠品質分佈', '體能耐力提升', '水分補給達成', '專注呼吸練習', '穿戴裝置畫面', '個人健康雲',
      '過敏原紀錄庫', '居家運動點子', '保健知識指南', '定期追蹤完成', '醫療照護網絡', '季節養生日曆',
    ],
  },
  {
    id: 'il-eco',
    name: '自然生態與永續發展 (Sustainability & ESG)',
    baseColorIdx: 8,
    topics: [
      '減碳成效柱圖', '綠能發電趨勢', '再生資源比例', '淨零排放目標', '環境監測視窗', '智慧電網雲端',
      '生態調查資料', '綠色創新方案', '永續報告書頁', '環保標章認證', '循環經濟鏈結', '節氣生態日曆',
      '水資源統計圖', '森林覆蓋成長', '清潔能源結構', '生物多樣核心', '碳足跡儀表板', '氣候模型雲',
      '物種基因圖庫', '節能減廢點子', '環境教育讀本', 'ESG 稽核通過', '綠色供應鏈網', '植樹行動時程',
    ],
  },
  {
    id: 'il-places',
    name: '城市建築與地圖探索 (Places & Navigation)',
    baseColorIdx: 10,
    topics: [
      '區域人口統計', '旅運流量曲線', '土地利用比例', '地標導航中心', '地圖路線視窗', '智慧城市雲端',
      '地理空間圖層', '行程規劃靈感', '旅遊指南跨頁', '安全旅宿認證', '交通路網拓撲', '出發航班日曆',
      '景點熱度排行', '通勤時間優化', '商圈分佈結構', '目的地定位點', '街景導覽介面', '即時路況雲',
      '文化資產檔案', '私房路線探索', '城市走讀手冊', '無障礙設施章', '區域聯防路網', '節慶活動時程',
    ],
  },
];

function makeIllustrationCardSvg(
  shapeIndex: number,
  bgSoft: string,
  fgHex: string,
  accentHex: string,
): string {
  const shapeFn = SCENE_SHAPES[shapeIndex % SCENE_SHAPES.length];
  return svgToDataUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
      <rect x="2" y="2" width="44" height="44" rx="12" fill="${bgSoft}" stroke="${fgHex}" stroke-opacity="0.25" stroke-width="1.5"/>
      ${shapeFn(fgHex, accentHex)}
    </svg>`,
  );
}

function buildIllustrationCategories(): AssetCategory[] {
  return ILLUSTRATION_CATEGORIES_META.map((cat) => {
    const primary = PALETTE_16[cat.baseColorIdx % PALETTE_16.length];
    const secondary = PALETTE_16[(cat.baseColorIdx + 3) % PALETTE_16.length];
    return {
      id: cat.id,
      name: cat.name,
      items: cat.topics.map((topicLabel, idx) => {
        const useAlt = idx >= 12;
        const p = useAlt ? secondary : primary;
        const ac = useAlt ? primary.hex : secondary.hex;
        return {
          id: `${cat.id}-${idx}`,
          label: topicLabel,
          dataUrl: makeIllustrationCardSvg(idx, p.soft, p.hex, ac),
        };
      }),
    };
  });
}

let cachedMarkers: AssetCategory[] | null = null;
let cachedStickers: AssetCategory[] | null = null;
let cachedIllustrations: AssetCategory[] | null = null;

export function getMarkerCatalog(): AssetCategory[] {
  if (!cachedMarkers) cachedMarkers = buildMarkerCategories();
  return cachedMarkers;
}

export function getStickerCatalog(): AssetCategory[] {
  if (!cachedStickers) cachedStickers = buildStickerCategories();
  return cachedStickers;
}

export function getIllustrationCatalog(): AssetCategory[] {
  if (!cachedIllustrations) cachedIllustrations = buildIllustrationCategories();
  return cachedIllustrations;
}

export function isImageAssetValue(val?: string): boolean {
  return Boolean(val && val.startsWith('data:image/'));
}
