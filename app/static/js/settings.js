const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  settings: null,
  sections: [],
  filtered: [],
  selectedSection: null,
  activeTab: 'overview',
};

const SECTION_META = {
  general: { title: 'General Settings', type: 'core', description: 'Financial year, language, timezone, and branch setup controls.' },
  company: { title: 'Company Profile', type: 'core', description: 'Name, tax identity, address, and branch records.' },
  sales: { title: 'Sales Configuration', type: 'finance', description: 'Document numbering and defaults for sales workflows.' },
  purchase: { title: 'Purchase Configuration', type: 'finance', description: 'Purchase bill numbering and supplier defaults.' },
  inventory: { title: 'Inventory Controls', type: 'core', description: 'Warehouse defaults, valuation strategy, and stock rules.' },
  accounting: { title: 'Accounting Rules', type: 'finance', description: 'Journal settings, fiscal year, and rounding policy.' },
  tax: { title: 'Tax Settings', type: 'finance', description: 'GST/VAT enablement, rates, and registration context.' },
  payment: { title: 'Payment Settings', type: 'finance', description: 'Payment methods, terms, and account channels.' },
  email: { title: 'Email Integration', type: 'integration', description: 'SMTP sender and notification template options.' },
  security: { title: 'Security Controls', type: 'security', description: 'Session rules, password standards, and 2FA placeholder.' },
  users_permissions: { title: 'Users & Permissions', type: 'security', description: 'Entry points for user, role, and permission management.' },
  backup: { title: 'Backup Management', type: 'integration', description: 'Backup policy, last run metadata, and restore placeholder.' },
  audit: { title: 'Audit Controls', type: 'security', description: 'System and activity log capture preferences.' },
};

function authHeaders() {
  return state.token ? { Authorization: `Bearer ${state.token}` } : {};
}

function toTitle(value) {
  return String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (token) => token.toUpperCase());
}

function formatDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

function isMeaningfulValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return true;
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return false;
}

function setLoading(loading) {
  byId('loadingState').hidden = !loading;
  if (loading) byId('emptyState').hidden = true;
}

function buildSections(settings) {
  const excluded = new Set(['id', 'created_by', 'created_at', 'updated_by', 'updated_at', 'history']);
  return Object.keys(settings)
    .filter((key) => !excluded.has(key))
    .map((key) => {
      const meta = SECTION_META[key] || { title: toTitle(key), type: 'core', description: 'Configuration section.' };
      const values = settings[key] || {};
      const configuredFields = Object.values(values).filter(isMeaningfulValue).length;
      return {
        key,
        title: meta.title,
        type: meta.type,
        description: meta.description,
        values,
        configuredFields,
        totalFields: Object.keys(values).length,
      };
    });
}

function updateKpis() {
  const sections = state.sections;
  const configured = sections.filter((section) => section.configuredFields > 0).length;
  byId('kpiSectionsCount').textContent = sections.length;
  byId('kpiConfiguredCount').textContent = configured;
  byId('kpiUpdatedBy').textContent = state.settings?.updated_by || state.settings?.created_by || 'system';
  byId('kpiUpdatedAt').textContent = formatDateTime(state.settings?.updated_at || state.settings?.created_at);
}

function renderCards() {
  const container = byId('settingsCards');
  if (!state.filtered.length) {
    container.innerHTML = '';
    byId('emptyState').hidden = false;
    return;
  }

  byId('emptyState').hidden = true;
  container.innerHTML = state.filtered.map((section) => `
    <article class="settings-card" data-section-key="${section.key}">
      <div class="settings-card__head">
        <h4>${section.title}</h4>
        <span class="settings-chip">${section.type}</span>
      </div>
      <p>${section.description}</p>
      <div class="settings-card__meta">
        <span class="settings-card__fields">${section.configuredFields}/${section.totalFields} fields configured</span>
        <button class="action-chip" data-open-section="${section.key}" type="button">Open</button>
      </div>
    </article>
  `).join('');

  container.querySelectorAll('[data-open-section]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      openDrawer(button.dataset.openSection);
    });
  });

  container.querySelectorAll('.settings-card').forEach((card) => {
    card.addEventListener('click', () => openDrawer(card.dataset.sectionKey));
  });
}

