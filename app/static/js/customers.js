const byId = (id) => document.getElementById(id);

const state = {
  customers: [],
  filtered: [],
  selectedIds: new Set(),
  selectedCustomer: null,
  page: 1,
  pageSize: 8,
  sortKey: 'name',
  sortDirection: 'asc',
  loading: true,
};

function currency(value) {
  return `₹${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function getStatusBadge(customer) {
  const isActive = customer.opening_balance >= 0 || customer.credit_limit > 0;
  return `<span class="badge ${isActive ? 'badge--active' : 'badge--inactive'}">${isActive ? 'Active' : 'Inactive'}</span>`;
}

function getCreditUtilization(customer) {
  const limit = Number(customer.credit_limit || 0);
  if (!limit) return 0;
  const balance = Math.max(0, Number(customer.opening_balance || 0));
  return Math.min(100, (balance / limit) * 100);
}

function updateKPIs() {
  const total = state.customers.length;
  const active = state.customers.filter((customer) => customer.party_type === 'customer' || customer.party_type === 'both').length;
  const receivables = state.customers.reduce((sum, customer) => sum + Number(customer.opening_balance || 0), 0);
  const utilization = total ? Math.round((state.customers.reduce((sum, customer) => sum + getCreditUtilization(customer), 0) / total)) : 0;
  byId('kpiTotal').textContent = total;
  byId('kpiActive').textContent = active;
  byId('kpiReceivables').textContent = currency(receivables);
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
  const body = byId('customersTableBody');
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
  body.innerHTML = pageRows.map((customer) => `
    <tr data-customer-id="${customer.id}" class="${state.selectedCustomer?.id === customer.id ? 'is-selected' : ''}">
      <td><input class="row-checkbox" data-id="${customer.id}" type="checkbox" ${state.selectedIds.has(customer.id) ? 'checked' : ''} /></td>
      <td>${customer.name}</td>
      <td>${customer.tax_id || '—'}</td>
      <td>${customer.phone || '—'}</td>
      <td>${customer.email || '—'}</td>
      <td>${currency(Number(customer.opening_balance || 0))}</td>
      <td>${currency(Number(customer.credit_limit || 0))}</td>
      <td>${getStatusBadge(customer)}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" data-action="view" data-id="${customer.id}" type="button">View</button>
          <button class="action-chip" data-action="edit" data-id="${customer.id}" type="button">Edit</button>
          <button class="action-chip" data-action="invoice" data-id="${customer.id}" type="button">Invoice</button>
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

  body.querySelectorAll('tr[data-customer-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      const id = Number(row.dataset.customerId);
      openDrawer(id);
    });
  });

  body.querySelectorAll('.action-chip').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.id);
      console.log("Invoice Customer ID:", id);
      if (button.dataset.action === 'view') openDrawer(id);
      else if (button.dataset.action === 'edit') openModal(id);
      else if (button.dataset.action === 'invoice') window.location.href = `/invoice-create?customer_id=${id}`;
    });
  });
}

function applyFilters() {
  const search = byId('searchInput').value.trim().toLowerCase();
  const status = byId('statusFilter').value;
  const credit = byId('creditFilter').value;

  state.filtered = state.customers.filter((customer) => {
    const haystack = `${customer.name} ${customer.tax_id || ''} ${customer.phone || ''} ${customer.email || ''}`.toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    const matchesStatus = status === 'all' || (status === 'active' ? customer.party_type === 'customer' || customer.party_type === 'both' : customer.party_type !== 'customer' && customer.party_type !== 'both');
    const overLimit = Number(customer.credit_limit || 0) > 0 && Number(customer.opening_balance || 0) > Number(customer.credit_limit || 0);
    const matchesCredit = credit === 'all' || (credit === 'over' ? overLimit : !overLimit);
    return matchesSearch && matchesStatus && matchesCredit;
  });

  state.page = 1;
  renderTable();
}

