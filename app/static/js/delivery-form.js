const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  parties: [],
  salesOrders: [],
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

function selectedSalesOrder() {
  const id = Number(byId('salesOrderSelect').value || 0);
  return state.salesOrders.find((order) => Number(order.id) === id);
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
  const total = subtotal + tax;

  byId('subtotalValue').textContent = currency(subtotal);
  byId('taxValue').textContent = currency(tax);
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

function filterCustomerOrders() {
  const partyId = Number(byId('partySelect').value || 0);
  const orders = state.salesOrders.filter((order) => Number(order.party_id) === partyId);
  byId('salesOrderSelect').innerHTML = orders.map((order) => `<option value="${order.id}">${order.order_number}</option>`).join('');
}

async function loadSalesOrderDetail(orderId) {
  if (!orderId) return null;
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/sales-orders/${orderId}`, { headers });
  if (!response.ok) return null;
  return response.json();
}

async function hydrateFromSalesOrder() {
  const orderId = Number(byId('salesOrderSelect').value || 0);
  const order = await loadSalesOrderDetail(orderId);
  if (!order) return;

  if (!byId('deliveryAddressInput').value) {
    const customer = state.parties.find((party) => Number(party.id) === Number(order.party_id));
    byId('deliveryAddressInput').value = customer?.shipping_address || customer?.billing_address || '';
  }

  state.lines = (order.lines || []).map((line) => ({
    item_id: Number(line.item_id || 0),
    sales_order_line_id: Number(line.id || 0),
    qty: Number(line.qty || 1),
    unit_price: Number(line.unit_price || 0),
    tax_rate: Number(line.tax_rate || 0),
  }));

  if (!state.lines.length) {
    state.lines = [{ item_id: 0, sales_order_line_id: null, qty: 1, unit_price: 0, tax_rate: 0 }];
  }
  renderLines();
}

async function loadOptions() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const [partiesResponse, itemsResponse, salesOrdersResponse] = await Promise.all([
    fetch('/parties', { headers }),
    fetch('/api/items?page=1&page_size=2000', { headers }),
    fetch('/api/sales-orders?page=1&page_size=2000', { headers }),
  ]);

  if (!partiesResponse.ok || !itemsResponse.ok || !salesOrdersResponse.ok) {
    throw new Error('Unable to load customers, items, or sales orders');
  }

  state.parties = await partiesResponse.json();
  const itemsPayload = await itemsResponse.json();
  state.items = itemsPayload.items || [];
  const salesOrdersPayload = await salesOrdersResponse.json();
  state.salesOrders = salesOrdersPayload.items || [];

  const customers = state.parties.filter((party) => {
    const type = String(party.party_type || '').toLowerCase();
    return type === 'customer' || type === 'both' || type.endsWith('.customer') || type.endsWith('.both');
  });

  byId('partySelect').innerHTML = customers.map((customer) => `<option value="${customer.id}">${customer.name}</option>`).join('');
  filterCustomerOrders();
}

function payloadFromForm() {
  return {
    party_id: Number(byId('partySelect').value),
    sales_order_id: Number(byId('salesOrderSelect').value),
    dispatch_date: byId('dispatchDateInput').value,
    expected_delivery_date: byId('expectedDeliveryDateInput').value,
    delivered_date: byId('deliveredDateInput').value || null,
    delivery_address: byId('deliveryAddressInput').value,
    carrier: byId('carrierInput').value,
    vehicle_number: byId('vehicleNumberInput').value,
    tracking_number: byId('trackingNumberInput').value,
    remarks: byId('remarksInput').value,
    status: byId('statusInput').value,
    lines: state.lines
      .filter((line) => Number(line.item_id) > 0 && Number(line.qty) > 0)
      .map((line) => ({
        item_id: Number(line.item_id),
        sales_order_line_id: line.sales_order_line_id ? Number(line.sales_order_line_id) : null,
        qty: Number(line.qty),
        unit_price: Number(line.unit_price || 0),
      })),
  };
}

async function saveDelivery(forceDraft = false) {
  const payload = payloadFromForm();
  if (forceDraft) payload.status = 'draft';

  if (!payload.party_id) {
    showMessage('Please select a customer.', true);
    return;
  }
  if (!payload.sales_order_id) {
    showMessage('Please select a sales order.', true);
    return;
  }
  if (!payload.dispatch_date || !payload.expected_delivery_date) {
    showMessage('Please provide dispatch and expected delivery dates.', true);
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

  const response = await fetch(state.editId ? `/api/deliveries/${state.editId}` : '/api/deliveries', {
    method: state.editId ? 'PUT' : 'POST',
    headers,
    body: JSON.stringify(state.editId ? { ...payload, updated_by: 'system' } : { ...payload, created_by: 'system' }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    showMessage(error.detail || 'Unable to save delivery note.', true);
    return;
  }

  showMessage('Delivery note saved successfully. Redirecting to list...');
  setTimeout(() => {
    window.location.href = '/deliveries-list';
  }, 600);
}

function saveDraftLocally() {
  const payload = payloadFromForm();
  localStorage.setItem('delivery-form-draft', JSON.stringify(payload));
  showMessage('Draft saved locally.');
}

function restoreDraftLocally() {
  if (state.editId) return;
  const raw = localStorage.getItem('delivery-form-draft');
  if (!raw) return;

  try {
    const draft = JSON.parse(raw);
    if (draft.party_id) byId('partySelect').value = String(draft.party_id);
    filterCustomerOrders();
    if (draft.sales_order_id) byId('salesOrderSelect').value = String(draft.sales_order_id);
    if (draft.dispatch_date) byId('dispatchDateInput').value = draft.dispatch_date;
    if (draft.expected_delivery_date) byId('expectedDeliveryDateInput').value = draft.expected_delivery_date;
    if (draft.delivered_date) byId('deliveredDateInput').value = draft.delivered_date;
    if (draft.delivery_address) byId('deliveryAddressInput').value = draft.delivery_address;
    if (draft.carrier) byId('carrierInput').value = draft.carrier;
    if (draft.vehicle_number) byId('vehicleNumberInput').value = draft.vehicle_number;
    if (draft.tracking_number) byId('trackingNumberInput').value = draft.tracking_number;
    if (draft.remarks) byId('remarksInput').value = draft.remarks;
    if (draft.status) byId('statusInput').value = draft.status;
    if (Array.isArray(draft.lines) && draft.lines.length) {
      state.lines = draft.lines.map((line) => ({
        item_id: Number(line.item_id || 0),
        sales_order_line_id: line.sales_order_line_id ? Number(line.sales_order_line_id) : null,
        qty: Number(line.qty || 1),
        unit_price: Number(line.unit_price || 0),
        tax_rate: Number(line.tax_rate || 0),
      }));
    }
  } catch (error) {
    console.error(error);
  }
}

async function loadEditDelivery() {
  if (!state.editId) return;

  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`/api/deliveries/${state.editId}`, { headers });
  if (!response.ok) throw new Error('Unable to load delivery details');

  const delivery = await response.json();
  byId('pageTitle').textContent = `Edit ${delivery.delivery_number}`;

  byId('partySelect').value = String(delivery.party_id);
  filterCustomerOrders();
  byId('salesOrderSelect').value = String(delivery.sales_order_id);
  byId('dispatchDateInput').value = delivery.dispatch_date;
  byId('expectedDeliveryDateInput').value = delivery.expected_delivery_date;
  byId('deliveredDateInput').value = delivery.delivered_date || '';
  byId('deliveryAddressInput').value = delivery.delivery_address || '';
  byId('carrierInput').value = delivery.carrier || '';
  byId('vehicleNumberInput').value = delivery.vehicle_number || '';
  byId('trackingNumberInput').value = delivery.tracking_number || '';
  byId('remarksInput').value = delivery.remarks || '';
  byId('statusInput').value = delivery.delivery_status;

  state.lines = (delivery.lines || []).map((line) => ({
    item_id: Number(line.item_id || 0),
    sales_order_line_id: line.sales_order_line_id ? Number(line.sales_order_line_id) : null,
    qty: Number(line.qty || 1),
    unit_price: Number(line.unit_price || 0),
    tax_rate: Number(line.tax_rate || 0),
  }));
}

function bindEvents() {
  byId('addLineBtn').addEventListener('click', () => {
    state.lines.push({ item_id: 0, sales_order_line_id: null, qty: 1, unit_price: 0, tax_rate: 0 });
    renderLines();
  });

  byId('partySelect').addEventListener('change', async () => {
    filterCustomerOrders();
    await hydrateFromSalesOrder();
  });

  byId('salesOrderSelect').addEventListener('change', async () => {
    await hydrateFromSalesOrder();
  });

  byId('saveDraftBtn').addEventListener('click', () => {
    saveDraftLocally();
    saveDelivery(true);
  });

  byId('submitBtn').addEventListener('click', () => {
    saveDelivery(false);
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
  byId('dispatchDateInput').value = todayString();
  byId('expectedDeliveryDateInput').value = todayString();

  bindEvents();

  try {
    await loadOptions();
    if (state.editId) {
      await loadEditDelivery();
    } else {
      restoreDraftLocally();
      if (!state.lines.length) {
        await hydrateFromSalesOrder();
      }
    }

    if (!state.lines.length) {
      state.lines = [{ item_id: 0, sales_order_line_id: null, qty: 1, unit_price: 0, tax_rate: 0 }];
    }
    renderLines();
  } catch (error) {
    showMessage(error.message || 'Unable to initialize delivery form.', true);
  }

  if (window.lucide) window.lucide.createIcons();
});