function applyFilters() {
  const search = byId('searchInput').value.trim().toLowerCase();
  const type = byId('typeFilter').value;

  state.filtered = state.sections.filter((section) => {
    const matchesType = type === 'all' || section.type === type;
    if (!matchesType) return false;

    if (!search) return true;

    const haystack = [
      section.key,
      section.title,
      section.description,
      ...Object.keys(section.values || {}),
      ...Object.values(section.values || {}).map((value) => (typeof value === 'object' ? JSON.stringify(value) : String(value || ''))),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(search);
  });

  renderCards();
}

async function loadSettings() {
  setLoading(true);
  try {
    const response = await fetch('/api/settings', { headers: authHeaders() });
    if (!response.ok) throw new Error('Unable to load settings');
    state.settings = await response.json();
    state.sections = buildSections(state.settings);
    updateKpis();
    applyFilters();
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Failed to load settings.');
  } finally {
    setLoading(false);
  }
}

function renderOverviewTab() {
  const section = state.selectedSection;
  const keys = Object.keys(section.values || {});

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${section.title}</h4>
      <p>${section.description}</p>
      <div class="settings-chip">${section.type}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      ${keys.map((key) => `<div class="info-row"><span>${toTitle(key)}</span><strong>${displayValue(section.values[key])}</strong></div>`).join('') || '<p class="placeholder-note">No fields available.</p>'}
    </div>
  `;
}

function inputTypeForValue(value) {
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number') return 'number';
  if (Array.isArray(value)) return 'textarea';
  if (typeof value === 'object' && value !== null) return 'textarea';
  return 'text';
}

function displayValue(value) {
  if (value === null || value === undefined) return '-';
  if (Array.isArray(value)) return value.join(', ') || '-';
  if (typeof value === 'object') return Object.keys(value).length ? JSON.stringify(value) : '{}';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function renderConfigTab() {
  const section = state.selectedSection;
  const keys = Object.keys(section.values || {});
  const formRows = keys.map((key) => {
    const value = section.values[key];
    const inputType = inputTypeForValue(value);
    const id = `field_${key}`;

    if (inputType === 'checkbox') {
      return `
        <label class="config-field" for="${id}">
          <span>${toTitle(key)}</span>
          <input id="${id}" data-key="${key}" data-type="checkbox" type="checkbox" ${value ? 'checked' : ''}>
        </label>
      `;
    }

    if (inputType === 'textarea') {
      const textValue = Array.isArray(value) ? JSON.stringify(value, null, 2) : JSON.stringify(value || {}, null, 2);
      return `
        <label class="config-field" for="${id}">
          <span>${toTitle(key)}</span>
          <textarea id="${id}" data-key="${key}" data-type="json" rows="4">${textValue}</textarea>
        </label>
      `;
    }

    return `
      <label class="config-field" for="${id}">
        <span>${toTitle(key)}</span>
        <input id="${id}" data-key="${key}" data-type="${inputType}" type="${inputType}" value="${String(value ?? '').replace(/"/g, '&quot;')}">
      </label>
    `;
  }).join('');

  byId('drawerContent').innerHTML = `
    <form id="configForm" class="config-form">
      <h4>Configuration</h4>
      <div class="config-grid">${formRows || '<p class="placeholder-note">No editable fields available.</p>'}</div>
      <div class="config-actions">
        <button class="btn btn-secondary" id="cancelConfigBtn" type="button">Cancel</button>
        <button class="btn btn-primary" id="saveConfigBtn" type="submit">Save Section</button>
      </div>
    </form>
  `;

  byId('cancelConfigBtn').addEventListener('click', () => switchTab('overview'));
  byId('configForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await saveCurrentSection();
  });
}

function renderHistoryTab() {
  const section = state.selectedSection;
  const history = (state.settings?.history || []).filter((entry) => {
    const groups = String(entry.section || '').split(',').map((part) => part.trim());
    return groups.includes(section.key);
  });

  byId('drawerContent').innerHTML = `
    <div class="info-card">
      <h4>History</h4>
      <p class="placeholder-note">TODO: Detailed history timeline rendering will be enhanced in a future sprint.</p>
      ${history.length ? history.map((entry) => `
        <div class="info-row">
          <span>${toTitle(entry.action)}</span>
          <strong>${formatDateTime(entry.occurred_at)} | ${entry.actor}</strong>
        </div>
      `).join('') : '<p class="placeholder-note">No events recorded for this section yet.</p>'}
    </div>
  `;
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
  });

  if (tab === 'overview') {
    renderOverviewTab();
    return;
  }
  if (tab === 'config') {
    renderConfigTab();
    return;
  }
  renderHistoryTab();
}

function openDrawer(sectionKey) {
  const section = state.sections.find((entry) => entry.key === sectionKey);
  if (!section) return;

  state.selectedSection = {
    ...section,
    values: JSON.parse(JSON.stringify(section.values || {})),
  };

  byId('drawerTitle').textContent = section.title;
  byId('settingsDrawer').hidden = false;
  switchTab('overview');
}

function closeDrawer() {
  byId('settingsDrawer').hidden = true;
  state.selectedSection = null;
}

function parseFormValue(element) {
  const type = element.dataset.type;

  if (type === 'checkbox') {
    return element.checked;
  }

  if (type === 'number') {
    const parsed = Number(element.value || 0);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  if (type === 'json') {
    const raw = element.value.trim();
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch (error) {
      throw new Error(`Invalid JSON for ${toTitle(element.dataset.key)}`);
    }
  }

  return element.value;
}

function endpointForSection(sectionKey) {
  const map = {
    company: '/api/settings/company',
    general: '/api/settings/general',
    tax: '/api/settings/tax',
    payment: '/api/settings/payment',
    security: '/api/settings/security',
  };
  return map[sectionKey] || null;
}

async function saveCurrentSection() {
  if (!state.selectedSection) return;

  const sectionKey = state.selectedSection.key;
  const formFields = byId('configForm').querySelectorAll('[data-key]');
  const payload = {};

  for (const field of formFields) {
    payload[field.dataset.key] = parseFormValue(field);
  }

  try {
    const endpoint = endpointForSection(sectionKey);
    const headers = { 'Content-Type': 'application/json', ...authHeaders() };

    let response;
    if (endpoint) {
      response = await fetch(endpoint, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });
    } else {
      response = await fetch('/api/settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ [sectionKey]: payload }),
      });
    }

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      throw new Error(errorPayload.detail || 'Unable to save section');
    }

    window.App?.toast?.success?.(`${state.selectedSection.title} updated successfully.`);
    await loadSettings();
    openDrawer(sectionKey);
    switchTab('overview');
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to save section.');
  }
}

async function saveAllSettings() {
  if (!state.settings) return;

  const payload = {
    general: state.settings.general,
    company: state.settings.company,
    sales: state.settings.sales,
    purchase: state.settings.purchase,
    inventory: state.settings.inventory,
    accounting: state.settings.accounting,
    tax: state.settings.tax,
    payment: state.settings.payment,
    email: state.settings.email,
    security: state.settings.security,
    users_permissions: state.settings.users_permissions,
    backup: state.settings.backup,
    audit: state.settings.audit,
    updated_by: 'ui-user',
  };

  try {
    const response = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      throw new Error(errorPayload.detail || 'Unable to persist settings');
    }
    window.App?.toast?.success?.('All settings saved.');
    await loadSettings();
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to save all settings.');
  }
}

function wireEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('typeFilter').addEventListener('change', applyFilters);
  byId('refreshBtn').addEventListener('click', loadSettings);
  byId('saveAllBtn').addEventListener('click', saveAllSettings);
  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('settingsDrawer').addEventListener('click', (event) => {
    if (event.target.id === 'settingsDrawer') closeDrawer();
  });

  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
}

function init() {
  wireEvents();
  loadSettings();
  if (window.lucide) window.lucide.createIcons();
}

document.addEventListener('DOMContentLoaded', init);