function openDrawer(customerId) {
  const customer = state.customers.find((entry) => entry.id === customerId);
  if (!customer) return;
  state.selectedCustomer = customer;
  byId('drawerTitle').textContent = customer.name;
  byId('profileDrawer').hidden = false;
  switchDrawerTab("overview");
  // byId('overviewTab').innerHTML = `
  //   <div class="profile-card">
  //     <h4>${customer.name}</h4>
  //     <p class="subtle">Customer profile and activity summary</p>
  //     <div class="profile-actions">
  //       <button class="btn btn-secondary" type="button" data-action="edit-drawer">Edit</button>
  //       <button class="btn btn-secondary" type="button">View Ledger</button>
  //       <button class="btn btn-primary" type="button">Create Invoice</button>
  //       <button class="btn btn-secondary" type="button">Receive Payment</button>
  //     </div>
  //   </div>
  //   <div class="info-card">
  //     <h4>Customer Details</h4>
  //     <div class="info-row"><span>GSTIN</span><strong>${customer.tax_id || '—'}</strong></div>
  //     <div class="info-row"><span>PAN</span><strong>—</strong></div>
  //     <div class="info-row"><span>Phone</span><strong>${customer.phone || '—'}</strong></div>
  //     <div class="info-row"><span>Email</span><strong>${customer.email || '—'}</strong></div>
  //     <div class="info-row"><span>Billing Address</span><strong>${customer.billing_address || '—'}</strong></div>
  //     <div class="info-row"><span>Shipping Address</span><strong>${customer.shipping_address || '—'}</strong></div>
  //     <div class="info-row"><span>Outstanding Balance</span><strong>${currency(Number(customer.opening_balance || 0))}</strong></div>
  //     <div class="info-row"><span>Credit Limit</span><strong>${currency(Number(customer.credit_limit || 0))}</strong></div>
  //   </div>
  //   <div class="timeline-card">
  //     <h4>Recent Transactions</h4>
  //     <div class="timeline-item"><strong>Invoice posted</strong><div>${currency(Number(customer.opening_balance || 0))}</div></div>
  //     <div class="timeline-item"><strong>Payment received</strong><div>${currency(Math.max(0, Number(customer.opening_balance || 0) - 5000))}</div></div>
  //     <div class="timeline-item"><strong>Credit limit review</strong><div>${currency(Number(customer.credit_limit || 0))}</div></div>
  //   </div>
  // `;
  // loadCustomerInvoices(customer.id);
  // byId('drawerContent').querySelector('[data-action="edit-drawer"]').addEventListener('click', () => openModal(customer.id));
}

function switchDrawerTab(tab) {

    document.querySelectorAll(".tab-btn").forEach(btn =>
        btn.classList.toggle(
            "is-active",
            btn.dataset.tab === tab
        )
    );

    switch (tab) {

        case "overview":
            renderOverview();
            break;

        case "invoices":
            renderInvoices();
            break;

        case "payments":
            renderPayments();
            break;

        case "ledger":
            renderLedger();
            break;

        case "notes":
            renderNotes();
            break;

    }

}

function renderOverview() {

    const customer = state.selectedCustomer;

    byId("drawerContent").innerHTML = `
    <div class="profile-card">
      <h4>${customer.name}</h4>
      <p class="subtle">Customer profile and activity summary</p>
      <div class="profile-actions">
        <button class="btn btn-secondary" type="button" data-action="edit-drawer">Edit</button>
      </div>
    </div>
    <div class="info-card">
      <h4>Customer Details</h4>
      <div class="info-row"><span>GSTIN</span><strong>${customer.tax_id || '—'}</strong></div>
      <div class="info-row"><span>PAN</span><strong>—</strong></div>
      <div class="info-row"><span>Phone</span><strong>${customer.phone || '—'}</strong></div>
      <div class="info-row"><span>Email</span><strong>${customer.email || '—'}</strong></div>
      <div class="info-row"><span>Billing Address</span><strong>${customer.billing_address || '—'}</strong></div>
      <div class="info-row"><span>Shipping Address</span><strong>${customer.shipping_address || '—'}</strong></div>
      <div class="info-row"><span>Outstanding Balance</span><strong>${currency(Number(customer.opening_balance || 0))}</strong></div>
      <div class="info-row"><span>Credit Limit</span><strong>${currency(Number(customer.credit_limit || 0))}</strong></div>
    </div>
    <div class="timeline-card">
      <h4>Recent Transactions</h4>
      <div class="timeline-item"><strong>Invoice posted</strong><div>${currency(Number(customer.opening_balance || 0))}</div></div>
      <div class="timeline-item"><strong>Payment received</strong><div>${currency(Math.max(0, Number(customer.opening_balance || 0) - 5000))}</div></div>
      <div class="timeline-item"><strong>Credit limit review</strong><div>${currency(Number(customer.credit_limit || 0))}</div></div>
    </div>
    `;

    byId("drawerContent")
        .querySelector('[data-action="edit-drawer"]')
        .addEventListener("click", () =>
            openModal(customer.id)
        );

}

