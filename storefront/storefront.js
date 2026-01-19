const state = {
  leadId: null,
  project_type: null,
  land_access: null,
  property_status: null,
  build_readiness: 'IDEA',
  previous_estimates: null,
  financing_methods: [],
  nht_status: null,
  parish: null,
  vision: '',
  readiness_level: null,
  cost_risk: null,
  financing_opportunity: null,
  potential_add_ons: []
};

const cards = Array.from(document.querySelectorAll('.card'));
const progressBar = document.getElementById('progress-bar');
const progressLabel = document.getElementById('progress-label');
const toast = document.getElementById('toast');
const readinessSlider = document.getElementById('readiness-slider');
const readinessLabel = document.getElementById('readiness-label');
const readinessInsight = document.getElementById('readiness-insight');
const parishSelect = document.getElementById('parish-select');
const visionText = document.getElementById('vision-text');
const visionCount = document.getElementById('vision-count');
const snapshotPanel = document.getElementById('snapshot-panel');
const summaryList = document.getElementById('summary-list');
const leadForm = document.getElementById('lead-form');
const bookCall = document.getElementById('book-call');

const readinessOptions = ['IDEA', 'PLANS_DONE', 'ESTIMATES_RECEIVED', 'READY_TO_BUILD', 'STARTED_BUT_STUCK'];
const labelMap = {
  project_type: {
    NEW_HOME_BUILD: 'New home build',
    RENOVATION_EXTENSION: 'Renovation or extension',
    COMMERCIAL_MULTI_UNIT: 'Commercial / multi-unit',
    ROOF_WATERPROOFING_ONLY: 'Roof or waterproofing only',
    EXPLORING_NOT_SURE: 'Exploring / not sure'
  },
  parish: {
    KINGSTON: 'Kingston',
    ST_ANDREW: 'St. Andrew',
    ST_CATHERINE: 'St. Catherine',
    CLARENDON: 'Clarendon',
    MANCHESTER: 'Manchester',
    ST_ANN: 'St. Ann',
    ST_JAMES: 'St. James',
    ST_ELIZABETH: 'St. Elizabeth',
    OTHER: 'Other'
  }
};
const totalSteps = cards.length - 1;
let currentStep = 0;

const getUtmParams = () => {
  const params = new URLSearchParams(window.location.search);
  return {
    utm_source: params.get('utm_source'),
    utm_medium: params.get('utm_medium'),
    utm_campaign: params.get('utm_campaign'),
    utm_term: params.get('utm_term'),
    utm_content: params.get('utm_content')
  };
};

const showToast = (message) => {
  toast.textContent = message;
  toast.classList.add('show');
  window.setTimeout(() => toast.classList.remove('show'), 2000);
};

const updateProgress = () => {
  const raw = (currentStep / totalSteps) * 100;
  const rounded = Math.min(100, Math.round(raw / 10) * 10);
  progressBar.style.width = `${rounded}%`;
  progressLabel.textContent = `Step ${currentStep} of ${totalSteps}`;
};

