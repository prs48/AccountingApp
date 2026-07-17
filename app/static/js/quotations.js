const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  quotations: [],
  selectedQuotation: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'quote_date',
  sortDirection: 'desc',
  filters: {
    search: '',
    customerId: 'all',
    status: 'all',
    salesPerson: '',
    startDate: '',
    endDate: '',
  },
};

function currency(value) {
  return `₹${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function toTitle(value) {
  return String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (token) => token.toUpperCase());
}

function statusBadge(status) {
  const normalized = String(status || '').toLowerCase();
  const map = {
    draft: 'badge badge--draft',
    submitted: 'badge badge--submitted',
    accepted: 'badge badge--accepted',
    expired: 'badge badge--expired',
    canceled: 'badge badge--canceled',
  };
  return `<span class="${map[normalized] || 'badge'}">${toTitle(normalized || 'draft')}</span>`;
}

function setLoading(loading) {
  byId('loadingState').hidden = !loading;
  byId('emptyState').hidden = true;
}

function updatePager() {
  const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
  byId('pageInfo').textContent = `Page ${state.page} of ${totalPages}`;
  byId('prevPage').disabled = state.page <= 1;
  byId('nextPage').disabled = state.page >= totalPages;
  byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
}

function sortRows(rows) {
  return [...rows].sort((left, right) => {
    const leftValue = left[state.sortKey] ?? '';
    const rightValue = right[state.sortKey] ?? '';

    if (state.sortKey === 'total_amount') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }
    if (state.sortKey === 'quote_date' || state.sortKey === 'expiry_date') {
      return state.sortDirection === 'asc' ? new Date(leftValue) - new Date(rightValue) : new Date(rightValue) - new Date(leftValue);
    }
    return state.sortDirection === 'asc'
      ? String(leftValue).localeCompare(String(rightValue))
      : String(rightValue).localeCompare(String(leftValue));
  });
}

function renderTable() {
  const body = byId('quotationsTableBody');
  const rows = sortRows(state.quotations);

  if (!rows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    updatePager();
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = rows.map((quotation) => `
    <tr data-quotation-id="${quotation.id}" class="${state.selectedQuotation?.id === quotation.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${quotation.id}" type="checkbox" ${state.selectedIds.has(quotation.id) ? 'checked' : ''} /></td>
      <td>${quotation.quotation_number}</td>
      <td>${quotation.customer}</td>
      <td>${formatDate(quotation.quote_date)}</td>
      <td>${formatDate(quotation.expiry_date)}</td>
      <td>${currency(quotation.total_amount)}</td>
      <td>${statusBadge(quotation.status)}</td>
      <td>${quotation.sales_person || '—'}</td>
      <td>${quotation.created_by || 'system'}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${quotation.id}" type="button">View</button>
          <a class="action-chip" href="/quotation-create?id=${quotation.id}">Edit</a>
          <button class="action-chip action-danger" data-action="delete" data-id="${quotation.id}" type="button">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.quotations.length;
    });
  });

  body.querySelectorAll('tr[data-quotation-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.quotationId));
    });
  });

  body.querySelectorAll('.action-chip[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(id);
      } else {
        deleteQuotation(id);
      }
    });
  });

  updatePager();
}

function queryString() {
  const params = new URLSearchParams({
    page: String(state.page),
    page_size: String(state.pageSize),
  });
  if (state.filters.search) params.set('search', state.filters.search);
  if (state.filters.customerId !== 'all') params.set('customer_id', state.filters.customerId);
  if (state.filters.status !== 'all') params.set('status', state.filters.status);
  if (state.filters.salesPerson) params.set('sales_person', state.filters.salesPerson);
  if (state.filters.startDate) params.set('start_date', state.filters.startDate);
  if (state.filters.endDate) params.set('end_date', state.filters.endDate);
  return params.toString();
}

async function loadSummary() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/api/quotations/summary', { headers });
  if (!response.ok) throw new Error('Unable to load quotation summary');

  const summary = await response.json();
  byId('kpiTotalQuotations').textContent = summary.total_quotations;
  byId('kpiDraftQuotations').textContent = summary.draft_quotations;
  byId('kpiAcceptedQuotations').textContent = summary.accepted_quotations;
  byId('kpiExpiredQuotations').textContent = summary.expired_quotations;
}

