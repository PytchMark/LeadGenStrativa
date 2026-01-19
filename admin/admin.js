const loginForm = document.getElementById('admin-login');
const loginStatus = document.getElementById('login-status');
const portal = document.getElementById('portal');
const leadList = document.getElementById('lead-list');
const leadLoadMore = document.getElementById('lead-load-more');
const leadSearch = document.getElementById('lead-search');
const leadSearchBtn = document.getElementById('lead-search-btn');
const merchantList = document.getElementById('merchant-list');
const merchantLoadMore = document.getElementById('merchant-load-more');
const merchantSearch = document.getElementById('merchant-search');
const merchantSearchBtn = document.getElementById('merchant-search-btn');
const toast = document.getElementById('toast');
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

let leadCursor = null;
let leadQuery = '';
let merchantCursor = null;
let merchantQuery = '';
let leadCache = [];
let merchantCache = [];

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
  leadCache.forEach((lead) => {
    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `
      <strong>${lead.full_name || 'Unnamed Lead'}</strong><br />
      ${lead.project_type || 'Unknown project'} · ${lead.parish || 'Parish TBD'} · ${lead.readiness_level || 'Readiness TBD'}
    `;
    leadList.appendChild(item);
  });
};

const renderMerchantList = () => {
  merchantList.innerHTML = '';
  merchantCache.forEach((merchant) => {
    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `
      <strong>${merchant.display_name || 'Merchant'}</strong><br />
      ${merchant.email || 'No email'}
    `;
    merchantList.appendChild(item);
  });
};

const loadLeads = async (reset = false) => {
  if (reset) {
    leadCursor = null;
    leadCache = [];
  }
  const params = new URLSearchParams();
  if (leadQuery) params.set('search', leadQuery);
  if (leadCursor) params.set('cursor', leadCursor);
  const response = await safeJsonFetch(`/api/admin/leads?${params.toString()}`);
  if (!response.ok) {
    showToast('Unable to load leads.');
    return;
  }
  leadCache = leadCache.concat(response.data.items || []);
  leadCursor = response.data.next_cursor;
  renderLeadList();
  leadLoadMore.disabled = !leadCursor;
};

const loadMerchants = async (reset = false) => {
  if (reset) {
    merchantCursor = null;
    merchantCache = [];
  }
  const params = new URLSearchParams();
  if (merchantQuery) params.set('search', merchantQuery);
  if (merchantCursor) params.set('cursor', merchantCursor);
  const response = await safeJsonFetch(`/api/admin/merchants?${params.toString()}`);
  if (!response.ok) {
    showToast('Unable to load merchants.');
    return;
  }
  merchantCache = merchantCache.concat(response.data.items || []);
  merchantCursor = response.data.next_cursor;
  renderMerchantList();
  merchantLoadMore.disabled = !merchantCursor;
};

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginStatus.textContent = '';
  const formData = new FormData(loginForm);
  const payload = {
    username: formData.get('username'),
    password: formData.get('password')
  };
  const response = await safeJsonFetch('/api/admin/login', {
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
  showToast('Admin authenticated');
  await loadLeads(true);
  await loadMerchants(true);
});

leadLoadMore.addEventListener('click', () => loadLeads());
merchantLoadMore.addEventListener('click', () => loadMerchants());

leadSearchBtn.addEventListener('click', () => {
  leadQuery = leadSearch.value.trim();
  loadLeads(true);
});

merchantSearchBtn.addEventListener('click', () => {
  merchantQuery = merchantSearch.value.trim();
  loadMerchants(true);
});

tabs.forEach((tab) => {
  tab.addEventListener('click', () => setActiveTab(tab.dataset.tab));
});

setActiveTab('leads');
