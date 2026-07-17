const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  parties: [],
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

function resolveItem(itemId) {
  return state.items.find((item) => Number(item.id) === Number(itemId));
}

function lineTemplate(line, index) {
  const selected = resolveItem(line.item_id);
  const options = state.items
    .map((item) => `<option value="${item.id}" ${Number(item.id) === Number(line.item_id) ? 'selected' : ''}>${item.name} | ${item.sku}</option>`)
    .join('');

  const qty = Number(line.qty || 0);
  const unitPrice = Number(line.unit_price || 0);
  const taxRate = Number(line.tax_rate || selected?.tax_rate || 0);
  const lineTotal = (qty * unitPrice) + ((qty * unitPrice) * (taxRate / 100));

  return `
    <tr>
      <td><select data-field="item_id" data-index="${index}"><option value="">Select item</option>${options}</select></td>
      <td><input data-field="qty" data-index="${index}" type="number" min="0.01" step="0.01" value="${qty || 1}" /></td>
      <td><input data-field="unit_price" data-index="${index}" type="number" min="0" step="0.01" value="${unitPrice}" /></td>
      <td><input data-field="tax_rate" data-index="${index}" type="number" min="0" step="0.01" value="${taxRate}" /></td>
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
  const discount = Number(byId('discountInput').value || 0);
  const shipping = Number(byId('shippingInput').value || 0);
  const total = subtotal + tax - discount + shipping;

  byId('subtotalValue').textContent = currency(subtotal);
  byId('taxValue').textContent = currency(tax);
  byId('discountValue').textContent = currency(discount);
  byId('shippingValue').textContent = currency(shipping);
  byId('grandTotalValue').textContent = currency(total);
}

function renderLines() {
  const body = byId('lineItemsBody');
  if (!state.lines.length) {
    body.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748b;">No line items added.</td></tr>';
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

      if (field === 'item_id') {
        line.item_id = Number(event.target.value || 0);
        const selected = resolveItem(line.item_id);
        if (selected) {
          line.unit_price = Number(selected.sales_price || 0);
          line.tax_rate = Number(selected.tax_rate || 0);
        }
      } else {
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

async function loadOptions() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const [partiesResponse, itemsResponse] = await Promise.all([
    fetch('/parties', { headers }),
    fetch('/api/items?page=1&page_size=2000', { headers }),
  ]);

  if (!partiesResponse.ok || !itemsResponse.ok) {
    throw new Error('Unable to load customers or items');
  }

  state.parties = await partiesResponse.json();
  const itemsPayload = await itemsResponse.json();
  state.items = itemsPayload.items || [];

  const customers = state.parties.filter((party) => {
    const type = String(party.party_type || '').toLowerCase();
    return type === 'customer' || type === 'both' || type.endsWith('.customer') || type.endsWith('.both');
  });

  byId('partySelect').innerHTML = customers.map((customer) => `<option value="${customer.id}">${customer.name}</option>`).join('');
}

function payloadFromForm() {
  return {
    party_id: Number(byId('partySelect').value),
    order_date: byId('orderDateInput').value,
    expected_delivery_date: byId('expectedDeliveryDateInput').value,
    sales_person: byId('salesPersonInput').value,
    discount_amount: Number(byId('discountInput').value || 0),
    shipping_amount: Number(byId('shippingInput').value || 0),
    terms_conditions: byId('termsInput').value,
    remarks: byId('remarksInput').value,
    status: byId('statusInput').value,
    lines: state.lines
      .filter((line) => Number(line.item_id) > 0 && Number(line.qty) > 0)
      .map((line) => ({
        item_id: Number(line.item_id),
        qty: Number(line.qty),
        unit_price: Number(line.unit_price || 0),
      })),
  };
}

async function saveSalesOrder(forceDraft = false) {
  const payload = payloadFromForm();
  if (forceDraft) payload.status = 'draft';

  if (!payload.party_id) {
    showMessage('Please select a customer.', true);
    return;
  }
  if (!payload.order_date || !payload.expected_delivery_date) {
    showMessage('Please provide order and expected delivery dates.', true);
    return;
  }
  if (!payload.lines.length) {
    showMessage('Please add at least one line item.', true);
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
  };

  const response = await fetch(state.editId ? `/api/sales-orders/${state.editId}` : '/api/sales-orders', {
    method: state.editId ? 'PUT' : 'POST',
    headers,
    body: JSON.stringify(state.editId ? { ...payload, updated_by: 'system' } : { ...payload, created_by: 'system' }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    showMessage(error.detail || 'Unable to save sales order.', true);
    return;
  }

  showMessage('Sales order saved successfully. Redirecting to list...');
  setTimeout(() => {
    window.location.href = '/sales-orders-list';
  }, 600);
}

function saveDraftLocally() {
  const payload = payloadFromForm();
  localStorage.setItem('sales-order-form-draft', JSON.stringify(payload));
  showMessage('Draft saved locally.');
}

function restoreDraftLocally() {
  if (state.editId) return;
  const raw = localStorage.getItem('sales-order-form-draft');
  if (!raw) return;

  try {
    const draft = JSON.parse(raw);
    if (draft.party_id) byId('partySelect').value = String(draft.party_id);
    if (draft.order_date) byId('orderDateInput').value = draft.order_date;
    if (draft.expected_delivery_date) byId('expectedDeliveryDateInput').value = draft.expected_delivery_date;
    if (draft.sales_person) byId('salesPersonInput').value = draft.sales_person;
    if (draft.discount_amount != null) byId('discountInput').value = draft.discount_amount;
    if (draft.shipping_amount != null) byId('shippingInput').value = draft.shipping_amount;
    if (draft.terms_conditions) byId('termsInput').value = draft.terms_conditions;
    if (draft.remarks) byId('remarksInput').value = draft.remarks;
    if (draft.status) byId('statusInput').value = draft.status;
    if (Array.isArray(draft.lines) && draft.lines.length) {
      state.lines = draft.lines.map((line) => ({
        item_id: Number(line.item_id || 0),
        qty: Number(line.qty || 1),
        unit_price: Number(line.unit_price || 0),
        tax_rate: Number(line.tax_rate || 0),
      }));
    }
  } catch (error) {
    console.error(error);
  }
}

async function loadEditSalesOrder() {
  if (!state.editId) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-orders/${state.editId}`, { headers });
  if (!response.ok) throw new Error('Unable to load sales order details');

  const salesOrder = await response.json();
  byId('pageTitle').textContent = `Edit ${salesOrder.order_number}`;

  byId('partySelect').value = String(salesOrder.party_id);
  byId('orderDateInput').value = salesOrder.order_date;
  byId('expectedDeliveryDateInput').value = salesOrder.expected_delivery_date;
  byId('salesPersonInput').value = salesOrder.sales_person || '';
  byId('statusInput').value = salesOrder.status;
  byId('discountInput').value = Number(salesOrder.discount_amount || 0);
  byId('shippingInput').value = Number(salesOrder.shipping_amount || 0);
  byId('termsInput').value = salesOrder.terms_conditions || '';
  byId('remarksInput').value = salesOrder.remarks || '';

  state.lines = (salesOrder.lines || []).map((line) => ({
    item_id: Number(line.item_id || 0),
    qty: Number(line.qty || 1),
    unit_price: Number(line.unit_price || 0),
    tax_rate: Number(line.tax_rate || 0),
  }));
}

function bindEvents() {
  byId('addLineBtn').addEventListener('click', () => {
    state.lines.push({ item_id: 0, qty: 1, unit_price: 0, tax_rate: 0 });
    renderLines();
  });

  byId('discountInput').addEventListener('input', updateTotals);
  byId('shippingInput').addEventListener('input', updateTotals);

  byId('saveDraftBtn').addEventListener('click', () => {
    saveDraftLocally();
    saveSalesOrder(true);
  });

  byId('submitBtn').addEventListener('click', () => {
    saveSalesOrder(false);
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
  byId('orderDateInput').value = todayString();
  byId('expectedDeliveryDateInput').value = todayString();

  bindEvents();

  try {
    await loadOptions();
    if (state.editId) {
      await loadEditSalesOrder();
    } else {
      restoreDraftLocally();
    }

    if (!state.lines.length) {
      state.lines = [{ item_id: 0, qty: 1, unit_price: 0, tax_rate: 0 }];
    }
    renderLines();
  } catch (error) {
    showMessage(error.message || 'Unable to initialize sales order form.', true);
  }

  if (window.lucide) window.lucide.createIcons();
});
