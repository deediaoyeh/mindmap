const GEMINI_KEY_STORAGE = 'mindmap.gemini.apiKey';

export function getSavedGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  return (
    window.localStorage.getItem(GEMINI_KEY_STORAGE) ??
    (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) ??
    ''
  );
}

export function saveGeminiApiKey(apiKey: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(GEMINI_KEY_STORAGE, apiKey.trim());
}

/**
 * Calls Gemini API to brainstorm 4-6 concise subtopics for a selected node.
 */
export async function expandTopicWithGemini(
  apiKey: string,
  topicTitle: string,
  ancestorPath: string[],
): Promise<string[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('請先輸入 Gemini API Key');
  }

  const context =
    ancestorPath.length > 0 ? `上層脈絡：${ancestorPath.join(' > ')}\n` : '';
  const prompt = [
    context,
    `目前節點主題：「${topicTitle}」`,
    '請針對這個主題延伸出 4 到 6 個簡潔、具體的子主題（繁體中文，每個不超過 16 字）。',
    '請只回傳 JSON 字串陣列，例如：["子主題1", "子主題2"]',
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API 呼叫失敗 (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

  try {
    const parsed = JSON.parse(rawText);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => String(item).trim())
        .filter((s) => s.length > 0)
        .slice(0, 6);
    }
  } catch {
    // Fallback to line splitting if model didn't return strict JSON.
  }

  return rawText
    .split('\n')
    .map((line) => line.replace(/^[-*\d.\s"]+/, '').replace(/[",]+$/, '').trim())
    .filter((s) => s.length > 0)
    .slice(0, 6);
}
