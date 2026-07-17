const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  purchaseReturns: [],
  selectedReturn: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'return_date',
  sortDirection: 'desc',
  filters: {
    search: '',
    supplierId: 'all',
    status: 'all',
    reason: '',
    startDate: '',
    endDate: '',
  },
};

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function money(value) {
  return `Rs ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function toTitle(value) {
  return String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (token) => token.toUpperCase());
}

function statusBadge(status) {
  const normalized = String(status || '').toLowerCase();
  const map = {
    pending: 'badge badge--pending',
    approved: 'badge badge--approved',
    credited: 'badge badge--credited',
    cancelled: 'badge badge--cancelled',
  };
  return `<span class="${map[normalized] || 'badge'}">${toTitle(normalized || 'pending')}</span>`;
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

    if (state.sortKey === 'return_date') {
      return state.sortDirection === 'asc' ? new Date(leftValue) - new Date(rightValue) : new Date(rightValue) - new Date(leftValue);
    }

    if (state.sortKey === 'return_amount') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }

    return state.sortDirection === 'asc'
      ? String(leftValue).localeCompare(String(rightValue))
      : String(rightValue).localeCompare(String(leftValue));
  });
}

function renderTable() {
  const body = byId('returnsTableBody');
  const rows = sortRows(state.purchaseReturns);

  if (!rows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    updatePager();
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = rows.map((entry) => `
    <tr data-return-id="${entry.id}" class="${state.selectedReturn?.id === entry.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${entry.id}" type="checkbox" ${state.selectedIds.has(entry.id) ? 'checked' : ''} /></td>
      <td>${entry.return_number}</td>
      <td>${entry.bill_number || '-'}</td>
      <td>${entry.supplier}</td>
      <td>${formatDate(entry.return_date)}</td>
      <td>${entry.reason || '-'}</td>
      <td>${money(entry.return_amount)}</td>
      <td>${statusBadge(entry.status)}</td>
      <td>${entry.created_by || 'system'}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${entry.id}" type="button">View</button>
          <a class="action-chip" href="/purchase-return-create?id=${entry.id}">Edit</a>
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
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.purchaseReturns.length;
    });
  });

  body.querySelectorAll('tr[data-return-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.returnId));
    });
  });

  body.querySelectorAll('.action-chip[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(id);
      } else {
        deletePurchaseReturn(id);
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
  if (state.filters.supplierId !== 'all') params.set('supplier_id', state.filters.supplierId);
  if (state.filters.status !== 'all') params.set('status', state.filters.status);
  if (state.filters.reason) params.set('reason', state.filters.reason);
  if (state.filters.startDate) params.set('start_date', state.filters.startDate);
  if (state.filters.endDate) params.set('end_date', state.filters.endDate);
  return params.toString();
}

async function loadSummary() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/api/purchase-returns/summary', { headers });
  if (!response.ok) throw new Error('Unable to load purchase return summary');

  const summary = await response.json();
  byId('kpiTotalReturns').textContent = summary.total_returns;
  byId('kpiPendingReturns').textContent = summary.pending_returns;
  byId('kpiApprovedReturns').textContent = summary.approved_returns;
  byId('kpiCreditedReturns').textContent = summary.credited_returns;
}

async function loadPurchaseReturns() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/purchase-returns?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load purchase returns');

    const payload = await response.json();
    state.purchaseReturns = payload.items || [];
    state.total = payload.total || 0;
    renderTable();
  } finally {
    setLoading(false);
  }
}

async function loadSuppliers() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/parties', { headers });
  if (!response.ok) throw new Error('Unable to load suppliers');
  const parties = await response.json();

  const suppliers = parties.filter((party) => {
    const type = String(party.party_type || '').toLowerCase();
    return type === 'supplier' || type === 'both' || type.endsWith('.supplier') || type.endsWith('.both');
  });

  byId('supplierFilter').innerHTML = `<option value="all">All</option>${suppliers.map((supplier) => `<option value="${supplier.id}">${supplier.name}</option>`).join('')}`;
}

function renderOverview() {
  const entry = state.selectedReturn;
  if (!entry) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${entry.return_number}</h4>
      <p>${entry.supplier} | ${toTitle(entry.status)}</p>
      <div>${statusBadge(entry.status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Return Number</span><strong>${entry.return_number}</strong></div>
      <div class="info-row"><span>Purchase Bill Number</span><strong>${entry.bill_number || '-'}</strong></div>
      <div class="info-row"><span>Supplier</span><strong>${entry.supplier}</strong></div>
      <div class="info-row"><span>Return Date</span><strong>${formatDate(entry.return_date)}</strong></div>
      <div class="info-row"><span>Reason</span><strong>${entry.reason || '-'}</strong></div>
      <div class="info-row"><span>Return Amount</span><strong>${money(entry.return_amount)}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${entry.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(entry.created_at).toLocaleString()}</strong></div>
    </div>
  `;
}

function renderPlaceholder(tabName) {
  // TODO: Implement non-overview drawer tabs for purchase returns in a future sprint.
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
    items: 'Returned Items',
    supplier: 'Supplier',
    history: 'History',
    notes: 'Notes',
  };
  renderPlaceholder(names[tab] || 'Tab');
}

async function openDrawer(returnId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/purchase-returns/${returnId}`, { headers });
  if (!response.ok) return;

  state.selectedReturn = await response.json();
  byId('drawerTitle').textContent = state.selectedReturn.return_number;
  byId('returnDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('returnDrawer').hidden = true;
  state.selectedReturn = null;
}

async function deletePurchaseReturn(returnId) {
  const confirmed = window.confirm('Delete this purchase return?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/purchase-returns/${returnId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete purchase return.');
    return;
  }

  await Promise.all([loadSummary(), loadPurchaseReturns()]);
  window.App?.toast?.success?.('Purchase return deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.supplierId = byId('supplierFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.filters.reason = byId('reasonFilter').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.page = 1;
  loadPurchaseReturns();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('supplierFilter').addEventListener('change', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('reasonFilter').addEventListener('input', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadPurchaseReturns();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadPurchaseReturns();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.purchaseReturns.map((entry) => entry.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('returnDrawer').addEventListener('click', (event) => {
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
    await loadSuppliers();
    await Promise.all([loadSummary(), loadPurchaseReturns()]);
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize purchase returns module.');
  }

  if (window.lucide) window.lucide.createIcons();
});
