const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  parties: [],
  invoices: [],
  items: [],
  lines: [],
  editId: 0,
};

function currency(value) {
  return `Rs ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

function showMessage(message, isError = false) {
  const box = byId('messageBox');
  box.hidden = false;
  box.textContent = message;
  box.className = `message${isError ? ' error' : ''}`;
}

function getEditId() {
  const value = new URLSearchParams(window.location.search).get('id');
  return value ? Number(value) : 0;
}

function invoiceById(invoiceId) {
  return state.invoices.find((invoice) => Number(invoice.id) === Number(invoiceId));
}

function itemName(itemId) {
  const item = state.items.find((entry) => Number(entry.id) === Number(itemId));
  return item ? `${item.name} (${item.sku})` : `Item #${itemId}`;
}

function selectedInvoice() {
  const id = Number(byId('invoiceSelect').value || 0);
  return invoiceById(id);
}

function lineTemplate(line, index) {
  const invoice = selectedInvoice();
  const invoiceLines = invoice?.lines || [];
  const options = invoiceLines.map((invLine) => {
    const label = `${itemName(invLine.item_id)} | Sold ${Number(invLine.qty)}`;
    return `<option value="${invLine.id}" ${Number(invLine.id) === Number(line.invoice_line_id) ? 'selected' : ''}>${label}</option>`;
  }).join('');

  const selected = invoiceLines.find((invLine) => Number(invLine.id) === Number(line.invoice_line_id));
  const soldQty = Number(line.sold_qty || selected?.qty || 0);
  const qty = Number(line.qty || 0);
  const unitPrice = Number(line.unit_price || selected?.unit_price || 0);
  const taxRate = Number(line.tax_rate || selected?.tax_rate || 0);
  const lineTotal = (qty * unitPrice) + ((qty * unitPrice) * (taxRate / 100));

  return `
    <tr>
      <td><select data-field="invoice_line_id" data-index="${index}"><option value="">Select invoice line</option>${options}</select></td>
      <td><input data-field="sold_qty" data-index="${index}" type="number" value="${soldQty}" disabled /></td>
      <td><input data-field="qty" data-index="${index}" type="number" min="0.01" step="0.01" max="${soldQty || ''}" value="${qty || 1}" /></td>
      <td><input data-field="unit_price" data-index="${index}" type="number" value="${unitPrice}" disabled /></td>
      <td><input data-field="tax_rate" data-index="${index}" type="number" value="${taxRate}" disabled /></td>
      <td>${currency(lineTotal)}</td>
      <td><button class="btn btn-secondary" data-action="remove" data-index="${index}" type="button">Remove</button></td>
    </tr>
  `;
}

function updateTotals() {
  const subtotal = state.lines.reduce((sum, line) => sum + (Number(line.qty || 0) * Number(line.unit_price || 0)), 0);
  const tax = state.lines.reduce((sum, line) => {
    const base = Number(line.qty || 0) * Number(line.unit_price || 0);
    return sum + (base * (Number(line.tax_rate || 0) / 100));
  }, 0);
  const total = subtotal + tax;

  byId('subtotalValue').textContent = currency(subtotal);
  byId('taxValue').textContent = currency(tax);
  byId('refundValue').textContent = currency(total);
}

