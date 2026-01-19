const loginForm = document.getElementById('merchant-login');
const loginStatus = document.getElementById('login-status');
const portal = document.getElementById('portal');
const leadList = document.getElementById('lead-list');
const leadInfo = document.getElementById('lead-info');
const loadMore = document.getElementById('load-more');
const toast = document.getElementById('toast');
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

let nextCursor = null;
let leadsCache = [];

const showToast = (message) => {
  toast.textContent = message;
  toast.classList.add('show');
  window.setTimeout(() => toast.classList.remove('show'), 2000);
};

const safeJsonFetch = async (url, options = {}) => {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return { ok: false, error: { message: 'Non-JSON response', code: 'non_json' } };
    }
    return data;
  } catch (error) {
    return { ok: false, error: { message: 'Network error', code: 'network_error' } };
  } finally {
    window.clearTimeout(timeout);
  }
};

const setActiveTab = (tabName) => {
  tabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.tab === tabName);
  });
  tabContents.forEach((content) => {
    const isActive = content.dataset.content === tabName;
    content.hidden = !isActive;
  });
};

const renderLeadList = () => {
  leadList.innerHTML = '';
  leadsCache.forEach((lead) => {
    const item = document.createElement('div');
    item.className = 'list-item';
    item.textContent = `${lead.full_name || 'Unnamed'} · ${lead.project_type || 'Unknown'} · ${lead.parish || 'Parish TBD'}`;
    item.addEventListener('click', () => showLeadDetail(lead));
    leadList.appendChild(item);
  });
};

const showLeadDetail = (lead) => {
  leadInfo.innerHTML = `
    <div><strong>Name:</strong> ${lead.full_name || '—'}</div>
    <div><strong>Phone:</strong> ${lead.phone_whatsapp || '—'}</div>
    <div><strong>Email:</strong> ${lead.email || '—'}</div>
    <div><strong>Project:</strong> ${lead.project_type || '—'}</div>
    <div><strong>Readiness:</strong> ${lead.readiness_level || '—'}</div>
    <div><strong>Financing:</strong> ${lead.financing_opportunity || '—'}</div>
    <div><strong>Vision:</strong> ${lead.vision || '—'}</div>
  `;
};

const loadLeads = async () => {
  const params = new URLSearchParams();
  if (nextCursor) params.set('cursor', nextCursor);
  const response = await safeJsonFetch(`/api/merchant/leads?${params.toString()}`);
  if (!response.ok) {
    showToast('Unable to load leads.');
    return;
  }
  leadsCache = leadsCache.concat(response.data.items || []);
  nextCursor = response.data.next_cursor;
  renderLeadList();
  loadMore.disabled = !nextCursor;
};

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginStatus.textContent = '';
  const formData = new FormData(loginForm);
  const payload = {
    email: formData.get('email'),
    password: formData.get('password')
  };
  const response = await safeJsonFetch('/api/merchant/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    loginStatus.textContent = response.error?.message || 'Login failed.';
    return;
  }
  portal.setAttribute('aria-hidden', 'false');
  portal.style.display = 'block';
  loginForm.closest('.card').style.display = 'none';
  showToast('Welcome back');
  await loadLeads();
});

loadMore.addEventListener('click', () => loadLeads());

tabs.forEach((tab) => {
  tab.addEventListener('click', () => setActiveTab(tab.dataset.tab));
});

setActiveTab('leads');
