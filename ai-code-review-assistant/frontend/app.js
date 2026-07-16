const API = ''; // same origin, backend serves this file too

const EXT = {
  c: 'c', cpp: 'cpp', python: 'py', java: 'java', javascript: 'js',
  typescript: 'ts', csharp: 'cs', go: 'go', rust: 'rs', php: 'php', ruby: 'rb',
};

let lastAnalysis = null; // keep last result for Copy Report

/* ---------------- Session helpers ---------------- */
function getToken() { return localStorage.getItem('token'); }
function getUser() {
  try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
}
function setSession(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}
function authHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2500);
}

/* ---------------- View switching ---------------- */
function showView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
  document.getElementById(`view-${name}`).classList.remove('hidden');
  document.querySelectorAll('.nav-link').forEach((b) => b.classList.toggle('active', b.dataset.view === name));

  if (name === 'history') loadHistory();
  if (name === 'account') refreshAccountView();
}

document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});

/* ---------------- Top bar user chip ---------------- */
function refreshUserChip() {
  const chip = document.getElementById('userChip');
  const user = getUser();
  if (user) {
    chip.textContent = `👤 ${user.name}`;
    chip.classList.remove('hidden');
  } else {
    chip.classList.add('hidden');
  }
}

/* ==================================================
   ANALYZER
================================================== */
const codeInput = document.getElementById('codeInput');
const languageSelect = document.getElementById('languageSelect');

function setLoading(isLoading) {
  document.getElementById('loadingBox').classList.toggle('hidden', !isLoading);
}
function showError(msg) {
  const box = document.getElementById('errorBox');
  box.textContent = msg;
  box.classList.remove('hidden');
}
function clearError() {
  document.getElementById('errorBox').classList.add('hidden');
}