function renderInvoices() {

    byId("drawerContent").innerHTML = `
        <div id="customerInvoices">
            Loading invoices...
        </div>
    `;

    loadCustomerInvoices(state.selectedCustomer.id);

}

function renderPayments() {

    byId("drawerContent").innerHTML = `
        <div class="empty-state">
            <h3>Payments</h3>
            <p>Payment module coming soon.</p>
        </div>
    `;

}

function renderLedger() {

    byId("drawerContent").innerHTML = `
        <div class="empty-state">
            <h3>Ledger</h3>
            <p>Ledger module coming soon.</p>
        </div>
    `;

}

function renderNotes() {

    byId("drawerContent").innerHTML = `
        <div class="empty-state">
            <h3>Notes</h3>
            <p>No notes yet.</p>
        </div>
    `;

}

function closeDrawer() {
  byId('profileDrawer').hidden = true;
  state.selectedCustomer = null;
}

async function loadCustomerInvoices(customerId) {

    const response = await fetch(`/invoices?party_id=${customerId}`);

    if (!response.ok) {
        console.error("Unable to load invoices");
        return;
    }

    const invoices = await response.json();

    renderCustomerInvoices(invoices);
}

function formatDate(date){

    return new Date(date).toLocaleDateString("en-IN",{

        day:"2-digit",

        month:"short",

        year:"numeric"

    });

}

function renderCustomerInvoices(invoices) {

    const container = byId("customerInvoices");
    const totalInvoices = invoices.length;

    const postedInvoices = invoices.filter(i =>
        (i.status || "").toLowerCase() === "posted"
    ).length;

    const totalAmount = invoices.reduce(
        (sum, i) => sum + Number(i.grand_total || 0),
        0
    );

    if (!invoices.length) {

        container.innerHTML = `
            <div class="empty-state">
                <h3>No invoices yet</h3>
                <p>Create the first invoice for this customer.</p>

                <button
                    class="btn btn-primary"
                    id="newInvoiceFromDrawer">

                    Create Invoice

                </button>
            </div>
        `;

        byId("newInvoiceFromDrawer").onclick = () => {

            window.location.href =
                `/invoice-create?customer_id=${state.selectedCustomer.id}`;

        };

        return;

    }

    container.innerHTML = `

      <div class="drawer-summary">

          <div class="summary-box">
              <span>Total</span>
              <strong>${totalInvoices}</strong>
          </div>

          <div class="summary-box">
              <span>Posted</span>
              <strong>${postedInvoices}</strong>
          </div>

          <div class="summary-box">
              <span>Amount</span>
              <strong>₹${totalAmount.toLocaleString()}</strong>
          </div>

      </div>

      <div class="drawer-toolbar">

          <button
              class="btn btn-primary"
              id="createInvoiceBtn">

              + Create Invoice

          </button>

      </div>

      <div class="invoice-history">

      ${invoices.map(invoice=>`

      <div class="invoice-card">

          <div class="invoice-card-header">

              <strong>
                  ${invoice.invoice_number || `INV-${invoice.id}`}
              </strong>

              <span class="badge badge-${invoice.status.toLowerCase()}">
                  ${invoice.status}
              </span>

          </div>

          <div class="invoice-meta">

              <span>📅 ${formatDate(invoice.invoice_date)}</span>

              <strong>
                  ₹${Number(invoice.grand_total).toLocaleString()}
              </strong>

          </div>

          <div class="invoice-actions">

              <button
                  class="btn btn-secondary btn-sm"
                  data-view="${invoice.id}">

                  View

              </button>

              <button
                  class="btn btn-primary btn-sm"
                  data-edit="${invoice.id}">

                  Edit

              </button>

          </div>

      </div>

`).join("")}

</div>

`;
    byId("createInvoiceDrawer").onclick = () => {

    window.location.href =
        `/invoice-create?customer_id=${state.selectedCustomer.id}`;

};

}

