const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  salesReturns: [],
  selectedReturn: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'return_date',
  sortDirection: 'desc',
  filters: {
    search: '',
    customerId: 'all',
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
    refunded: 'badge badge--refunded',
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

    if (state.sortKey === 'refund_amount') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }

    return state.sortDirection === 'asc'
      ? String(leftValue).localeCompare(String(rightValue))
      : String(rightValue).localeCompare(String(leftValue));
  });
}

function renderTable() {
  const body = byId('returnsTableBody');
  const rows = sortRows(state.salesReturns);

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
      <td>${entry.invoice_number || '-'}</td>
      <td>${entry.customer}</td>
      <td>${formatDate(entry.return_date)}</td>
      <td>${entry.reason || '-'}</td>
      <td>${money(entry.refund_amount)}</td>
      <td>${statusBadge(entry.status)}</td>
      <td>${entry.created_by || 'system'}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${entry.id}" type="button">View</button>
          <a class="action-chip" href="/sales-return-create?id=${entry.id}">Edit</a>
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
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.salesReturns.length;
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
        deleteSalesReturn(id);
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
  if (state.filters.reason) params.set('reason', state.filters.reason);
  if (state.filters.startDate) params.set('start_date', state.filters.startDate);
  if (state.filters.endDate) params.set('end_date', state.filters.endDate);
  return params.toString();
}

async function loadSummary() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/api/sales-returns/summary', { headers });
  if (!response.ok) throw new Error('Unable to load sales return summary');

  const summary = await response.json();
  byId('kpiTotalReturns').textContent = summary.total_returns;
  byId('kpiPendingReturns').textContent = summary.pending_returns;
  byId('kpiApprovedReturns').textContent = summary.approved_returns;
  byId('kpiRefundedReturns').textContent = summary.refunded_returns;
}

