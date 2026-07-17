const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  deliveries: [],
  selectedDelivery: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'dispatch_date',
  sortDirection: 'desc',
  filters: {
    search: '',
    customerId: 'all',
    status: 'all',
    carrier: '',
    startDate: '',
    endDate: '',
  },
};

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function toTitle(value) {
  return String(value || '').replace(/_/g, ' ').replace(/\b\w/g, (token) => token.toUpperCase());
}

function statusBadge(status) {
  const normalized = String(status || '').toLowerCase();
  const map = {
    draft: 'badge badge--draft',
    ready: 'badge badge--ready',
    dispatched: 'badge badge--dispatched',
    in_transit: 'badge badge--in-transit',
    delivered: 'badge badge--delivered',
    cancelled: 'badge badge--cancelled',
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

    if (['dispatch_date', 'expected_delivery_date', 'delivered_date'].includes(state.sortKey)) {
      return state.sortDirection === 'asc' ? new Date(leftValue) - new Date(rightValue) : new Date(rightValue) - new Date(leftValue);
    }
    return state.sortDirection === 'asc'
      ? String(leftValue).localeCompare(String(rightValue))
      : String(rightValue).localeCompare(String(leftValue));
  });
}

function renderTable() {
  const body = byId('deliveriesTableBody');
  const rows = sortRows(state.deliveries);

  if (!rows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    updatePager();
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = rows.map((delivery) => `
    <tr data-delivery-id="${delivery.id}" class="${state.selectedDelivery?.id === delivery.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${delivery.id}" type="checkbox" ${state.selectedIds.has(delivery.id) ? 'checked' : ''} /></td>
      <td>${delivery.delivery_number}</td>
      <td>${delivery.sales_order_number || '-'}</td>
      <td>${delivery.customer}</td>
      <td>${formatDate(delivery.dispatch_date)}</td>
      <td>${formatDate(delivery.expected_delivery_date)}</td>
      <td>${formatDate(delivery.delivered_date)}</td>
      <td>${statusBadge(delivery.delivery_status)}</td>
      <td>${delivery.carrier || '-'}</td>
      <td>${delivery.tracking_number || '-'}</td>
      <td>${delivery.created_by || 'system'}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${delivery.id}" type="button">View</button>
          <a class="action-chip" href="/delivery-create?id=${delivery.id}">Edit</a>
          <button class="action-chip action-danger" data-action="delete" data-id="${delivery.id}" type="button">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.deliveries.length;
    });
  });

  body.querySelectorAll('tr[data-delivery-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.deliveryId));
    });
  });

  body.querySelectorAll('.action-chip[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(id);
      } else {
        deleteDelivery(id);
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
  if (state.filters.carrier) params.set('carrier', state.filters.carrier);
  if (state.filters.startDate) params.set('start_date', state.filters.startDate);
  if (state.filters.endDate) params.set('end_date', state.filters.endDate);
  return params.toString();
}

async function loadSummary() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/api/deliveries/summary', { headers });
  if (!response.ok) throw new Error('Unable to load delivery summary');

  const summary = await response.json();
  byId('kpiTotalDeliveries').textContent = summary.total_deliveries;
  byId('kpiPendingDispatch').textContent = summary.pending_dispatch;
  byId('kpiInTransit').textContent = summary.in_transit;
  byId('kpiDelivered').textContent = summary.delivered;
}

async function loadDeliveries() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/deliveries?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load deliveries');

    const payload = await response.json();
    state.deliveries = payload.items || [];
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
  const delivery = state.selectedDelivery;
  if (!delivery) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${delivery.delivery_number}</h4>
      <p>${delivery.customer} | ${toTitle(delivery.delivery_status)}</p>
      <div>${statusBadge(delivery.delivery_status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Delivery Number</span><strong>${delivery.delivery_number}</strong></div>
      <div class="info-row"><span>Sales Order</span><strong>${delivery.sales_order_number || '-'}</strong></div>
      <div class="info-row"><span>Dispatch Date</span><strong>${formatDate(delivery.dispatch_date)}</strong></div>
      <div class="info-row"><span>Expected Delivery</span><strong>${formatDate(delivery.expected_delivery_date)}</strong></div>
      <div class="info-row"><span>Delivered Date</span><strong>${formatDate(delivery.delivered_date)}</strong></div>
      <div class="info-row"><span>Carrier</span><strong>${delivery.carrier || '-'}</strong></div>
      <div class="info-row"><span>Tracking Number</span><strong>${delivery.tracking_number || '-'}</strong></div>
      <div class="info-row"><span>Delivery Address</span><strong>${delivery.delivery_address || '-'}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${delivery.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(delivery.created_at).toLocaleString()}</strong></div>
    </div>
  `;
}

function renderPlaceholder(tabName) {
  // TODO: Implement non-overview delivery drawer tabs when logistics integrations are finalized.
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
    tracking: 'Tracking',
    documents: 'Documents',
    timeline: 'Timeline',
  };
  renderPlaceholder(names[tab] || 'Tab');
}

async function openDrawer(deliveryId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/deliveries/${deliveryId}`, { headers });
  if (!response.ok) return;

  state.selectedDelivery = await response.json();
  byId('drawerTitle').textContent = state.selectedDelivery.delivery_number;
  byId('deliveryDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('deliveryDrawer').hidden = true;
  state.selectedDelivery = null;
}

async function deleteDelivery(deliveryId) {
  const confirmed = window.confirm('Delete this delivery note?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/deliveries/${deliveryId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete delivery note.');
    return;
  }

  await Promise.all([loadSummary(), loadDeliveries()]);
  window.App?.toast?.success?.('Delivery note deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.customerId = byId('customerFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.filters.carrier = byId('carrierFilter').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.page = 1;
  loadDeliveries();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('customerFilter').addEventListener('change', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('carrierFilter').addEventListener('input', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadDeliveries();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadDeliveries();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.deliveries.map((entry) => entry.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('deliveryDrawer').addEventListener('click', (event) => {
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
    await Promise.all([loadSummary(), loadDeliveries()]);
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize deliveries module.');
  }

  if (window.lucide) window.lucide.createIcons();
});
