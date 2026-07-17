const byId = (id) => document.getElementById(id);

const state = {
  suppliers: [],
  filtered: [],
  selectedIds: new Set(),
  selectedSupplier: null,
  page: 1,
  pageSize: 8,
  sortKey: 'name',
  sortDirection: 'asc',
  loading: true,
};

function currency(value) {
  return `₹${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function getStatusBadge(supplier) {
  const isActive = supplier.party_type === 'supplier' || supplier.party_type === 'both';
  return `<span class="badge ${isActive ? 'badge--active' : 'badge--inactive'}">${isActive ? 'Active' : 'Inactive'}</span>`;
}

function updateKPIs() {
  const total = state.suppliers.length;
  const active = state.suppliers.filter((supplier) => supplier.party_type === 'supplier' || supplier.party_type === 'both').length;
  const payables = state.suppliers.reduce((sum, supplier) => sum + Number(supplier.opening_balance || 0), 0);
  const utilization = total ? Math.round((state.suppliers.reduce((sum, supplier) => sum + (Number(supplier.credit_limit || 0) ? Math.min(100, (Math.max(0, Number(supplier.opening_balance || 0)) / Number(supplier.credit_limit || 0)) * 100) : 0), 0) / total)) : 0;
  byId('kpiTotal').textContent = total;
  byId('kpiActive').textContent = active;
  byId('kpiPayables').textContent = currency(payables);
  byId('kpiUtilization').textContent = `${utilization}%`;
}

function setLoading(isLoading) {
  state.loading = isLoading;
  byId('loadingState').hidden = !isLoading;
  byId('emptyState').hidden = true;
}

function sortRows(rows) {
  return [...rows].sort((left, right) => {
    const leftValue = left[state.sortKey] ?? '';
    const rightValue = right[state.sortKey] ?? '';
    if (state.sortKey === 'outstanding' || state.sortKey === 'credit_limit') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }
    return state.sortDirection === 'asc' ? String(leftValue).localeCompare(String(rightValue)) : String(rightValue).localeCompare(String(leftValue));
  });
}

function renderTable() {
  const body = byId('suppliersTableBody');
  const rows = sortRows(state.filtered);
  const totalPages = Math.max(1, Math.ceil(rows.length / state.pageSize));
  const start = (state.page - 1) * state.pageSize;
  const pageRows = rows.slice(start, start + state.pageSize);

  byId('pageInfo').textContent = `Page ${state.page} of ${totalPages}`;
  byId('prevPage').disabled = state.page <= 1;
  byId('nextPage').disabled = state.page >= totalPages;
  byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;

  if (!pageRows.length) {
    body.innerHTML = '';
    byId('emptyState').hidden = false;
    return;
  }

  byId('emptyState').hidden = true;
  body.innerHTML = pageRows.map((supplier) => `
    <tr data-supplier-id="${supplier.id}" class="${state.selectedSupplier?.id === supplier.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${supplier.id}" type="checkbox" ${state.selectedIds.has(supplier.id) ? 'checked' : ''} /></td>
      <td>${supplier.name}</td>
      <td>${supplier.tax_id || '—'}</td>
      <td>${supplier.phone || '—'}</td>
      <td>${supplier.email || '—'}</td>
      <td>${currency(Number(supplier.opening_balance || 0))}</td>
      <td>${currency(Number(supplier.credit_limit || 0))}</td>
      <td>${getStatusBadge(supplier)}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${supplier.id}" type="button">View</button>
          <button class="action-chip" data-action="edit" data-id="${supplier.id}" type="button">Edit</button>
          <button class="action-chip" data-action="bill" data-id="${supplier.id}" type="button">Bill</button>
        </div>
      </td>
    </tr>
  `).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.filtered.length;
    });
  });

  body.querySelectorAll('tr[data-supplier-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      const id = Number(row.dataset.supplierId);
      openDrawer(id);
    });
  });

  body.querySelectorAll('.action-chip').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      if (button.dataset.action === 'view') openDrawer(id);
      else if (button.dataset.action === 'edit') openModal(id);
      else if (button.dataset.action === 'bill') window.location.href = `/api/purchase-bills?party_id=${id}`;
    });
  });
}

function applyFilters() {
  const search = byId('searchInput').value.trim().toLowerCase();
  const status = byId('statusFilter').value;
  const credit = byId('creditFilter').value;

  state.filtered = state.suppliers.filter((supplier) => {
    const haystack = `${supplier.name} ${supplier.tax_id || ''} ${supplier.phone || ''} ${supplier.email || ''}`.toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    const matchesStatus = status === 'all' || (status === 'active' ? supplier.party_type === 'supplier' || supplier.party_type === 'both' : supplier.party_type !== 'supplier' && supplier.party_type !== 'both');
    const overLimit = Number(supplier.credit_limit || 0) > 0 && Number(supplier.opening_balance || 0) > Number(supplier.credit_limit || 0);
    const matchesCredit = credit === 'all' || (credit === 'over' ? overLimit : !overLimit);
    return matchesSearch && matchesStatus && matchesCredit;
  });

  state.page = 1;
  renderTable();
}

function openDrawer(supplierId) {
  const supplier = state.suppliers.find((entry) => entry.id === supplierId);
  if (!supplier) return;
  state.selectedSupplier = supplier;
  byId('drawerTitle').textContent = supplier.name;
  byId('profileDrawer').hidden = false;
  switchDrawerTab('overview');
}

function switchDrawerTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.tab === tab));

  switch (tab) {
    case 'overview':
      renderOverview();
      break;
    case 'bills':
      renderBills();
      break;
    case 'payments':
      renderPayments();
      break;
    case 'ledger':
      renderLedger();
      break;
    case 'notes':
      renderNotes();
      break;
  }
}

function renderOverview() {
  const supplier = state.selectedSupplier;
  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${supplier.name}</h4>
        <span class="status-badge active">
            Active
        </span>
      <p class="subtle">Supplier profile and activity summary</p>
      <div class="profile-actions">
        <button class="btn btn-secondary" type="button" data-action="edit-drawer">Edit</button>
      </div>
    </div>
    <div class="info-card">
      <h4>Supplier Details</h4>
      <div class="info-row"><span>GSTIN</span><strong>${supplier.tax_id || '—'}</strong></div>
      <div class="info-row"><span>PAN</span><strong>—</strong></div>
      <div class="info-row"><span>Phone</span><strong>${supplier.phone || '—'}</strong></div>
      <div class="info-row"><span>Email</span><strong>${supplier.email || '—'}</strong></div>
      <div class="info-row"><span>Billing Address</span><strong>${supplier.billing_address || '—'}</strong></div>
      <div class="info-row"><span>Shipping Address</span><strong>${supplier.shipping_address || '—'}</strong></div>
      <div class="info-row"><span>Outstanding Balance</span><strong>${currency(Number(supplier.opening_balance || 0))}</strong></div>
      <div class="info-row"><span>Credit Limit</span><strong>${currency(Number(supplier.credit_limit || 0))}</strong></div>
    </div>
    <div class="timeline-card">
      <h4>Recent Transactions</h4>
      <div class="timeline-item"><strong>Purchase bill posted</strong><div>${currency(Number(supplier.opening_balance || 0))}</div></div>
      <div class="timeline-item"><strong>Payment made</strong><div>${currency(Math.max(0, Number(supplier.opening_balance || 0) - 5000))}</div></div>
      <div class="timeline-item"><strong>Credit review</strong><div>${currency(Number(supplier.credit_limit || 0))}</div></div>
    </div>
  `;

  byId('drawerContent').querySelector('[data-action="edit-drawer"]').addEventListener('click', () => openModal(supplier.id));
}