function renderLines() {
  const body = byId('lineItemsBody');
  if (!state.lines.length) {
    body.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#64748b;">No line items added.</td></tr>';
    updateTotals();
    return;
  }

  body.innerHTML = state.lines.map((line, index) => lineTemplate(line, index)).join('');

  body.querySelectorAll('[data-field]').forEach((node) => {
    node.addEventListener('input', (event) => {
      const index = Number(event.target.dataset.index);
      const field = event.target.dataset.field;
      const line = state.lines[index];
      if (!line) return;

      if (field === 'invoice_line_id') {
        line.invoice_line_id = Number(event.target.value || 0);
        const selected = selectedInvoice()?.lines?.find((invLine) => Number(invLine.id) === line.invoice_line_id);
        if (selected) {
          line.sold_qty = Number(selected.qty || 0);
          line.qty = Math.min(Number(line.qty || 1), line.sold_qty || 1);
          line.unit_price = Number(selected.unit_price || 0);
          line.tax_rate = Number(selected.tax_rate || 0);
        }
      } else if (field === 'qty') {
        const maxQty = Number(line.sold_qty || 0);
        const entered = Number(event.target.value || 0);
        line.qty = maxQty > 0 ? Math.min(entered, maxQty) : entered;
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

function filterCustomerInvoices() {
  const partyId = Number(byId('partySelect').value || 0);
  const invoices = state.invoices.filter((invoice) => Number(invoice.party_id) === partyId);
  byId('invoiceSelect').innerHTML = invoices
    .map((invoice) => `<option value="${invoice.id}">${invoice.invoice_number || ('INV-' + invoice.id)}</option>`)
    .join('');
}

function hydrateFromInvoice() {
  const invoice = selectedInvoice();
  if (!invoice) {
    state.lines = [];
    renderLines();
    return;
  }

  state.lines = (invoice.lines || []).map((line) => ({
    invoice_line_id: Number(line.id || 0),
    sold_qty: Number(line.qty || 0),
    qty: Number(line.qty || 0),
    unit_price: Number(line.unit_price || 0),
    tax_rate: Number(line.tax_rate || 0),
  }));

  if (!state.lines.length) {
    state.lines = [{ invoice_line_id: 0, sold_qty: 0, qty: 1, unit_price: 0, tax_rate: 0 }];
  }

  renderLines();
}

async function loadOptions() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const [partiesResponse, invoicesResponse, itemsResponse] = await Promise.all([
    fetch('/parties', { headers }),
    fetch('/invoices', { headers }),
    fetch('/api/items?page=1&page_size=2000', { headers }),
  ]);

  if (!partiesResponse.ok || !invoicesResponse.ok || !itemsResponse.ok) {
    throw new Error('Unable to load customers, invoices, or items');
  }

  state.parties = await partiesResponse.json();
  state.invoices = await invoicesResponse.json();
  const itemsPayload = await itemsResponse.json();
  state.items = itemsPayload.items || [];

  const customers = state.parties.filter((party) => {
    const type = String(party.party_type || '').toLowerCase();
    return type === 'customer' || type === 'both' || type.endsWith('.customer') || type.endsWith('.both');
  });

  byId('partySelect').innerHTML = customers.map((customer) => `<option value="${customer.id}">${customer.name}</option>`).join('');
  filterCustomerInvoices();
}

function payloadFromForm() {
  return {
    party_id: Number(byId('partySelect').value),
    invoice_id: Number(byId('invoiceSelect').value),
    return_date: byId('returnDateInput').value,
    reason: byId('reasonInput').value,
    remarks: byId('remarksInput').value,
    status: byId('statusInput').value,
    lines: state.lines
      .filter((line) => Number(line.invoice_line_id) > 0 && Number(line.qty) > 0)
      .map((line) => ({
        invoice_line_id: Number(line.invoice_line_id),
        qty: Number(line.qty),
      })),
  };
}

async function saveSalesReturn(forceDraft = false) {
  const payload = payloadFromForm();
  if (forceDraft) payload.status = 'pending';

  if (!payload.party_id) {
    showMessage('Please select a customer.', true);
    return;
  }
  if (!payload.invoice_id) {
    showMessage('Please select an original invoice.', true);
    return;
  }
  if (!payload.return_date) {
    showMessage('Please provide return date.', true);
    return;
  }
  if (!payload.lines.length) {
    showMessage('Please add at least one return line.', true);
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
  };

  const response = await fetch(state.editId ? `/api/sales-returns/${state.editId}` : '/api/sales-returns', {
    method: state.editId ? 'PUT' : 'POST',
    headers,
    body: JSON.stringify(state.editId ? { ...payload, updated_by: 'system' } : { ...payload, created_by: 'system' }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    showMessage(error.detail || 'Unable to save sales return.', true);
    return;
  }

  showMessage('Sales return saved successfully. Redirecting to list...');
  setTimeout(() => {
    window.location.href = '/sales-returns-list';
  }, 600);
}

function saveDraftLocally() {
  const payload = payloadFromForm();
  localStorage.setItem('sales-return-form-draft', JSON.stringify(payload));
  showMessage('Draft saved locally.');
}

function restoreDraftLocally() {
  if (state.editId) return;
  const raw = localStorage.getItem('sales-return-form-draft');
  if (!raw) return;

  try {
    const draft = JSON.parse(raw);
    if (draft.party_id) byId('partySelect').value = String(draft.party_id);
    filterCustomerInvoices();
    if (draft.invoice_id) byId('invoiceSelect').value = String(draft.invoice_id);
    if (draft.return_date) byId('returnDateInput').value = draft.return_date;
    if (draft.reason) byId('reasonInput').value = draft.reason;
    if (draft.remarks) byId('remarksInput').value = draft.remarks;
    if (draft.status) byId('statusInput').value = draft.status;
    if (Array.isArray(draft.lines) && draft.lines.length) {
      const invoice = selectedInvoice();
      state.lines = draft.lines.map((line) => {
        const invoiceLine = invoice?.lines?.find((entry) => Number(entry.id) === Number(line.invoice_line_id));
        return {
          invoice_line_id: Number(line.invoice_line_id || 0),
          sold_qty: Number(invoiceLine?.qty || 0),
          qty: Number(line.qty || 1),
          unit_price: Number(invoiceLine?.unit_price || 0),
          tax_rate: Number(invoiceLine?.tax_rate || 0),
        };
      });
    }
  } catch (error) {
    console.error(error);
  }
}

async function loadEditSalesReturn() {
  if (!state.editId) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-returns/${state.editId}`, { headers });
  if (!response.ok) throw new Error('Unable to load sales return details');

  const entry = await response.json();
  byId('pageTitle').textContent = `Edit ${entry.return_number}`;

  byId('partySelect').value = String(entry.party_id);
  filterCustomerInvoices();
  byId('invoiceSelect').value = String(entry.invoice_id);
  byId('returnDateInput').value = entry.return_date;
  byId('reasonInput').value = entry.reason || '';
  byId('remarksInput').value = entry.remarks || '';
  byId('statusInput').value = entry.status || 'pending';

  const invoice = selectedInvoice();
  state.lines = (entry.lines || []).map((line) => {
    const invoiceLine = invoice?.lines?.find((invLine) => Number(invLine.id) === Number(line.invoice_line_id));
    return {
      invoice_line_id: Number(line.invoice_line_id || 0),
      sold_qty: Number(line.sold_qty || invoiceLine?.qty || 0),
      qty: Number(line.qty || 0),
      unit_price: Number(line.unit_price || invoiceLine?.unit_price || 0),
      tax_rate: Number(line.tax_rate || invoiceLine?.tax_rate || 0),
    };
  });
}

function bindEvents() {
  byId('addLineBtn').addEventListener('click', () => {
    state.lines.push({ invoice_line_id: 0, sold_qty: 0, qty: 1, unit_price: 0, tax_rate: 0 });
    renderLines();
  });

  byId('partySelect').addEventListener('change', () => {
    filterCustomerInvoices();
    hydrateFromInvoice();
  });

  byId('invoiceSelect').addEventListener('change', () => {
    hydrateFromInvoice();
  });

  byId('saveDraftBtn').addEventListener('click', () => {
    saveDraftLocally();
    saveSalesReturn(true);
  });

  byId('submitBtn').addEventListener('click', () => {
    saveSalesReturn(false);
  });

  document.addEventListener('keydown', (event) => {
    const shortcut = event.ctrlKey || event.metaKey;
    if (!shortcut) return;
    if (event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveDraftLocally();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  state.editId = getEditId();
  byId('returnDateInput').value = todayString();

  bindEvents();

  try {
    await loadOptions();
    if (state.editId) {
      await loadEditSalesReturn();
    } else {
      restoreDraftLocally();
      if (!state.lines.length) {
        hydrateFromInvoice();
      }
    }

    if (!state.lines.length) {
      state.lines = [{ invoice_line_id: 0, sold_qty: 0, qty: 1, unit_price: 0, tax_rate: 0 }];
    }
    renderLines();
  } catch (error) {
    showMessage(error.message || 'Unable to initialize sales return form.', true);
  }

  if (window.lucide) window.lucide.createIcons();
});
