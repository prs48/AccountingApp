const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  accounts: [],
  entries: [],
  selectedEntry: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'transaction_date',
  sortDirection: 'desc',
  filters: {
    search: '',
    startDate: '',
    endDate: '',
    account: 'all',
    voucherType: 'all',
    status: 'all',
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
    posted: 'badge badge--posted',
    canceled: 'badge badge--canceled',
  };
  return `<span class="${map[normalized] || 'badge'}">${toTitle(normalized || 'draft')}</span>`;
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

function setLoading(loading) {
  const loadingNode = byId('loadingState');
  const emptyNode = byId('emptyState');
  if (!loadingNode || !emptyNode) return;
  loadingNode.hidden = !loading;
  emptyNode.hidden = true;
}

function queryString() {
  const params = new URLSearchParams({
    page: String(state.page),
    page_size: String(state.pageSize),
  });

  if (state.filters.search) params.set('search', state.filters.search);
  if (state.filters.startDate) params.set('start_date', state.filters.startDate);
  if (state.filters.endDate) params.set('end_date', state.filters.endDate);
  if (state.filters.account !== 'all') params.set('account', state.filters.account);
  if (state.filters.voucherType !== 'all') params.set('voucher_type', state.filters.voucherType);
  if (state.filters.status !== 'all') params.set('status', state.filters.status);

  return params.toString();
}

function sortRows(rows) {
  return [...rows].sort((left, right) => {
    const leftValue = left[state.sortKey] ?? '';
    const rightValue = right[state.sortKey] ?? '';

    if (['debit', 'credit', 'balance'].includes(state.sortKey)) {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }
    if (['transaction_date'].includes(state.sortKey)) {
      return state.sortDirection === 'asc' ? new Date(leftValue) - new Date(rightValue) : new Date(rightValue) - new Date(leftValue);
    }

    return state.sortDirection === 'asc'
      ? String(leftValue).localeCompare(String(rightValue))
      : String(rightValue).localeCompare(String(leftValue));
  });
}

function updatePager() {
  const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
  byId('pageInfo').textContent = `Page ${state.page} of ${totalPages}`;
  byId('prevPage').disabled = state.page <= 1;
  byId('nextPage').disabled = state.page >= totalPages;
  byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
}

