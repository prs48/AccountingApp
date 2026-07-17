const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  parties: [],
  purchaseBills: [],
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

function billById(billId) {
  return state.purchaseBills.find((bill) => Number(bill.id) === Number(billId));
}

function itemName(itemId) {
  const item = state.items.find((entry) => Number(entry.id) === Number(itemId));
  return item ? `${item.name} (${item.sku})` : `Item #${itemId}`;
}

function selectedBill() {
  const id = Number(byId('billSelect').value || 0);
  return billById(id);
}

function lineTemplate(line, index) {
  const bill = selectedBill();
  const billLines = bill?.lines || [];
  const options = billLines.map((billLine) => {
    const label = `${itemName(billLine.item_id)} | Billed ${Number(billLine.qty)}`;
    return `<option value="${billLine.id}" ${Number(billLine.id) === Number(line.purchase_bill_line_id) ? 'selected' : ''}>${label}</option>`;
  }).join('');

  const selected = billLines.find((billLine) => Number(billLine.id) === Number(line.purchase_bill_line_id));
  const billedQty = Number(line.billed_qty || selected?.qty || 0);
  const qty = Number(line.qty || 0);
  const unitPrice = Number(line.unit_price || selected?.unit_price || 0);
  const taxRate = Number(line.tax_rate || selected?.tax_rate || 0);
  const lineTotal = (qty * unitPrice) + ((qty * unitPrice) * (taxRate / 100));

  return `
    <tr>
      <td><select data-field="purchase_bill_line_id" data-index="${index}"><option value="">Select bill line</option>${options}</select></td>
      <td><input data-field="billed_qty" data-index="${index}" type="number" value="${billedQty}" disabled /></td>
      <td><input data-field="qty" data-index="${index}" type="number" min="0.01" step="0.01" max="${billedQty || ''}" value="${qty || 1}" /></td>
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
  byId('returnValue').textContent = currency(total);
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

      if (field === 'purchase_bill_line_id') {
        line.purchase_bill_line_id = Number(event.target.value || 0);
        const selected = selectedBill()?.lines?.find((billLine) => Number(billLine.id) === line.purchase_bill_line_id);
        if (selected) {
          line.billed_qty = Number(selected.qty || 0);
          line.qty = Math.min(Number(line.qty || 1), line.billed_qty || 1);
          line.unit_price = Number(selected.unit_price || 0);
          line.tax_rate = Number(selected.tax_rate || 0);
        }
      } else if (field === 'qty') {
        const maxQty = Number(line.billed_qty || 0);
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

function filterSupplierBills() {
  const partyId = Number(byId('partySelect').value || 0);
  const bills = state.purchaseBills.filter((bill) => Number(bill.party_id) === partyId);
  byId('billSelect').innerHTML = bills
    .map((bill) => `<option value="${bill.id}">PB-${String(bill.id).padStart(4, '0')}</option>`)
    .join('');
}

function hydrateFromBill() {
  const bill = selectedBill();
  if (!bill) {
    state.lines = [];
    renderLines();
    return;
  }

  state.lines = (bill.lines || []).map((line) => ({
    purchase_bill_line_id: Number(line.id || 0),
    billed_qty: Number(line.qty || 0),
    qty: Number(line.qty || 0),
    unit_price: Number(line.unit_price || 0),
    tax_rate: Number(line.tax_rate || 0),
  }));

  if (!state.lines.length) {
    state.lines = [{ purchase_bill_line_id: 0, billed_qty: 0, qty: 1, unit_price: 0, tax_rate: 0 }];
  }

  renderLines();
}

async function loadOptions() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const [partiesResponse, billsResponse, itemsResponse] = await Promise.all([
    fetch('/parties', { headers }),
    fetch('/api/purchase-bills', { headers }),
    fetch('/api/items?page=1&page_size=2000', { headers }),
  ]);

  if (!partiesResponse.ok || !billsResponse.ok || !itemsResponse.ok) {
    throw new Error('Unable to load suppliers, purchase bills, or items');
  }

  state.parties = await partiesResponse.json();
  state.purchaseBills = await billsResponse.json();
  const itemsPayload = await itemsResponse.json();
  state.items = itemsPayload.items || [];

  const suppliers = state.parties.filter((party) => {
    const type = String(party.party_type || '').toLowerCase();
    return type === 'supplier' || type === 'both' || type.endsWith('.supplier') || type.endsWith('.both');
  });

  byId('partySelect').innerHTML = suppliers.map((supplier) => `<option value="${supplier.id}">${supplier.name}</option>`).join('');
  filterSupplierBills();
}

function payloadFromForm() {
  return {
    party_id: Number(byId('partySelect').value),
    purchase_bill_id: Number(byId('billSelect').value),
    return_date: byId('returnDateInput').value,
    reason: byId('reasonInput').value,
    remarks: byId('remarksInput').value,
    status: byId('statusInput').value,
    lines: state.lines
      .filter((line) => Number(line.purchase_bill_line_id) > 0 && Number(line.qty) > 0)
      .map((line) => ({
        purchase_bill_line_id: Number(line.purchase_bill_line_id),
        qty: Number(line.qty),
      })),
  };
}

async function savePurchaseReturn(forceDraft = false) {
  const payload = payloadFromForm();
  if (forceDraft) payload.status = 'pending';

  if (!payload.party_id) {
    showMessage('Please select a supplier.', true);
    return;
  }
  if (!payload.purchase_bill_id) {
    showMessage('Please select an original purchase bill.', true);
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

  const response = await fetch(state.editId ? `/api/purchase-returns/${state.editId}` : '/api/purchase-returns', {
    method: state.editId ? 'PUT' : 'POST',
    headers,
    body: JSON.stringify(state.editId ? { ...payload, updated_by: 'system' } : { ...payload, created_by: 'system' }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    showMessage(error.detail || 'Unable to save purchase return.', true);
    return;
  }

  showMessage('Purchase return saved successfully. Redirecting to list...');
  setTimeout(() => {
    window.location.href = '/purchase-returns-list';
  }, 600);
}

function saveDraftLocally() {
  const payload = payloadFromForm();
  localStorage.setItem('purchase-return-form-draft', JSON.stringify(payload));
  showMessage('Draft saved locally.');
}

function restoreDraftLocally() {
  if (state.editId) return;
  const raw = localStorage.getItem('purchase-return-form-draft');
  if (!raw) return;

  try {
    const draft = JSON.parse(raw);
    if (draft.party_id) byId('partySelect').value = String(draft.party_id);
    filterSupplierBills();
    if (draft.purchase_bill_id) byId('billSelect').value = String(draft.purchase_bill_id);
    if (draft.return_date) byId('returnDateInput').value = draft.return_date;
    if (draft.reason) byId('reasonInput').value = draft.reason;
    if (draft.remarks) byId('remarksInput').value = draft.remarks;
    if (draft.status) byId('statusInput').value = draft.status;
    if (Array.isArray(draft.lines) && draft.lines.length) {
      const bill = selectedBill();
      state.lines = draft.lines.map((line) => {
        const billLine = bill?.lines?.find((entry) => Number(entry.id) === Number(line.purchase_bill_line_id));
        return {
          purchase_bill_line_id: Number(line.purchase_bill_line_id || 0),
          billed_qty: Number(billLine?.qty || 0),
          qty: Number(line.qty || 1),
          unit_price: Number(billLine?.unit_price || 0),
          tax_rate: Number(billLine?.tax_rate || 0),
        };
      });
    }
  } catch (error) {
    console.error(error);
  }
}

async function loadEditPurchaseReturn() {
  if (!state.editId) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/purchase-returns/${state.editId}`, { headers });
  if (!response.ok) throw new Error('Unable to load purchase return details');

  const entry = await response.json();
  byId('pageTitle').textContent = `Edit ${entry.return_number}`;

  byId('partySelect').value = String(entry.party_id);
  filterSupplierBills();
  byId('billSelect').value = String(entry.purchase_bill_id);
  byId('returnDateInput').value = entry.return_date;
  byId('reasonInput').value = entry.reason || '';
  byId('remarksInput').value = entry.remarks || '';
  byId('statusInput').value = entry.status || 'pending';

  const bill = selectedBill();
  state.lines = (entry.lines || []).map((line) => {
    const billLine = bill?.lines?.find((entryLine) => Number(entryLine.id) === Number(line.purchase_bill_line_id));
    return {
      purchase_bill_line_id: Number(line.purchase_bill_line_id || 0),
      billed_qty: Number(line.purchased_qty || billLine?.qty || 0),
      qty: Number(line.qty || 0),
      unit_price: Number(line.unit_price || billLine?.unit_price || 0),
      tax_rate: Number(line.tax_rate || billLine?.tax_rate || 0),
    };
  });
}

function bindEvents() {
  byId('addLineBtn').addEventListener('click', () => {
    state.lines.push({ purchase_bill_line_id: 0, billed_qty: 0, qty: 1, unit_price: 0, tax_rate: 0 });
    renderLines();
  });

  byId('partySelect').addEventListener('change', () => {
    filterSupplierBills();
    hydrateFromBill();
  });

  byId('billSelect').addEventListener('change', () => {
    hydrateFromBill();
  });

  byId('saveDraftBtn').addEventListener('click', () => {
    saveDraftLocally();
    savePurchaseReturn(true);
  });

  byId('submitBtn').addEventListener('click', () => {
    savePurchaseReturn(false);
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
      await loadEditPurchaseReturn();
    } else {
      restoreDraftLocally();
      if (!state.lines.length) {
        hydrateFromBill();
      }
    }

    if (!state.lines.length) {
      state.lines = [{ purchase_bill_line_id: 0, billed_qty: 0, qty: 1, unit_price: 0, tax_rate: 0 }];
    }
    renderLines();
  } catch (error) {
    showMessage(error.message || 'Unable to initialize purchase return form.', true);
  }

  if (window.lucide) window.lucide.createIcons();
});
