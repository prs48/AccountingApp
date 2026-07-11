const byId = (id) => document.getElementById(id);

const state = {
  parties: [],
  items: [],
  lines: [],
  status: 'Draft',
  invoiceNumber: '',
  autosaveTimer: null,
};

function currency(value) {
  return `₹${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

function generateInvoiceNumber() {
  const now = new Date();
  return `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(Math.floor(Math.random() * 900) + 100)}`;
}

function getSelectedCustomer() {
  const selectedId = byId('partySelect').value;
  return state.parties.find((party) => String(party.id) === selectedId) || null;
}

function refreshCustomerCard() {
  const customer = getSelectedCustomer();
  byId('customerGstin').textContent = customer?.tax_id || '—';
  byId('customerPhone').textContent = customer?.phone || '—';
  byId('customerEmail').textContent = customer?.email || '—';
  byId('customerOutstanding').textContent = currency(customer?.opening_balance || 0);
  byId('customerBilling').textContent = customer ? `${customer.name}\n${customer.address || 'Billing address not provided'}` : 'Select a customer to populate billing details.';
  byId('customerShipping').textContent = customer?.shipping_address || 'Shipping address will appear here.';
}

function buildLineItemTemplate(line, index) {
  const item = state.items.find((entry) => entry.id === Number(line.item_id));
  const itemOptions = state.items.map((entry) => `<option value="${entry.name}">${entry.name} · ${entry.sku}</option>`).join('');
  const hsn = item?.sku || '—';
  const uom = item?.uom || 'pcs';
  const base = Number(line.qty || 0) * Number(line.unit_price || 0);
  const discount = base * (Number(line.discount || 0) / 100);
  const taxable = base - discount;
  const tax = taxable * (Number(line.tax_rate || item?.tax_rate || 0) / 100);
  const lineTotal = taxable + tax;

  return `
    <tr>
      <td>
        <input class="item-search" list="items-list-${index}" data-field="item_search" data-index="${index}" value="${item ? item.name : ''}" placeholder="Search item or SKU" />
        <datalist id="items-list-${index}">${itemOptions}</datalist>
      </td>
      <td>${hsn}</td>
      <td>${uom}</td>
      <td><input type="number" min="1" step="0.01" data-field="qty" data-index="${index}" value="${line.qty || 1}" /></td>
      <td><input type="number" min="0" step="0.01" data-field="unit_price" data-index="${index}" value="${line.unit_price || 0}" /></td>
      <td><input type="number" min="0" step="0.01" data-field="discount" data-index="${index}" value="${line.discount || 0}" /></td>
      <td><input type="number" min="0" step="0.01" data-field="tax_rate" data-index="${index}" value="${line.tax_rate || item?.tax_rate || 0}" /></td>
      <td>${currency(lineTotal)}</td>
      <td><button class="btn btn-secondary" data-action="remove" data-index="${index}" type="button">Remove</button></td>
    </tr>
  `;
}

function renderLines() {
  const body = byId('lineItemsBody');
  if (!state.lines.length) {
    body.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#64748b;">No items added yet.</td></tr>';
    updateTotals();
    return;
  }

  body.innerHTML = state.lines.map((line, index) => buildLineItemTemplate(line, index)).join('');

  body.querySelectorAll('input[data-field], select[data-field]').forEach((element) => {
    element.addEventListener('input', (event) => {
      const index = Number(event.target.dataset.index);
      const field = event.target.dataset.field;
      const line = state.lines[index];
      if (!line) return;
      if (field === 'item_search') {
        const item = state.items.find((entry) => entry.name.toLowerCase() === event.target.value.toLowerCase() || entry.sku.toLowerCase() === event.target.value.toLowerCase());
        if (item) {
          line.item_id = item.id;
          line.unit_price = item.sales_price || 0;
          line.tax_rate = item.tax_rate || 0;
          line.uom = item.uom || 'pcs';
          line.hsn = item.sku || '—';
        }
      } else if (field === 'qty' || field === 'unit_price' || field === 'discount' || field === 'tax_rate') {
        line[field] = Number(event.target.value || 0);
      }
      renderLines();
    });
  });

  body.querySelectorAll('[data-action="remove"]').forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.index);
      state.lines.splice(index, 1);
      renderLines();
    });
  });

  updateTotals();
}

function updateTotals() {
  const subtotal = state.lines.reduce((sum, line) => sum + Number(line.qty || 0) * Number(line.unit_price || 0), 0);
  const discount = state.lines.reduce((sum, line) => {
    const base = Number(line.qty || 0) * Number(line.unit_price || 0);
    return sum + base * (Number(line.discount || 0) / 100);
  }, 0);
  const tax = state.lines.reduce((sum, line) => {
    const base = Number(line.qty || 0) * Number(line.unit_price || 0);
    const taxable = base - base * (Number(line.discount || 0) / 100);
    return sum + taxable * (Number(line.tax_rate || 0) / 100);
  }, 0);
  const total = subtotal - discount + tax;

  byId('subtotalValue').textContent = currency(subtotal);
  byId('discountValue').textContent = currency(discount);
  byId('taxValue').textContent = currency(tax);
  byId('grandTotalValue').textContent = currency(total);
}

function showMessage(message, isError = false) {
  const box = byId('messageBox');
  box.hidden = false;
  box.textContent = message;
  box.className = `message${isError ? ' error' : ''}`;
}

function updateHeaderStatus() {
  const badge = byId('invoiceBadge');
  badge.textContent = state.status;
  badge.className = `status-badge ${state.status === 'Posted' ? 'status-posted' : 'status-draft'}`;
}

function saveDraft() {
  const payload = {
    customerId: byId('partySelect').value,
    invoiceDate: byId('invoiceDate').value,
    invoiceNumber: byId('invoiceNumberLabel').textContent,
    notes: byId('notesField').value,
    lines: state.lines,
    status: 'Draft',
  };
  localStorage.setItem('invoice-form-draft', JSON.stringify(payload));
  showMessage('Draft saved locally.');
}

function autosaveDraft() {
  if (state.autosaveTimer) window.clearTimeout(state.autosaveTimer);
  state.autosaveTimer = window.setTimeout(() => {
    saveDraft();
  }, 700);
}

function restoreDraft() {
  const draft = localStorage.getItem('invoice-form-draft');
  if (!draft) return;
  try {
    const parsed = JSON.parse(draft);
    if (parsed.customerId) byId('partySelect').value = parsed.customerId;
    if (parsed.invoiceDate) byId('invoiceDate').value = parsed.invoiceDate;
    if (parsed.invoiceNumber) byId('invoiceNumberLabel').textContent = parsed.invoiceNumber;
    byId('notesField').value = parsed.notes || '';
    state.lines = Array.isArray(parsed.lines) && parsed.lines.length ? parsed.lines : [];
    refreshCustomerCard();
    renderLines();
    showMessage('Saved draft restored.');
  } catch (error) {
    console.error(error);
  }
}

async function loadOptions() {
  const token = sessionStorage.getItem('auth_token') || '';
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const [partiesRes, itemsRes] = await Promise.all([
    fetch('/parties', { headers }),
    fetch('/items', { headers }),
  ]);

  if (!partiesRes.ok || !itemsRes.ok) {
    throw new Error('Unable to load customer or item data');
  }

  state.parties = await partiesRes.json();
  state.items = await itemsRes.json();
  const partySelect = byId('partySelect');
  partySelect.innerHTML = state.parties
    .filter((party) => party.party_type === 'customer' || party.party_type === 'both')
    .map((party) => `<option value="${party.id}">${party.name}</option>`)
    .join('');

  if (!state.lines.length) {
    state.lines = [{ item_id: state.items[0]?.id || 0, qty: 1, unit_price: state.items[0]?.sales_price || 0, tax_rate: state.items[0]?.tax_rate || 0, discount: 0 }];
  }
  refreshCustomerCard();
  renderLines();
}

async function submitInvoice(posting = false) {
  if (!state.lines.length) {
    showMessage('Please add at least one invoice line.', true);
    return;
  }

  const payload = {
    party_id: Number(byId('partySelect').value),
    invoice_date: byId('invoiceDate').value || todayString(),
    lines: state.lines.map((line) => ({ item_id: Number(line.item_id), qty: Number(line.qty || 0), unit_price: Number(line.unit_price || 0) })),
  };

  const token = sessionStorage.getItem('auth_token') || '';
  const response = await fetch('/invoices', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    showMessage(errorData.detail || 'Unable to create invoice.', true);
    return;
  }

  state.status = posting ? 'Posted' : 'Draft';
  updateHeaderStatus();
  showMessage(posting ? 'Invoice posted successfully.' : 'Invoice created successfully.');
  if (posting) {
    window.location.href = '/invoice-list';
  }
}

function openPreview() {
  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (!printWindow) return;
  const customer = getSelectedCustomer();
  const content = `
    <html>
      <head><title>Invoice Preview</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;} .box{border:1px solid #ddd;padding:16px;border-radius:16px;} .row{display:flex;justify-content:space-between;margin:8px 0;}</style></head>
      <body>
        <div class="box">
          <h2>Invoice Preview</h2>
          <div class="row"><strong>Invoice</strong><span>${byId('invoiceNumberLabel').textContent}</span></div>
          <div class="row"><strong>Customer</strong><span>${customer?.name || '—'}</span></div>
          <div class="row"><strong>Total</strong><span>${byId('grandTotalValue').textContent}</span></div>
          <p>${byId('notesField').value || 'No notes provided.'}</p>
        </div>
      </body>
    </html>
  `;
  printWindow.document.write(content);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function bindEvents() {
  byId('partySelect').addEventListener('change', () => {
    refreshCustomerCard();
    autosaveDraft();
  });
  byId('invoiceDate').addEventListener('change', autosaveDraft);
  byId('notesField').addEventListener('input', autosaveDraft);

  byId('addLineBtn').addEventListener('click', () => {
    state.lines.push({ item_id: state.items[0]?.id || 0, qty: 1, unit_price: state.items[0]?.sales_price || 0, tax_rate: state.items[0]?.tax_rate || 0, discount: 0 });
    renderLines();
    autosaveDraft();
  });

  byId('saveDraftBtn').addEventListener('click', () => {
    saveDraft();
  });
  byId('previewBtn').addEventListener('click', openPreview);
  byId('printBtn').addEventListener('click', () => window.print());
  byId('pdfBtn').addEventListener('click', () => window.print());
  byId('postInvoiceBtn').addEventListener('click', () => submitInvoice(true));

  document.addEventListener('keydown', (event) => {
    const isShortcut = event.ctrlKey || event.metaKey;
    if (!isShortcut) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      saveDraft();
    } else if (key === 'enter') {
      event.preventDefault();
      submitInvoice(true);
    } else if (key === 'p') {
      event.preventDefault();
      openPreview();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  byId('invoiceDate').value = todayString();
  byId('invoiceNumberLabel').textContent = generateInvoiceNumber();
  updateHeaderStatus();
  bindEvents();

  try {
    await loadOptions();
    restoreDraft();
  } catch (error) {
    showMessage(error.message, true);
  }

  if (window.lucide) window.lucide.createIcons();
});