const showStep = (step) => {
  currentStep = step;
  cards.forEach((card) => {
    const stepValue = Number(card.dataset.step);
    const isActive = stepValue === step;
    card.setAttribute('aria-hidden', String(!isActive));
    card.classList.toggle('active', isActive);
  });
  updateProgress();
  if (step === 10) {
    buildSnapshot();
  }
  if (step === 12) {
    buildSummary();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const sanitizeText = (text) => text.replace(/[<>]/g, '').trim().slice(0, 280);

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

const createLead = async () => {
  const payload = {
    source: 'storefront',
    page_url: window.location.href,
    referrer: document.referrer,
    ...getUtmParams()
  };
  const response = await safeJsonFetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (response.ok) {
    state.leadId = response.data.lead_id;
    return true;
  }
  showToast('Unable to save yet.');
  return false;
};

const updateLead = async (payload) => {
  if (!state.leadId) {
    const created = await createLead();
    if (!created) return false;
  }
  const response = await safeJsonFetch(`/api/leads/${state.leadId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    showToast('Save failed. Please try again.');
    return false;
  }
  return true;
};

const buildSnapshot = () => {
  const readiness = state.build_readiness;
  const readinessLevel = ['IDEA', 'PLANS_DONE'].includes(readiness) ? 'Low'
    : ['ESTIMATES_RECEIVED', 'READY_TO_BUILD'].includes(readiness) ? 'Medium'
      : 'High';

  const costRisk = ['WRITTEN_ESTIMATE', 'ROUGH_OR_VERBAL'].includes(state.previous_estimates)
    && ['IDEA', 'PLANS_DONE'].includes(readiness)
    ? 'High'
    : ['NO_ESTIMATE_YET', 'COMPARING_OPTIONS'].includes(state.previous_estimates)
      ? 'Medium'
      : 'Low';

  const hasNht = state.financing_methods.includes('NHT_FINANCING');
  const financingOpportunity = hasNht
    ? 'NHT readiness with supplemental financing review.'
    : state.financing_methods.includes('SELF_FINANCING')
      ? 'Self-financing with opportunity to optimize budget.'
      : 'Financing pathway alignment needed.';

  const addOns = [];
  if (state.project_type === 'ROOF_WATERPROOFING_ONLY') {
    addOns.push('Waterproofing optimization');
  }
  if (['ROUGH_OR_VERBAL', 'NO_ESTIMATE_YET'].includes(state.previous_estimates)) {
    addOns.push('Cost restructuring');
  }
  if (state.land_access === 'NO_LAND_YET') {
    addOns.push('Land acquisition guidance');
  }

  state.readiness_level = readinessLevel;
  state.cost_risk = costRisk;
  state.financing_opportunity = financingOpportunity;
  state.potential_add_ons = addOns;

  snapshotPanel.innerHTML = `
    <div><strong>Readiness level:</strong> ${readinessLevel}</div>
    <div><strong>Cost risk:</strong> ${costRisk}</div>
    <div><strong>Financing opportunity:</strong> ${financingOpportunity}</div>
    <div><strong>Potential add-ons:</strong> ${addOns.length ? addOns.join(', ') : 'Standard build review'}</div>
  `;
};

const buildSummary = () => {
  summaryList.innerHTML = '';
  const projectLabel = labelMap.project_type[state.project_type] || 'Not shared';
  const parishLabel = labelMap.parish[state.parish] || 'Not shared';
  const items = [
    `Project type: ${projectLabel}`,
    `Readiness: ${state.readiness_level || 'Pending'}`,
    `Financing path: ${state.financing_opportunity || 'Pending'}`,
    `Parish: ${parishLabel}`
  ];
  items.forEach((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    summaryList.appendChild(li);
  });
};

const onOptionSelect = async (button) => {
  const field = button.dataset.field;
  const value = button.dataset.value;
  if (!field || !value) return;

  if (field === 'financing_methods') {
    const alreadySelected = state.financing_methods.includes(value);
    if (alreadySelected) {
      state.financing_methods = state.financing_methods.filter((item) => item !== value);
      button.classList.remove('selected');
      return;
    }
    if (state.financing_methods.length >= 2) {
      showToast('You can only pick 2');
      return;
    }
    state.financing_methods.push(value);
    button.classList.add('selected');
    showToast('Added to selection');
    return;
  }

  document
    .querySelectorAll(`.option[data-field="${field}"]`)
    .forEach((option) => option.classList.remove('selected'));

  button.classList.add('selected');
  state[field] = value;
  await updateLead({ [field]: value });
  showToast('Saved');
  showStep(currentStep + 1);
};

const attachEvents = () => {
  document.querySelectorAll('[data-action="start"]').forEach((btn) => {
    btn.addEventListener('click', () => showStep(1));
  });

  document.querySelectorAll('[data-action="next"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (currentStep === 6) {
        await updateLead({ financing_methods: state.financing_methods });
      }
      showStep(currentStep + 1);
    });
  });

  document.querySelectorAll('.option').forEach((button) => {
    button.addEventListener('click', () => onOptionSelect(button));
  });

  readinessSlider.addEventListener('input', (event) => {
    const index = Number(event.target.value);
    state.build_readiness = readinessOptions[index] || 'IDEA';
    readinessLabel.textContent = state.build_readiness;
    const insight = ['IDEA', 'PLANS_DONE'].includes(state.build_readiness)
      ? 'Projects planned properly at this stage save the most long-term.'
      : 'This is where hidden costs often show up without proper verification.';
    readinessInsight.textContent = insight;
  });

  readinessSlider.addEventListener('change', async () => {
    await updateLead({ build_readiness: state.build_readiness });
    showToast('Saved');
  });

  parishSelect.addEventListener('change', async (event) => {
    state.parish = event.target.value;
    if (state.parish) {
      await updateLead({ parish: state.parish });
      showToast('Saved');
    }
  });

  visionText.addEventListener('input', () => {
    visionCount.textContent = `${visionText.value.length} / 280`;
  });

  visionText.addEventListener('change', async () => {
    state.vision = sanitizeText(visionText.value);
    await updateLead({ vision: state.vision });
    showToast('Saved');
  });

  leadForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(leadForm);
    const payload = {
      full_name: sanitizeText(formData.get('full_name') || ''),
      phone_whatsapp: sanitizeText(formData.get('phone_whatsapp') || ''),
      email: sanitizeText(formData.get('email') || ''),
      project_type: state.project_type,
      land_access: state.land_access,
      property_status: state.property_status,
      build_readiness: state.build_readiness,
      previous_estimates: state.previous_estimates,
      financing_methods: state.financing_methods,
      nht_status: state.nht_status,
      parish: state.parish,
      vision: state.vision,
      readiness_level: state.readiness_level,
      cost_risk: state.cost_risk,
      financing_opportunity: state.financing_opportunity,
      potential_add_ons: state.potential_add_ons
    };

    const success = await updateLead(payload);
    if (success) {
      showToast('Report sent');
      showStep(12);
    }
  });

  bookCall.addEventListener('click', () => {
    if (state.leadId) {
      fetch(`/api/leads/${state.leadId}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: 'lapsula_click' }),
        keepalive: true
      }).catch(() => null);
    }
    window.location.href = 'https://app.lapsula.com/book/strativasolution';
  });
};

const observeReveal = () => {
  const reveals = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
        }
      });
    },
    { threshold: 0.2 }
  );
  reveals.forEach((el) => observer.observe(el));
};

const init = () => {
  observeReveal();
  attachEvents();
  readinessLabel.textContent = state.build_readiness;
  readinessInsight.textContent = 'Projects planned properly at this stage save the most long-term.';
  updateProgress();
};

init();