function renderBills() {
  byId('drawerContent').innerHTML = `
    <div class="empty-state">
      <h3>Purchase Bills</h3>
      <p>Purchase bill module coming soon.</p>
    </div>
  `;
}

function renderPayments() {
  byId('drawerContent').innerHTML = `
    <div class="empty-state">
      <h3>Payments</h3>
      <p>Payment module coming soon.</p>
    </div>
  `;
}

function renderLedger() {
  byId('drawerContent').innerHTML = `
    <div class="empty-state">
      <h3>Ledger</h3>
      <p>Ledger module coming soon.</p>
    </div>
  `;
}

function renderNotes() {
  byId('drawerContent').innerHTML = `
    <div class="empty-state">
      <h3>Notes</h3>
      <p>No notes yet.</p>
    </div>
  `;
}

function closeDrawer() {
  byId('profileDrawer').hidden = true;
  state.selectedSupplier = null;
}

function openModal(supplierId = null) {
  const form = byId('supplierForm');
  const modal = byId('supplierModal');
  const modalTitle = byId('modalTitle');
  if (supplierId) {
    const supplier = state.suppliers.find((entry) => entry.id === supplierId);
    if (supplier) {
      modalTitle.textContent = 'Edit Supplier';
      form.elements.name.value = supplier.name || '';
      form.elements.party_type.value = supplier.party_type || 'supplier';
      form.elements.phone.value = supplier.phone || '';
      form.elements.email.value = supplier.email || '';
      form.elements.billing_address.value = supplier.billing_address || '';
      form.elements.shipping_address.value = supplier.shipping_address || '';
      form.elements.tax_id.value = supplier.tax_id || '';
      form.elements.pan.value = supplier.pan || '';
      form.elements.credit_limit.value = supplier.credit_limit || 0;
      form.elements.opening_balance.value = supplier.opening_balance || 0;
      form.elements.notes.value = supplier.notes || '';
      form.dataset.supplierId = supplier.id;
    }
  } else {
    modalTitle.textContent = 'Add Supplier';
    form.reset();
    form.dataset.supplierId = '';
  }
  modal.hidden = false;
}

