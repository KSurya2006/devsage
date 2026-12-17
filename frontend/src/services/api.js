const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch (err) {
    throw new Error(`Cannot reach DevSage backend at ${API_BASE}. (${err.message})`);
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : await response.text();

  if (!response.ok) {
    const detail =
      (typeof data === 'object' && data !== null && (data.detail || data.message)) ||
      (typeof data === 'string' && data) ||
      `Request failed with HTTP ${response.status}`;
    throw new Error(detail);
  }
  return data;
}

async function diagnoseStream({ username, repoUrl, bugDescription, useMemory, onStep }) {
  const url = `${API_BASE}/diagnose/stream`;
  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        repo_url: repoUrl,
        bug_description: bugDescription,
        use_memory: useMemory,
      }),
    });
  } catch (err) {
    throw new Error(`Cannot reach DevSage backend at ${API_BASE}. (${err.message})`);
  }

  if (!response.ok || !response.body) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || `Request failed with HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const line = part
        .split('\n')
        .find((l) => l.startsWith('data:'));
      if (!line) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr);
      if (evt.event === 'step' && onStep) {
        onStep(evt.data);
      } else if (evt.event === 'result') {
        finalResult = evt.data;
      } else if (evt.event === 'error') {
        throw new Error(evt.detail || 'Diagnosis failed.');
      }
    }
  }

  if (!finalResult) {
    throw new Error('Diagnosis stream closed without a final result.');
  }
  return finalResult;
}

export const api = {
  baseUrl: API_BASE,
  getHealth: () => request('/health'),
  initSession: (username) =>
    request('/session', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),
  analyzeRepo: (repoUrl) =>
    request('/repo/analyze', {
      method: 'POST',
      body: JSON.stringify({ repo_url: repoUrl }),
    }),
  diagnose: ({ username, repoUrl, bugDescription, useMemory }) =>
    request('/diagnose', {
      method: 'POST',
      body: JSON.stringify({
        username,
        repo_url: repoUrl,
        bug_description: bugDescription,
        use_memory: useMemory,
      }),
    }),
  diagnoseStream,
  submitFeedback: ({ username, repoUrl, bugDescription, diagnosis, outcome, note, usedMemory }) =>
    request('/feedback', {
      method: 'POST',
      body: JSON.stringify({
        username,
        repo_url: repoUrl,
        bug_description: bugDescription,
        diagnosis,
        outcome,
        note,
        used_memory: usedMemory,
      }),
    }),
  getMemories: (username) =>
    request(`/memories?username=${encodeURIComponent(username)}`),
  deleteMemory: (memoryId, username) =>
    request(`/memories/${encodeURIComponent(memoryId)}?username=${encodeURIComponent(username)}`, {
      method: 'DELETE',
    }),
  getInsights: (username) =>
    request(`/insights?username=${encodeURIComponent(username)}`),
};