function renderTable() {
  const body = byId('ledgerTableBody');
  if (!body) return;

  const rows = sortRows(state.entries);
  if (!rows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    updatePager();
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = rows.map((entry) => `
    <tr data-entry-id="${entry.id}" class="${state.selectedEntry?.id === entry.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${entry.id}" type="checkbox" ${state.selectedIds.has(entry.id) ? 'checked' : ''} /></td>
      <td>${entry.voucher_number}</td>
      <td>${formatDate(entry.transaction_date)}</td>
      <td>${entry.account || '—'}</td>
      <td>${entry.description || '—'}</td>
      <td>${currency(entry.debit)}</td>
      <td>${currency(entry.credit)}</td>
      <td>${currency(entry.balance)}</td>
      <td>${entry.reference || '—'}</td>
      <td>${statusBadge(entry.status)}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${entry.id}" type="button">View</button>
          <a class="action-chip" href="/ledger-detail?id=${entry.id}">Detail</a>
          <button class="action-chip" data-action="edit" data-id="${entry.id}" type="button">Edit</button>
          <button class="action-chip action-danger" data-action="delete" data-id="${entry.id}" type="button">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.entries.length;
    });
  });

  body.querySelectorAll('tr[data-entry-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.entryId));
    });
  });

  body.querySelectorAll('.action-chip[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const entryId = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(entryId);
      } else if (button.dataset.action === 'edit') {
        openModal(entryId);
      } else {
        deleteEntry(entryId);
      }
    });
  });

  updatePager();
}

async function loadSummary() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/api/ledger/summary', { headers });
  if (!response.ok) throw new Error('Unable to load ledger summary');
  const summary = await response.json();

  byId('kpiTotalDebit').textContent = currency(summary.total_debit);
  byId('kpiTotalCredit').textContent = currency(summary.total_credit);
  byId('kpiBalance').textContent = currency(summary.balance);
  byId('kpiTodayEntries').textContent = summary.todays_entries;
}

async function loadEntries() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/ledger?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load ledger entries');

    const payload = await response.json();
    state.entries = payload.items || [];
    state.total = payload.total || 0;
    renderTable();
  } finally {
    setLoading(false);
  }
}

async function loadAccounts() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/ledger/accounts', { headers });
  if (!response.ok) throw new Error('Unable to load chart of accounts');
  state.accounts = await response.json();

  const accountFilter = byId('accountFilter');
  const accountInput = byId('accountInput');
  if (!accountFilter || !accountInput) return;

  const accountOptions = state.accounts.map((account) => `<option value="${account.id}">${account.code} - ${account.name}</option>`).join('');
  accountFilter.innerHTML = `<option value="all">All</option>${accountOptions}`;
  accountInput.innerHTML = `<option value="">Unassigned</option>${accountOptions}`;
}

function renderOverview() {
  const entry = state.selectedEntry;
  if (!entry) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${entry.voucher_number}</h4>
      <p>${entry.account || 'Unassigned'} • ${toTitle(entry.voucher_type)}</p>
      <div>${statusBadge(entry.status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Voucher Number</span><strong>${entry.voucher_number}</strong></div>
      <div class="info-row"><span>Posting Date</span><strong>${formatDate(entry.posting_date)}</strong></div>
      <div class="info-row"><span>Account</span><strong>${entry.account || '—'}</strong></div>
      <div class="info-row"><span>Reference</span><strong>${entry.reference || '—'}</strong></div>
      <div class="info-row"><span>Debit</span><strong>${currency(entry.debit)}</strong></div>
      <div class="info-row"><span>Credit</span><strong>${currency(entry.credit)}</strong></div>
      <div class="info-row"><span>Balance</span><strong>${currency(entry.balance)}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${entry.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(entry.created_at).toLocaleString()}</strong></div>
    </div>
  `;
}

function renderPlaceholder(tabName) {
  // TODO: Replace this placeholder when ledger journal and transaction linking are implemented.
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
    journal: 'Journal Entries',
    related: 'Related Transactions',
    audit: 'Audit Trail',
  };
  renderPlaceholder(names[tab] || 'Tab');
}

async function openDrawer(entryId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/ledger/${entryId}`, { headers });
  if (!response.ok) return;

  state.selectedEntry = await response.json();
  byId('drawerTitle').textContent = state.selectedEntry.voucher_number;
  byId('ledgerDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('ledgerDrawer').hidden = true;
  state.selectedEntry = null;
}

function openModal(entryId = null) {
  const form = byId('ledgerForm');
  form.reset();

  byId('entryIdInput').value = '';
  byId('transactionDateInput').value = todayString();
  byId('postingDateInput').value = todayString();
  byId('modalTitle').textContent = 'Create Entry';

  if (entryId) {
    const entry = state.entries.find((row) => row.id === entryId);
    if (entry) {
      byId('entryIdInput').value = String(entry.id);
      byId('modalTitle').textContent = 'Edit Entry';
      byId('transactionDateInput').value = entry.transaction_date;
      byId('postingDateInput').value = entry.posting_date;
      byId('accountInput').value = entry.account_id ? String(entry.account_id) : '';
      byId('voucherTypeInput').value = entry.voucher_type;
      byId('statusInput').value = entry.status;
      byId('referenceInput').value = entry.reference || '';
      byId('debitInput').value = Number(entry.debit || 0);
      byId('creditInput').value = Number(entry.credit || 0);
      byId('descriptionInput').value = entry.description || '';
    }
  }

  byId('ledgerModal').hidden = false;
}

function closeModal() {
  byId('ledgerModal').hidden = true;
}

function formPayload() {
  const accountId = byId('accountInput').value;
  return {
    transaction_date: byId('transactionDateInput').value,
    posting_date: byId('postingDateInput').value,
    account_id: accountId ? Number(accountId) : null,
    debit: Number(byId('debitInput').value || 0),
    credit: Number(byId('creditInput').value || 0),
    voucher_type: byId('voucherTypeInput').value,
    status: byId('statusInput').value,
    reference: byId('referenceInput').value,
    description: byId('descriptionInput').value,
    created_by: 'system',
  };
}

async function saveEntry(event) {
  event.preventDefault();

  const entryId = byId('entryIdInput').value;
  const payload = formPayload();

  if ((payload.debit > 0 && payload.credit > 0) || (payload.debit <= 0 && payload.credit <= 0)) {
    window.App?.toast?.warning?.('Provide either debit or credit value, not both.');
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
  };

  const response = await fetch(entryId ? `/api/ledger/${entryId}` : '/api/ledger', {
    method: entryId ? 'PUT' : 'POST',
    headers,
    body: JSON.stringify(entryId ? { ...payload, updated_by: 'system' } : payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    window.App?.toast?.error?.(error.detail || 'Unable to save ledger entry');
    return;
  }

  closeModal();
  await Promise.all([loadSummary(), loadEntries()]);
  window.App?.toast?.success?.('Ledger entry saved successfully.');
}

async function deleteEntry(entryId) {
  const confirmed = window.confirm('Delete this ledger entry?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/ledger/${entryId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete ledger entry.');
    return;
  }

  await Promise.all([loadSummary(), loadEntries()]);
  window.App?.toast?.success?.('Ledger entry deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.filters.account = byId('accountFilter').value;
  state.filters.voucherType = byId('voucherTypeFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.page = 1;
  loadEntries();
}

function bindListEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);
  byId('accountFilter').addEventListener('change', applyFilters);
  byId('voucherTypeFilter').addEventListener('change', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadEntries();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadEntries();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.entries.map((entry) => entry.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('newEntryBtn').addEventListener('click', () => openModal());
  byId('closeModalBtn').addEventListener('click', closeModal);
  byId('cancelModalBtn').addEventListener('click', closeModal);
  byId('ledgerForm').addEventListener('submit', saveEntry);

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('ledgerDrawer').addEventListener('click', (event) => {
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

function getDetailIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('id');
  return raw ? Number(raw) : 0;
}

function renderDetail(entry) {
  byId('ledgerDetailContainer').innerHTML = `
    <article class="detail-card">
      <h3>${entry.voucher_number}</h3>
      <div class="info-row"><span>Transaction Date</span><strong>${formatDate(entry.transaction_date)}</strong></div>
      <div class="info-row"><span>Posting Date</span><strong>${formatDate(entry.posting_date)}</strong></div>
      <div class="info-row"><span>Account</span><strong>${entry.account || '—'}</strong></div>
      <div class="info-row"><span>Voucher Type</span><strong>${toTitle(entry.voucher_type)}</strong></div>
      <div class="info-row"><span>Status</span><strong>${toTitle(entry.status)}</strong></div>
      <div class="info-row"><span>Debit</span><strong>${currency(entry.debit)}</strong></div>
      <div class="info-row"><span>Credit</span><strong>${currency(entry.credit)}</strong></div>
      <div class="info-row"><span>Balance</span><strong>${currency(entry.balance)}</strong></div>
      <div class="info-row"><span>Reference</span><strong>${entry.reference || '—'}</strong></div>
      <div class="info-row"><span>Description</span><strong>${entry.description || '—'}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${entry.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(entry.created_at).toLocaleString()}</strong></div>
    </article>
  `;
}

async function bootListPage() {
  bindListEvents();
  await loadAccounts();
  await Promise.all([loadSummary(), loadEntries()]);
}

async function bootDetailPage() {
  const detailId = getDetailIdFromUrl();
  const stateNode = byId('ledgerDetailState');
  const containerNode = byId('ledgerDetailContainer');
  if (!detailId) {
    stateNode.className = 'state';
    stateNode.innerHTML = '<p>Ledger entry id is missing.</p>';
    return;
  }

  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/ledger/${detailId}`, { headers });
    if (!response.ok) throw new Error('Ledger entry not found');
    const entry = await response.json();
    renderDetail(entry);
    stateNode.hidden = true;
    containerNode.hidden = false;
  } catch (error) {
    stateNode.className = 'state';
    stateNode.innerHTML = `<p>${error.message || 'Unable to load ledger detail.'}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    if (byId('ledgerTableBody')) {
      await bootListPage();
    } else if (byId('ledgerDetailContainer')) {
      await bootDetailPage();
    }
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize ledger module.');
  }

  if (window.lucide) window.lucide.createIcons();
});