async function loadSalesReturns() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/sales-returns?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load sales returns');

    const payload = await response.json();
    state.salesReturns = payload.items || [];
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
  const entry = state.selectedReturn;
  if (!entry) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${entry.return_number}</h4>
      <p>${entry.customer} | ${toTitle(entry.status)}</p>
      <div>${statusBadge(entry.status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Return Number</span><strong>${entry.return_number}</strong></div>
      <div class="info-row"><span>Invoice Number</span><strong>${entry.invoice_number || '-'}</strong></div>
      <div class="info-row"><span>Customer</span><strong>${entry.customer}</strong></div>
      <div class="info-row"><span>Return Date</span><strong>${formatDate(entry.return_date)}</strong></div>
      <div class="info-row"><span>Reason</span><strong>${entry.reason || '-'}</strong></div>
      <div class="info-row"><span>Refund Amount</span><strong>${money(entry.refund_amount)}</strong></div>
      <div class="info-row"><span>Refund Processed</span><strong>${entry.workflow?.refund_processed ? 'Yes' : 'No'}</strong></div>
      <div class="info-row"><span>Stock Reversed</span><strong>${entry.workflow?.stock_reversed ? 'Yes' : 'No'}</strong></div>
      <div class="info-row"><span>Ledger Posted</span><strong>${entry.workflow?.ledger_posted ? 'Yes' : 'No'}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${entry.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Created On</span><strong>${new Date(entry.created_at).toLocaleString()}</strong></div>
      <div class="info-row"><span>Notes</span><strong>${(entry.notes || []).join(', ') || '-'}</strong></div>
    </div>
  `;
}

function renderItemsTab() {
  const entry = state.selectedReturn;
  const lines = entry?.lines || [];
  if (!lines.length) {
    byId('drawerContent').innerHTML = '<div class="empty-state"><h3>Items</h3><p>No return lines available.</p></div>';
    return;
  }

  byId('drawerContent').innerHTML = `
    <div class="info-card">
      <h4>Returned Items</h4>
      <div class="table-wrap">
        <table class="sales-returns-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Sold Qty</th>
              <th>Returned Qty</th>
              <th>Unit Price</th>
              <th>Tax %</th>
              <th>Line Total</th>
            </tr>
          </thead>
          <tbody>
            ${lines.map((line) => `
              <tr>
                <td>${line.item_name}</td>
                <td>${Number(line.sold_qty || 0).toFixed(2)}</td>
                <td>${Number(line.qty || 0).toFixed(2)}</td>
                <td>${money(line.unit_price)}</td>
                <td>${Number(line.tax_rate || 0).toFixed(2)}</td>
                <td>${money(line.line_total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderRefundTab() {
  const entry = state.selectedReturn;
  byId('drawerContent').innerHTML = `
    <div class="info-card">
      <h4>Refund Workflow</h4>
      <div class="info-row"><span>Refund Amount</span><strong>${money(entry.refund_amount)}</strong></div>
      <div class="info-row"><span>Status</span><strong>${entry.workflow?.refund_processed ? 'Processed' : 'Pending'}</strong></div>
      <div class="info-row"><span>Payment ID</span><strong>${entry.workflow?.refund_payment_id || '-'}</strong></div>
      <div class="actions-cell" style="margin-top:0.8rem;">
        <button class="btn btn-secondary" id="reverseStockBtn" type="button">Reverse Stock</button>
        <button class="btn btn-secondary" id="postLedgerBtn" type="button">Post Ledger</button>
        <button class="btn btn-primary" id="processRefundBtn" type="button">Process Refund</button>
      </div>
    </div>
  `;

  byId('reverseStockBtn').addEventListener('click', () => runWorkflow('reverse-stock'));
  byId('postLedgerBtn').addEventListener('click', () => runWorkflow('post-ledger'));
  byId('processRefundBtn').addEventListener('click', () => runWorkflow('process-refund'));
}

function renderDocumentsTab() {
  const entry = state.selectedReturn;
  const ledgerIds = entry.workflow?.ledger_entry_ids || [];
  byId('drawerContent').innerHTML = `
    <div class="info-card">
      <h4>Documents</h4>
      <div class="info-row"><span>Return Number</span><strong>${entry.return_number}</strong></div>
      <div class="info-row"><span>Invoice Number</span><strong>${entry.invoice_number || '-'}</strong></div>
      <div class="info-row"><span>Payment Document</span><strong>${entry.workflow?.refund_payment_id ? `Payment #${entry.workflow.refund_payment_id}` : 'Not available'}</strong></div>
      <div class="info-row"><span>Ledger Vouchers</span><strong>${ledgerIds.length ? ledgerIds.join(', ') : 'Not posted'}</strong></div>
    </div>
  `;
}

function renderTimelineTab() {
  const entry = state.selectedReturn;
  const history = entry.history || [];
  if (!history.length) {
    byId('drawerContent').innerHTML = '<div class="empty-state"><h3>Timeline</h3><p>No timeline events available.</p></div>';
    return;
  }

  byId('drawerContent').innerHTML = `
    <div class="info-card">
      <h4>Timeline</h4>
      ${history.map((event) => `
        <div class="info-row">
          <span>${toTitle(event.event)}</span>
          <strong>${new Date(event.occurred_at).toLocaleString()} | ${event.actor}</strong>
        </div>
      `).join('')}
    </div>
  `;
}

async function runWorkflow(action) {
  if (!state.selectedReturn?.id) return;
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-returns/${state.selectedReturn.id}/${action}`, {
    method: 'POST',
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    window.App?.toast?.error?.(error.detail || `Unable to run ${action} workflow.`);
    return;
  }

  const payload = await response.json();
  state.selectedReturn = payload.sales_return || state.selectedReturn;
  const activeTab = document.querySelector('.tab-btn.is-active')?.dataset.tab || 'overview';
  switchDrawerTab(activeTab);
  await Promise.all([loadSummary(), loadSalesReturns()]);
  window.App?.toast?.success?.('Workflow completed successfully.');
}

function switchDrawerTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
  });

  if (tab === 'overview') {
    renderOverview();
    return;
  }
  if (tab === 'items') {
    renderItemsTab();
    return;
  }
  if (tab === 'refund') {
    renderRefundTab();
    return;
  }
  if (tab === 'documents') {
    renderDocumentsTab();
    return;
  }
  if (tab === 'timeline') {
    renderTimelineTab();
  }
}

async function openDrawer(returnId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-returns/${returnId}`, { headers });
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

async function deleteSalesReturn(returnId) {
  const confirmed = window.confirm('Delete this sales return?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-returns/${returnId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete sales return.');
    return;
  }

  await Promise.all([loadSummary(), loadSalesReturns()]);
  window.App?.toast?.success?.('Sales return deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.customerId = byId('customerFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.filters.reason = byId('reasonFilter').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.page = 1;
  loadSalesReturns();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('customerFilter').addEventListener('change', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('reasonFilter').addEventListener('input', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadSalesReturns();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadSalesReturns();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.salesReturns.map((entry) => entry.id));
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
    await loadCustomers();
    await Promise.all([loadSummary(), loadSalesReturns()]);
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize sales returns module.');
  }

  if (window.lucide) window.lucide.createIcons();
});