function openModal(customerId = null) {
  const form = byId('customerForm');
  const modal = byId('customerModal');
  const modalTitle = byId('modalTitle');
  if (customerId) {
    const customer = state.customers.find((entry) => entry.id === customerId);
    if (customer) {
      modalTitle.textContent = 'Edit Customer';
      form.elements.name.value = customer.name || '';
      form.elements.party_type.value = customer.party_type || 'customer';
      form.elements.phone.value = customer.phone || '';
      form.elements.email.value = customer.email || '';
      form.elements.billing_address.value = customer.billing_address || '';
      form.elements.shipping_address.value = customer.shipping_address || '';
      form.elements.tax_id.value = customer.tax_id || '';
      form.elements.pan.value = customer.pan || '';
      form.elements.credit_limit.value = customer.credit_limit || 0;
      form.elements.opening_balance.value = customer.opening_balance || 0;
      form.elements.notes.value = customer.notes || '';
      form.dataset.customerId = customer.id;
    }
  } else {
    modalTitle.textContent = 'Add Customer';
    form.reset();
    form.dataset.customerId = '';
  }
  modal.hidden = false;
}

function closeModal() {
  byId('customerModal').hidden = true;
}

async function loadCustomers() {
  setLoading(true);
  try {
    const token = sessionStorage.getItem('auth_token') || '';
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch('/parties', { headers });
    if (!response.ok) throw new Error('Unable to load customers');
    state.customers = await response.json();
    state.filtered = [...state.customers];
    updateKPIs();
    renderTable();
  } catch (error) {
    byId('emptyState').hidden = false;
    byId('customersTableBody').innerHTML = '';
  } finally {
    setLoading(false);
  }
}

async function saveCustomer(event) {
  event.preventDefault();
  const form = byId('customerForm');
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
  const customerId = form.dataset.customerId;
  const response = customerId ? await fetch(`/parties/${customerId}`, { method: 'PUT', headers, body: JSON.stringify(payload) }) : await fetch('/parties', { method: 'POST', headers, body: JSON.stringify(payload) });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    alert(errorData.detail || 'Unable to save customer');
    return;
  }
  closeModal();
  await loadCustomers();
}

function switchDrawerTab(tab) {

    document.querySelectorAll(".tab-btn").forEach(btn => {

        btn.classList.toggle(
            "is-active",
            btn.dataset.tab === tab
        );

    });

    switch(tab){

        case "overview":
            renderOverview();
            break;

        case "invoices":
            renderInvoices();
            break;

        case "payments":
            renderPayments();
            break;

        case "ledger":
            renderLedger();
            break;

        case "notes":
            renderNotes();
            break;

    }

}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('creditFilter').addEventListener('change', applyFilters);
  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) state.selectedIds = new Set(state.filtered.map((customer) => customer.id)); else state.selectedIds.clear();
    renderTable();
  });
  byId('prevPage').addEventListener('click', () => { if (state.page > 1) { state.page -= 1; renderTable(); } });
  byId('nextPage').addEventListener('click', () => { const totalPages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize)); if (state.page < totalPages) { state.page += 1; renderTable(); }});
  byId('newCustomerBtn').addEventListener('click', () => openModal());
  byId('closeModalBtn').addEventListener('click', closeModal);
  byId('cancelModalBtn').addEventListener('click', closeModal);
  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('customerForm').addEventListener('submit', saveCustomer);
  byId('profileDrawer').addEventListener('click', (event) => { if (event.target.classList.contains('drawer-backdrop')) closeDrawer(); });
  document.querySelectorAll('th[data-sort]').forEach((header) => {
    header.addEventListener('click', () => {
      const key = header.dataset.sort;
      if (state.sortKey === key) state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc'; else { state.sortKey = key; state.sortDirection = 'asc'; }
      renderTable();
    });
  });
  byId('exportBtn').addEventListener('click', () => {
    const csv = ['name,tax_id,phone,email,outstanding,credit_limit,status', ...state.filtered.map((customer) => [customer.name, customer.tax_id || '', customer.phone || '', customer.email || '', customer.opening_balance || 0, customer.credit_limit || 0, 'Active'].join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'customers.csv';
    link.click();
  });
  document.querySelectorAll(".tab-btn").forEach(tab => {

    tab.addEventListener("click", () => {

        switchDrawerTab(tab.dataset.tab);

    });

});
}

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  await loadCustomers();
  if (window.lucide) window.lucide.createIcons();
});