function closeModal() {
  byId('supplierModal').hidden = true;
}

async function loadSuppliers() {
  setLoading(true);
  try {
    const token = sessionStorage.getItem('auth_token') || '';
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch('/parties', { headers });
    if (!response.ok) throw new Error('Unable to load suppliers');
    state.suppliers = (await response.json()).filter((party) => party.party_type === 'supplier' || party.party_type === 'both');
    state.filtered = [...state.suppliers];
    updateKPIs();
    renderTable();
  } catch (error) {
    byId('emptyState').hidden = false;
    byId('suppliersTableBody').innerHTML = '';
  } finally {
    setLoading(false);
  }
}

async function saveSupplier(event) {
  event.preventDefault();
  const form = byId('supplierForm');
  const payload = {
    name: form.elements.name.value,
    party_type: form.elements.party_type.value,
    tax_id: form.elements.tax_id.value || null,
    credit_limit: Number(form.elements.credit_limit.value || 0),
    payment_terms_days: 0,
    opening_balance: Number(form.elements.opening_balance.value || 0),
  };

  const token = sessionStorage.getItem('auth_token') || '';
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const supplierId = form.dataset.supplierId;
  const response = supplierId ? await fetch(`/parties/${supplierId}`, { method: 'PUT', headers, body: JSON.stringify(payload) }) : await fetch('/parties', { method: 'POST', headers, body: JSON.stringify(payload) });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    alert(errorData.detail || 'Unable to save supplier');
    return;
  }
  closeModal();
  await loadSuppliers();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('creditFilter').addEventListener('change', applyFilters);
  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) state.selectedIds = new Set(state.filtered.map((supplier) => supplier.id)); else state.selectedIds.clear();
    renderTable();
  });
  byId('prevPage').addEventListener('click', () => { if (state.page > 1) { state.page -= 1; renderTable(); } });
  byId('nextPage').addEventListener('click', () => { const totalPages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize)); if (state.page < totalPages) { state.page += 1; renderTable(); } });
  byId('newSupplierBtn').addEventListener('click', () => openModal());
  byId('closeModalBtn').addEventListener('click', closeModal);
  byId('cancelModalBtn').addEventListener('click', closeModal);
  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('supplierForm').addEventListener('submit', saveSupplier);
  byId('profileDrawer').addEventListener('click', (event) => { if (event.target.classList.contains('drawer-backdrop')) closeDrawer(); });
  document.querySelectorAll('th[data-sort]').forEach((header) => {
    header.addEventListener('click', () => {
      const key = header.dataset.sort;
      if (state.sortKey === key) state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc'; else { state.sortKey = key; state.sortDirection = 'asc'; }
      renderTable();
    });
  });
  byId('exportBtn').addEventListener('click', () => {
    const csv = ['name,tax_id,phone,email,outstanding,credit_limit,status', ...state.filtered.map((supplier) => [supplier.name, supplier.tax_id || '', supplier.phone || '', supplier.email || '', supplier.opening_balance || 0, supplier.credit_limit || 0, 'Active'].join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'suppliers.csv';
    link.click();
  });
  document.querySelectorAll('.tab-btn').forEach((tab) => {
    tab.addEventListener('click', () => {
      switchDrawerTab(tab.dataset.tab);
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  await loadSuppliers();
  if (window.lucide) window.lucide.createIcons();
});