document.getElementById('analyzeBtn').addEventListener('click', async () => {
  const code = codeInput.value;
  const language = languageSelect.value;

  clearError();
  document.getElementById('explainContent').classList.add('hidden');
  document.getElementById('resultsEmpty').classList.add('hidden');
  document.getElementById('resultsContent').classList.add('hidden');
  setLoading(true);

  try {
    const res = await fetch(`${API}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ code, language }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Analysis failed.');

    lastAnalysis = data;
    renderResults(data);
    if (getToken()) toast('Saved to your history');
  } catch (err) {
    showError(err.message);
  } finally {
    setLoading(false);
  }
});

function renderResults(data) {
  document.getElementById('resultsContent').classList.remove('hidden');

  document.getElementById('overallScore').textContent = data.overall_score ?? 0;
  document.getElementById('scoreSubtitle').textContent =
    `Analysis complete based on ${data.findings ? data.findings.length : 0} finding(s).`;

  const completeness = data.completeness_score ?? 0;
  document.getElementById('completenessLabel').textContent = `${completeness}/100`;
  document.getElementById('completenessBar').style.width = `${completeness}%`;

  document.getElementById('summaryText').textContent = data.summary || '';

  const container = document.getElementById('findingsContainer');
  container.innerHTML = '';

  const order = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
  const findings = (data.findings || []).slice().sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));

  let currentSeverity = null;
  findings.forEach((f) => {
    if (f.severity !== currentSeverity) {
      currentSeverity = f.severity;
      const h = document.createElement('div');
      h.className = `sev-${f.severity}`;
      h.style.fontWeight = '800';
      h.style.fontSize = '13px';
      h.style.letterSpacing = '0.06em';
      h.style.margin = '14px 0 8px';
      h.textContent = f.severity;
      container.appendChild(h);
    }
    const card = document.createElement('div');
    card.className = `finding sev-border-${f.severity}`;
    card.innerHTML = `
      <div class="finding-title">${escapeHtml(f.title)}</div>
      <div class="finding-desc">${escapeHtml(f.description)}</div>
    `;
    container.appendChild(card);
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

/* ---- Fix Code ---- */
document.getElementById('fixBtn').addEventListener('click', async () => {
  const code = codeInput.value;
  const language = languageSelect.value;
  clearError();
  setLoading(true);
  try {
    const res = await fetch(`${API}/api/fix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Fix failed.');
    codeInput.value = data.fixed_code;
    toast('Code updated with fixes — click Analyze Code to re-check');
  } catch (err) {
    showError(err.message);
  } finally {
    setLoading(false);
  }
});

/* ---- Explain Code ---- */
document.getElementById('explainBtn').addEventListener('click', async () => {
  const code = codeInput.value;
  const language = languageSelect.value;
  clearError();
  setLoading(true);
  try {
    const res = await fetch(`${API}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Explain failed.');
    document.getElementById('explainText').textContent = data.explanation;
    document.getElementById('explainContent').classList.remove('hidden');
  } catch (err) {
    showError(err.message);
  } finally {
    setLoading(false);
  }
});

/* ---- Copy Report ---- */
document.getElementById('copyReportBtn').addEventListener('click', async () => {
  if (!lastAnalysis) { toast('Analyze some code first'); return; }
  const lines = [
    `AI Code Review Assistant Report`,
    `Overall Score: ${lastAnalysis.overall_score}/100`,
    `Completeness: ${lastAnalysis.completeness_score}/100`,
    ``,
    `Summary: ${lastAnalysis.summary}`,
    ``,
    `Findings:`,
    ...(lastAnalysis.findings || []).map((f) => `- [${f.severity}] ${f.title}: ${f.description}`),
  ];
  await navigator.clipboard.writeText(lines.join('\n'));
  toast('Report copied to clipboard');
});

/* ---- Download Code ---- */
document.getElementById('downloadCodeBtn').addEventListener('click', () => {
  const code = codeInput.value;
  const ext = EXT[languageSelect.value] || 'txt';
  const blob = new Blob([code], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `code.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
});

/* ==================================================
   HISTORY
================================================== */
async function loadHistory() {
  const locked = document.getElementById('historyLocked');
  const list = document.getElementById('historyList');
  const empty = document.getElementById('historyEmpty');
  list.innerHTML = '';
  empty.classList.add('hidden');

  if (!getToken()) {
    locked.classList.remove('hidden');
    return;
  }
  locked.classList.add('hidden');

  try {
    const res = await fetch(`${API}/api/history`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not load history.');

    if (!data.history.length) {
      empty.classList.remove('hidden');
      return;
    }

    data.history.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'history-item';
      const date = new Date(item.created_at).toLocaleString();
      row.innerHTML = `
        <div>
          <div><strong>${item.language.toUpperCase()}</strong></div>
          <div class="meta">${date}</div>
        </div>
        <div style="display:flex;align-items:center;">
          <span class="score-tag">${item.overall_score}/100</span>
          <button class="btn btn-secondary" data-id="${item.id}">Delete</button>
        </div>
      `;
      row.querySelector('button').addEventListener('click', () => deleteHistory(item.id));
      list.appendChild(row);
    });
  } catch (err) {
    empty.textContent = err.message;
    empty.classList.remove('hidden');
  }
}

async function deleteHistory(id) {
  await fetch(`${API}/api/history/${id}`, { method: 'DELETE', headers: authHeaders() });
  loadHistory();
}

/* ==================================================
   ACCOUNT / AUTH
================================================== */
function refreshAccountView() {
  const user = getUser();
  document.getElementById('loggedOutBox').classList.toggle('hidden', !!user);
  document.getElementById('loggedInBox').classList.toggle('hidden', !user);
  if (user) {
    document.getElementById('profileName').textContent = user.name;
    document.getElementById('profileEmail').textContent = user.email;
  }
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('signinForm').classList.toggle('hidden', btn.dataset.tab !== 'signin');
    document.getElementById('signupForm').classList.toggle('hidden', btn.dataset.tab !== 'signup');
  });
});

function showAuthError(msg) {
  const box = document.getElementById('authError');
  box.textContent = msg;
  box.classList.remove('hidden');
}

document.getElementById('signinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  document.getElementById('authError').classList.add('hidden');
  const email = document.getElementById('signinEmail').value;
  const password = document.getElementById('signinPassword').value;
  try {
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Sign in failed.');
    setSession(data.token, data.user);
    refreshUserChip();
    refreshAccountView();
    toast(`Welcome back, ${data.user.name}!`);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById('signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  document.getElementById('authError').classList.add('hidden');
  const name = document.getElementById('signupName').value;
  const email = document.getElementById('signupEmail').value;
  const password = document.getElementById('signupPassword').value;
  try {
    const res = await fetch(`${API}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Sign up failed.');
    setSession(data.token, data.user);
    refreshUserChip();
    refreshAccountView();
    toast(`Account created — welcome, ${data.user.name}!`);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  clearSession();
  refreshUserChip();
  refreshAccountView();
  toast('Logged out');
});

/* ---------------- Init ---------------- */
refreshUserChip();
