const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  invoices: [],
  parties: [],
  filtered: [],
  page: 1,
  pageSize: 8,
  sortKey: 'invoice_date',
  sortDirection: 'desc',
  selectedIds: new Set(),
  loading: true,
};

function formatMoney(value) {
  const amount = Number(value || 0);
  return `₹${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusBadge(status) {
  const normalized = String(status || '').toLowerCase();
  const map = {
    posted: 'badge badge--posted',
    draft: 'badge badge--draft',
    canceled: 'badge badge--canceled',
  };
  return `<span class="${map[normalized] || 'badge'}">${status || 'Unknown'}</span>`;
}

function paymentBadge(invoice) {
  const pending = Number(invoice.grand_total || 0) > 0;
  return pending ? '<span class="badge badge--partial">Partial</span>' : '<span class="badge badge--paid">Paid</span>';
}

function getPartyName(invoice) {
  const party = state.parties.find((item) => item.id === invoice.party_id);
  return party ? party.name : 'Unknown customer';
}

function setLoading(isLoading) {
  state.loading = isLoading;
  byId('loadingState').hidden = !isLoading;
  byId('emptyState').hidden = true;
}

function buildSummaryCards(invoices) {
  const total = invoices.reduce((sum, invoice) => sum + Number(invoice.grand_total || 0), 0);
  const posted = invoices.filter((invoice) => String(invoice.status || '').toLowerCase() === 'posted').length;
  const overdue = invoices.filter((invoice) => new Date(invoice.due_date) < new Date()).length;
  const cards = [
    { label: 'Total invoiced', value: formatMoney(total) },
    { label: 'Posted', value: `${posted}` },
    { label: 'Overdue', value: `${overdue}` },
  ];
  byId('summaryCards').innerHTML = cards.map((card) => `
    <div class="hero-metric-card">
      <span>${card.label}</span>
      <strong>${card.value}</strong>
    </div>
  `).join('');
}

function applyFilters() {
  const search = byId('searchInput').value.trim().toLowerCase();
  const status = byId('statusFilter').value;
  const customer = byId('customerFilter').value;
  const from = byId('fromDate').value;
  const to = byId('toDate').value;

  state.filtered = state.invoices.filter((invoice) => {
    const partyName = getPartyName(invoice).toLowerCase();
    const matchesSearch = !search || String(invoice.id).includes(search) || partyName.includes(search) || String(invoice.status).toLowerCase().includes(search);
    const matchesStatus = status === 'all' || String(invoice.status).toLowerCase() === status;
    const matchesCustomer = customer === 'all' || String(invoice.party_id) === customer;
    const matchesFrom = !from || invoice.invoice_date >= from;
    const matchesTo = !to || invoice.invoice_date <= to;
    return matchesSearch && matchesStatus && matchesCustomer && matchesFrom && matchesTo;
  });

  state.page = 1;
  renderTable();
}

function sortRows(rows) {
  const sorted = [...rows].sort((left, right) => {
    const leftValue = left[state.sortKey] ?? '';
    const rightValue = right[state.sortKey] ?? '';
    if (state.sortKey === 'grand_total') {
      return state.sortDirection === 'asc' ? Number(leftValue) - Number(rightValue) : Number(rightValue) - Number(leftValue);
    }
    if (state.sortKey === 'invoice_date' || state.sortKey === 'due_date') {
      return state.sortDirection === 'asc' ? new Date(leftValue) - new Date(rightValue) : new Date(rightValue) - new Date(leftValue);
    }
    return state.sortDirection === 'asc' ? String(leftValue).localeCompare(String(rightValue)) : String(rightValue).localeCompare(String(leftValue));
  });
  return sorted;
}

function renderTable() {
  const body = byId('invoiceTableBody');
  const empty = byId('emptyState');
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
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  body.innerHTML = pageRows.map((invoice) => `
    <tr>
      <td><input class="row-checkbox" data-id="${invoice.id}" type="checkbox" ${state.selectedIds.has(invoice.id) ? 'checked' : ''} /></td>
      <td>#${invoice.id}</td>
      <td>${getPartyName(invoice)}</td>
      <td>${formatDate(invoice.invoice_date)}</td>
      <td>${formatDate(invoice.due_date)}</td>
      <td>${formatMoney(invoice.grand_total)}</td>
      <td>${statusBadge(invoice.status)}</td>
      <td>${paymentBadge(invoice)}</td>
      <td>
        <div class="actions-cell">
          <button class="action-chip" type="button">View</button>
          <button class="action-chip" type="button">Edit</button>
          <button class="action-chip" type="button">Print</button>
          <button class="action-chip" type="button">More</button>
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
}

function attachSorting() {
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
}

function populateCustomers() {
  const customerFilter = byId('customerFilter');
  const uniqueCustomers = [...new Map(state.parties.map((party) => [party.id, party])).values()]
    .filter((party) => party.party_type === 'customer' || party.party_type === 'both');
  customerFilter.innerHTML = '<option value="all">All customers</option>' + uniqueCustomers.map((party) => `<option value="${party.id}">${party.name}</option>`).join('');
}

async function loadData() {
  setLoading(true);
  try {
    const token = sessionStorage.getItem('auth_token');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const [invoicesRes, partiesRes] = await Promise.all([
      fetch('/invoices', { headers }),
      fetch('/parties', { headers }),
    ]);
    if (!invoicesRes.ok || !partiesRes.ok) {
      throw new Error('Unable to load invoices');
    }
    state.invoices = await invoicesRes.json();
    state.parties = await partiesRes.json();
    populateCustomers();
    state.filtered = [...state.invoices];
    buildSummaryCards(state.invoices);
    renderTable();
  } catch (error) {
    byId('emptyState').hidden = false;
    byId('invoiceTableBody').innerHTML = '';
    byId('summaryCards').innerHTML = '<div class="hero-metric-card"><span>Data</span><strong>Unavailable</strong></div>';
  } finally {
    setLoading(false);
  }
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('statusFilter').addEventListener('change', applyFilters);
  byId('customerFilter').addEventListener('change', applyFilters);
  byId('fromDate').addEventListener('change', applyFilters);
  byId('toDate').addEventListener('change', applyFilters);

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.filtered.map((invoice) => invoice.id));
    } else {
      state.selectedIds.clear();
    }
    renderTable();
  });

  byId('prevPage').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      renderTable();
    }
  });

  byId('nextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.filtered.length / state.pageSize));
    if (state.page < totalPages) {
      state.page += 1;
      renderTable();
    }
  });

  byId('exportBtn').addEventListener('click', () => {
    const rows = state.filtered.map((invoice) => `${invoice.id},${getPartyName(invoice)},${invoice.invoice_date},${invoice.due_date},${invoice.grand_total},${invoice.status}`).join('\n');
    const blob = new Blob([`invoice_id,customer,invoice_date,due_date,amount,status\n${rows}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'invoices.csv';
    link.click();
  });

  byId('newInvoiceBtn').addEventListener('click', () => {
    window.location.href = '/invoice-create';
  });
}

document.addEventListener('DOMContentLoaded', () => {
  attachSorting();
  bindEvents();
  loadData();
  if (window.lucide) window.lucide.createIcons();
});
