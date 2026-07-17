const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  salesOrders: [],
  selectedSalesOrder: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'order_date',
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
  return `Rs ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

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
    confirmed: 'badge badge--confirmed',
    processing: 'badge badge--processing',
    completed: 'badge badge--completed',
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

    if (state.sortKey === 'total_amount') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }
    if (state.sortKey === 'order_date' || state.sortKey === 'expected_delivery_date') {
      return state.sortDirection === 'asc' ? new Date(leftValue) - new Date(rightValue) : new Date(rightValue) - new Date(leftValue);
    }
    return state.sortDirection === 'asc'
      ? String(leftValue).localeCompare(String(rightValue))
      : String(rightValue).localeCompare(String(leftValue));
  });
}

function renderTable() {
  const body = byId('salesOrdersTableBody');
  const rows = sortRows(state.salesOrders);

  if (!rows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    updatePager();
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = rows.map((salesOrder) => `
    <tr data-sales-order-id="${salesOrder.id}" class="${state.selectedSalesOrder?.id === salesOrder.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${salesOrder.id}" type="checkbox" ${state.selectedIds.has(salesOrder.id) ? 'checked' : ''} /></td>
      <td>${salesOrder.order_number}</td>
      <td>${salesOrder.customer}</td>
      <td>${formatDate(salesOrder.order_date)}</td>
      <td>${formatDate(salesOrder.expected_delivery_date)}</td>
      <td>${currency(salesOrder.total_amount)}</td>
      <td>${statusBadge(salesOrder.status)}</td>
      <td>${salesOrder.sales_person || '-'}</td>
      <td>${salesOrder.created_by || 'system'}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${salesOrder.id}" type="button">View</button>
          <a class="action-chip" href="/sales-order-create?id=${salesOrder.id}">Edit</a>
          <button class="action-chip action-danger" data-action="delete" data-id="${salesOrder.id}" type="button">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.salesOrders.length;
    });
  });

  body.querySelectorAll('tr[data-sales-order-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.salesOrderId));
    });
  });

  body.querySelectorAll('.action-chip[data-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(id);
      } else {
        deleteSalesOrder(id);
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
  const response = await fetch('/api/sales-orders/summary', { headers });
  if (!response.ok) throw new Error('Unable to load sales order summary');

  const summary = await response.json();
  byId('kpiTotalOrders').textContent = summary.total_orders;
  byId('kpiPendingOrders').textContent = summary.pending_orders;
  byId('kpiConfirmedOrders').textContent = summary.confirmed_orders;
  byId('kpiCompletedOrders').textContent = summary.completed_orders;
}

async function loadSalesOrders() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/sales-orders?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load sales orders');

    const payload = await response.json();
    state.salesOrders = payload.items || [];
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
  const salesOrder = state.selectedSalesOrder;
  if (!salesOrder) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${salesOrder.order_number}</h4>
      <p>${salesOrder.customer} | ${toTitle(salesOrder.status)}</p>
      <div>${statusBadge(salesOrder.status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Sales Order Number</span><strong>${salesOrder.order_number}</strong></div>
      <div class="info-row"><span>Order Date</span><strong>${formatDate(salesOrder.order_date)}</strong></div>
      <div class="info-row"><span>Expected Delivery Date</span><strong>${formatDate(salesOrder.expected_delivery_date)}</strong></div>
      <div class="info-row"><span>Customer</span><strong>${salesOrder.customer}</strong></div>
      <div class="info-row"><span>Sales Person</span><strong>${salesOrder.sales_person || '-'}</strong></div>
      <div class="info-row"><span>Remarks</span><strong>${salesOrder.remarks || '-'}</strong></div>
      <div class="info-row"><span>Total Amount</span><strong>${currency(salesOrder.total_amount)}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${salesOrder.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(salesOrder.created_at).toLocaleString()}</strong></div>
    </div>
  `;
}

function renderPlaceholder(tabName) {
  // TODO: Implement non-overview sales-order drawer tabs when downstream workflows are finalized.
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
    delivery: 'Delivery',
    invoices: 'Invoices',
    timeline: 'Timeline',
  };
  renderPlaceholder(names[tab] || 'Tab');
}

async function openDrawer(salesOrderId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-orders/${salesOrderId}`, { headers });
  if (!response.ok) return;

  state.selectedSalesOrder = await response.json();
  byId('drawerTitle').textContent = state.selectedSalesOrder.order_number;
  byId('salesOrderDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('salesOrderDrawer').hidden = true;
  state.selectedSalesOrder = null;
}

async function deleteSalesOrder(salesOrderId) {
  const confirmed = window.confirm('Delete this sales order?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-orders/${salesOrderId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete sales order.');
    return;
  }

  await Promise.all([loadSummary(), loadSalesOrders()]);
  window.App?.toast?.success?.('Sales order deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.customerId = byId('customerFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.filters.salesPerson = byId('salesPersonFilter').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.page = 1;
  loadSalesOrders();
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
      loadSalesOrders();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadSalesOrders();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.salesOrders.map((entry) => entry.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('salesOrderDrawer').addEventListener('click', (event) => {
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
    await Promise.all([loadSummary(), loadSalesOrders()]);
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize sales orders module.');
  }

  if (window.lucide) window.lucide.createIcons();
});