async function loadQuotations() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/quotations?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load quotations');

    const payload = await response.json();
    state.quotations = payload.items || [];
    state.total = payload.total || 0;
    renderTable();
  } finally {
    setLoading(false);
  }
}

async function loadCustomers() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/parties', { headers });
  if (!response.ok) throw new Error('Unable to load customers');
  const parties = await response.json();

  const customers = parties.filter((party) => {
    const type = String(party.party_type || '').toLowerCase();
    return type === 'customer' || type === 'both' || type.endsWith('.customer') || type.endsWith('.both');
  });

  byId('customerFilter').innerHTML = `<option value="all">All</option>${customers.map((customer) => `<option value="${customer.id}">${customer.name}</option>`).join('')}`;
}

function renderOverview() {
  const quotation = state.selectedQuotation;
  if (!quotation) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${quotation.quotation_number}</h4>
      <p>${quotation.customer} • ${toTitle(quotation.status)}</p>
      <div>${statusBadge(quotation.status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Quotation Number</span><strong>${quotation.quotation_number}</strong></div>
      <div class="info-row"><span>Quotation Date</span><strong>${formatDate(quotation.quote_date)}</strong></div>
      <div class="info-row"><span>Expiry Date</span><strong>${formatDate(quotation.expiry_date)}</strong></div>
      <div class="info-row"><span>Customer</span><strong>${quotation.customer}</strong></div>
      <div class="info-row"><span>Sales Person</span><strong>${quotation.sales_person || '—'}</strong></div>
      <div class="info-row"><span>Reference Remarks</span><strong>${quotation.remarks || '—'}</strong></div>
      <div class="info-row"><span>Total Amount</span><strong>${currency(quotation.total_amount)}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${quotation.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(quotation.created_at).toLocaleString()}</strong></div>
    </div>
  `;
}

function renderPlaceholder(tabName) {
  // TODO: Implement non-overview quotation drawer tabs when related module dependencies are finalized.
  byId('drawerContent').innerHTML = `
    <div class="empty-state">
      <h3>${tabName}</h3>
      <p>This tab is available in the layout and will be enabled in a future sprint.</p>
    </div>
  `;
}

function switchDrawerTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
  });

  if (tab === 'overview') {
    renderOverview();
    return;
  }

  const names = {
    items: 'Items',
    history: 'History',
    notes: 'Notes',
    convert: 'Convert',
  };
  renderPlaceholder(names[tab] || 'Tab');
}

async function openDrawer(quotationId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/quotations/${quotationId}`, { headers });
  if (!response.ok) return;

  state.selectedQuotation = await response.json();
  byId('drawerTitle').textContent = state.selectedQuotation.quotation_number;
  byId('quotationDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('quotationDrawer').hidden = true;
  state.selectedQuotation = null;
}

async function deleteQuotation(quotationId) {
  const confirmed = window.confirm('Delete this quotation?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/quotations/${quotationId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete quotation.');
    return;
  }

  await Promise.all([loadSummary(), loadQuotations()]);
  window.App?.toast?.success?.('Quotation deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.customerId = byId('customerFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.filters.salesPerson = byId('salesPersonFilter').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.page = 1;
  loadQuotations();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('customerFilter').addEventListener('change', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('salesPersonFilter').addEventListener('input', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadQuotations();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadQuotations();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.quotations.map((entry) => entry.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('quotationDrawer').addEventListener('click', (event) => {
    if (event.target.classList.contains('drawer-backdrop')) closeDrawer();
  });

  byId('exportBtn').addEventListener('click', () => {
    window.App?.toast?.info?.('Export will be enabled in an upcoming sprint.');
  });

  document.querySelectorAll('th[data-sort]').forEach((header) => {
    header.addEventListener('click', () => {
      const key = header.dataset.sort;
      if (state.sortKey === key) {
        state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = key;
        state.sortDirection = 'asc';
      }
      renderTable();
    });
  });

  document.querySelectorAll('.tab-btn').forEach((tab) => {
    tab.addEventListener('click', () => switchDrawerTab(tab.dataset.tab));
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  try {
    await loadCustomers();
    await Promise.all([loadSummary(), loadQuotations()]);
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize quotations module.');
  }

  if (window.lucide) window.lucide.createIcons();
});
