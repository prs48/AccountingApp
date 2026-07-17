const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  parties: [],
  payments: [],
  selectedPayment: null,
  selectedIds: new Set(),
  page: 1,
  pageSize: 25,
  total: 0,
  sortKey: 'payment_date',
  sortDirection: 'desc',
  filters: {
    search: '',
    startDate: '',
    endDate: '',
    partyType: 'all',
    paymentType: 'all',
    paymentMethod: 'all',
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
    pending: 'badge badge--pending',
    completed: 'badge badge--completed',
    failed: 'badge badge--failed',
    canceled: 'badge badge--canceled',
  };
  return `<span class="${map[normalized] || 'badge'}">${toTitle(normalized || 'pending')}</span>`;
}

function paymentTypeBadge(type) {
  const normalized = String(type || '').toLowerCase();
  const map = {
    receipt: 'badge badge--receipt',
    payment: 'badge badge--payment',
  };
  return `<span class="${map[normalized] || 'badge'}">${toTitle(normalized)}</span>`;
}

function setLoading(loading) {
  byId('loadingState').hidden = !loading;
  byId('emptyState').hidden = true;
}

function sortRows(rows) {
  return [...rows].sort((left, right) => {
    const leftValue = left[state.sortKey] ?? '';
    const rightValue = right[state.sortKey] ?? '';

    if (state.sortKey === 'amount') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }
    if (state.sortKey === 'payment_date') {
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
  const body = byId('paymentsTableBody');
  const rows = sortRows(state.payments);

  if (!rows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    updatePager();
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = rows.map((payment) => `
    <tr data-payment-id="${payment.id}" class="${state.selectedPayment?.id === payment.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${payment.id}" type="checkbox" ${state.selectedIds.has(payment.id) ? 'checked' : ''} /></td>
      <td>${payment.payment_number || '—'}</td>
      <td>${formatDate(payment.payment_date)}</td>
      <td>${payment.party_name || '—'}</td>
      <td>${toTitle(payment.party_type || '')}</td>
      <td>${paymentTypeBadge(payment.payment_type)}</td>
      <td>${toTitle(payment.payment_method)}</td>
      <td>${payment.reference_number || '—'}</td>
      <td>${currency(payment.amount)}</td>
      <td>${statusBadge(payment.status)}</td>
      <td>${payment.created_by || 'system'}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${payment.id}" type="button">View</button>
          <button class="action-chip" data-action="edit" data-id="${payment.id}" type="button">Edit</button>
          <button class="action-chip action-danger" data-action="delete" data-id="${payment.id}" type="button">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.payments.length;
    });
  });

  body.querySelectorAll('tr[data-payment-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.paymentId));
    });
  });

  body.querySelectorAll('.action-chip').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(id);
      } else if (button.dataset.action === 'edit') {
        openModal(id);
      } else {
        deletePayment(id);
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
  if (state.filters.startDate) params.set('start_date', state.filters.startDate);
  if (state.filters.endDate) params.set('end_date', state.filters.endDate);
  if (state.filters.partyType !== 'all') params.set('party_type', state.filters.partyType);
  if (state.filters.paymentType !== 'all') params.set('payment_type', state.filters.paymentType);
  if (state.filters.paymentMethod !== 'all') params.set('payment_method', state.filters.paymentMethod);
  if (state.filters.status !== 'all') params.set('status', state.filters.status);

  return params.toString();
}

async function loadSummary() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/api/payments/summary', { headers });
  if (!response.ok) throw new Error('Unable to load payment summary');
  const summary = await response.json();

  byId('kpiTotalReceipts').textContent = currency(summary.total_receipts);
  byId('kpiTotalPayments').textContent = currency(summary.total_payments);
  byId('kpiPendingPayments').textContent = summary.pending_payments;
  byId('kpiToday').textContent = summary.todays_transactions;
}

async function loadPayments() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const response = await fetch(`/api/payments?${queryString()}`, { headers });
    if (!response.ok) throw new Error('Unable to load payments');

    const payload = await response.json();
    state.payments = payload.items || [];
    state.total = payload.total || 0;
    renderTable();
  } finally {
    setLoading(false);
  }
}

async function loadParties() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/parties', { headers });
  if (!response.ok) throw new Error('Unable to load parties');
  state.parties = await response.json();

  const partySelect = byId('partyInput');
  partySelect.innerHTML = state.parties.map((party) => `<option value="${party.id}">${party.name}</option>`).join('');
  syncPartyTypeFromSelection();
}

function renderOverview() {
  const payment = state.selectedPayment;
  if (!payment) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${payment.payment_number}</h4>
      <p>${payment.party_name} • ${toTitle(payment.payment_type)}</p>
      <div>${statusBadge(payment.status)}</div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-row"><span>Date</span><strong>${formatDate(payment.payment_date)}</strong></div>
      <div class="info-row"><span>Party Type</span><strong>${toTitle(payment.party_type)}</strong></div>
      <div class="info-row"><span>Payment Method</span><strong>${toTitle(payment.payment_method)}</strong></div>
      <div class="info-row"><span>Reference Number</span><strong>${payment.reference_number || '—'}</strong></div>
      <div class="info-row"><span>Amount</span><strong>${currency(payment.amount)}</strong></div>
      <div class="info-row"><span>Created By</span><strong>${payment.created_by || 'system'}</strong></div>
      <div class="info-row"><span>Remarks</span><strong>${payment.remarks || '—'}</strong></div>
    </div>
  `;
}

function renderAllocations() {
  const payment = state.selectedPayment;
  if (!payment) return;

  const allocations = payment.allocations || [];
  const allocationRows = allocations.length
    ? allocations.map((allocation) => `
      <div class="info-row">
        <span>${allocation.document_label} (${toTitle(allocation.allocation_type)})</span>
        <strong>${currency(allocation.allocated_amount)}</strong>
      </div>
    `).join('')
    : '<div class="empty-state"><p>No allocations linked to this payment yet.</p></div>';

  byId('drawerContent').innerHTML = `
    <div class="info-card">
      <h4>Allocation Summary</h4>
      <div class="info-row"><span>Total Payment</span><strong>${currency(payment.amount)}</strong></div>
      <div class="info-row"><span>Total Allocated</span><strong>${currency(payment.total_allocated || 0)}</strong></div>
      <div class="info-row"><span>Unapplied Amount</span><strong>${currency(payment.unapplied_amount || 0)}</strong></div>
    </div>
    <div class="info-card">
      <h4>Document Allocations</h4>
      ${allocationRows}
    </div>
  `;
}

function renderHistory() {
  const payment = state.selectedPayment;
  if (!payment) return;

  const events = payment.history_events || [];
  if (!events.length) {
    byId('drawerContent').innerHTML = '<div class="empty-state"><p>No activity recorded yet.</p></div>';
    return;
  }

  byId('drawerContent').innerHTML = `
    <div class="timeline-list">
      ${events.map((event) => `
        <article class="timeline-item">
          <div class="timeline-head">
            <strong>${toTitle(event.event)}</strong>
            <span>${new Date(event.occurred_at).toLocaleString()}</span>
          </div>
          <p>${event.details || ''}</p>
          <small>By ${event.actor || 'system'}</small>
        </article>
      `).join('')}
    </div>
  `;
}

function renderNotes() {
  const payment = state.selectedPayment;
  if (!payment) return;

  const notes = payment.notes || [];
  if (!notes.length) {
    byId('drawerContent').innerHTML = '<div class="empty-state"><p>No notes available for this payment.</p></div>';
    return;
  }

  byId('drawerContent').innerHTML = `
    <div class="notes-list">
      ${notes.map((note) => `
        <article class="note-card">
          <h4>${note.title || 'Note'}</h4>
          <p>${note.body || ''}</p>
          <small>${new Date(note.created_at).toLocaleString()} • ${note.created_by || 'system'}</small>
        </article>
      `).join('')}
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
  if (tab === 'allocations') {
    renderAllocations();
    return;
  }
  if (tab === 'history') {
    renderHistory();
    return;
  }
  if (tab === 'notes') {
    renderNotes();
  }
}

async function openDrawer(paymentId) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/payments/${paymentId}`, { headers });
  if (!response.ok) return;

  state.selectedPayment = await response.json();
  byId('drawerTitle').textContent = state.selectedPayment.payment_number;
  byId('paymentDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('paymentDrawer').hidden = true;
  state.selectedPayment = null;
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

function syncPartyTypeFromSelection() {
  const selectedId = Number(byId('partyInput').value);
  const selected = state.parties.find((party) => party.id === selectedId);
  if (!selected) return;
  byId('partyTypeInput').value = selected.party_type;
}

function openModal(paymentId = null) {
  const form = byId('paymentForm');
  form.reset();
  byId('paymentDateInput').value = todayString();
  byId('paymentIdInput').value = '';
  byId('modalTitle').textContent = 'Record Payment';

  if (paymentId) {
    const payment = state.payments.find((entry) => entry.id === paymentId);
    if (payment) {
      byId('paymentIdInput').value = payment.id;
      byId('modalTitle').textContent = 'Edit Payment';
      byId('partyInput').value = String(payment.party_id);
      byId('partyTypeInput').value = payment.party_type;
      byId('paymentTypeInput').value = payment.payment_type;
      byId('amountInput').value = Number(payment.amount || 0);
      byId('paymentMethodInput').value = payment.payment_method;
      byId('referenceInput').value = payment.reference_number || '';
      byId('paymentDateInput').value = payment.payment_date;
      byId('paymentStatusInput').value = payment.status;
      byId('remarksInput').value = payment.remarks || '';
    }
  } else {
    syncPartyTypeFromSelection();
  }

  byId('paymentModal').hidden = false;
}

function closeModal() {
  byId('paymentModal').hidden = true;
}

function formPayload() {
  return {
    party_id: Number(byId('partyInput').value),
    payment_type: byId('paymentTypeInput').value,
    amount: Number(byId('amountInput').value || 0),
    payment_date: byId('paymentDateInput').value,
    payment_method: byId('paymentMethodInput').value,
    reference_number: byId('referenceInput').value,
    remarks: byId('remarksInput').value,
    status: byId('paymentStatusInput').value,
    created_by: 'system',
  };
}

async function savePayment(event) {
  event.preventDefault();

  const paymentId = byId('paymentIdInput').value;
  const payload = formPayload();

  if (payload.amount <= 0) {
    window.App?.toast?.warning?.('Amount must be greater than zero.');
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
  };

  const response = await fetch(paymentId ? `/api/payments/${paymentId}` : '/api/payments', {
    method: paymentId ? 'PUT' : 'POST',
    headers,
    body: JSON.stringify(paymentId ? { ...payload, updated_by: 'system' } : payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    window.App?.toast?.error?.(error.detail || 'Unable to save payment');
    return;
  }

  closeModal();
  await Promise.all([loadSummary(), loadPayments()]);
  window.App?.toast?.success?.('Payment saved successfully.');
}

async function deletePayment(paymentId) {
  const confirmed = window.confirm('Delete this payment?');
  if (!confirmed) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/payments/${paymentId}?deleted_by=system`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    window.App?.toast?.error?.('Unable to delete payment.');
    return;
  }

  await Promise.all([loadSummary(), loadPayments()]);
  window.App?.toast?.success?.('Payment deleted successfully.');
}

function applyFilters() {
  state.filters.search = byId('searchInput').value.trim();
  state.filters.startDate = byId('fromDate').value;
  state.filters.endDate = byId('toDate').value;
  state.filters.partyType = byId('partyTypeFilter').value;
  state.filters.paymentType = byId('paymentTypeFilter').value;
  state.filters.paymentMethod = byId('paymentMethodFilter').value;
  state.filters.status = byId('statusFilter').value;
  state.page = 1;
  loadPayments();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);
  byId('partyTypeFilter').addEventListener('change', applyFilters);
  byId('paymentTypeFilter').addEventListener('change', applyFilters);
  byId('paymentMethodFilter').addEventListener('change', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadPayments();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      loadPayments();
    }
  });

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.payments.map((entry) => entry.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('recordPaymentBtn').addEventListener('click', () => openModal());
  byId('closeModalBtn').addEventListener('click', closeModal);
  byId('cancelModalBtn').addEventListener('click', closeModal);
  byId('paymentForm').addEventListener('submit', savePayment);
  byId('partyInput').addEventListener('change', syncPartyTypeFromSelection);

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('paymentDrawer').addEventListener('click', (event) => {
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
    await loadParties();
    await Promise.all([loadSummary(), loadPayments()]);
  } catch (error) {
    window.App?.toast?.error?.(error.message || 'Unable to initialize payments module.');
  }
  if (window.lucide) window.lucide.createIcons();
});
