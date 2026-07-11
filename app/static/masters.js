const byId = (id) => document.getElementById(id);

const state = {
  token: "",
  user: null,
  parties: [],
  items: [],
  invoices: [],
  orders: [],
  deliveries: [],
  payments: [],
  purchaseBills: [],
  invoiceDraftLines: [],
  editInvoiceDraftLines: [],
  orderDraftLines: [],
  editOrderDraftLines: [],
  receiptDraftAllocations: [],
  supplierDraftAllocations: [],
  invoicePage: 1,
  orderPage: 1,
  pageSize: 8,
  selectedInvoiceId: null,
  selectedOrderId: null,
};

const ACTIONS = {
  party: ["add", "edit", "delete"],
  item: ["add", "edit", "delete"],
  invoice: ["create", "edit", "delete", "list"],
  order: ["create", "edit", "delete", "list"],
  delivery: ["create", "list", "delete"],
  payment: ["receipt", "supplier-payment", "list"],
};

function setStatus(message, isError = false) {
  const box = byId("statusBox");
  box.textContent = message;
  box.classList.toggle("error", isError);
}

function loadSession() {
  const token = sessionStorage.getItem("auth_token") || "";
  const userRaw = sessionStorage.getItem("auth_user");
  let user = null;
  if (userRaw) {
    user = JSON.parse(userRaw);
  }
  if (!token) {
    window.location.href = "/login";
    throw new Error("Session required");
  }
  state.token = token;
  state.user = user;
}

function updateAuthBadge() {
  const badge = byId("authBadge");
  if (!state.user) {
    badge.textContent = "Authenticated";
    return;
  }
  badge.textContent = `${state.user.full_name} (${state.user.role})`;
}

function logout() {
  sessionStorage.removeItem("auth_token");
  sessionStorage.removeItem("auth_user");
  window.location.href = "/login";
}

function headers(withJson = false) {
  const base = { Authorization: `Bearer ${state.token}` };
  if (withJson) {
    base["Content-Type"] = "application/json";
  }
  return base;
}

async function request(method, path, body = null) {
  const opts = { method, headers: headers(body !== null) };
  if (body !== null) {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  if (!res.ok) {
    if (res.status === 401) {
      logout();
      return null;
    }
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Request failed: ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

function formatMoney(value) {
  const n = Number(value || 0);
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderDeleteTable(tableId, columns, rows, onDelete, actionLabel = "Delete") {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = columns.map((c) => `<th>${c}</th>`).join("");
  const body = rows
    .map(
      (r) =>
        `<tr>
          ${columns.slice(0, -1).map((c) => `<td>${r[c] ?? ""}</td>`).join("")}
          <td><button class="btn alt row-delete" data-id="${r.id}">${actionLabel}</button></td>
        </tr>`
    )
    .join("");
  table.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  table.querySelectorAll(".row-delete").forEach((btn) => {
    btn.addEventListener("click", () => onDelete(Number(btn.dataset.id)));
  });
}

function renderSelectableTable(tableId, columns, rows, onSelect) {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = columns.map((c) => `<th>${c}</th>`).join("");
  const body = rows
    .map((r) => `<tr class="click-row" data-id="${r.id}">${columns.map((c) => `<td>${r[c] ?? ""}</td>`).join("")}</tr>`)
    .join("");
  table.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  table.querySelectorAll(".click-row").forEach((row) => {
    row.addEventListener("click", () => onSelect(Number(row.dataset.id)));
  });
}

function renderSummary(targetId, kv) {
  const root = byId(targetId);
  if (!root) {
    return;
  }
  root.innerHTML = "";
  Object.entries(kv).forEach(([k, v]) => {
    const card = document.createElement("div");
    card.className = "summary-card";
    card.innerHTML = `<div class="k">${k}</div><div class="v">${v}</div>`;
    root.appendChild(card);
  });
}

function renderDraftLines(tableId, lines, kind) {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = "<th>Item</th><th>Qty</th><th>Unit Price</th><th>Line Total</th><th>Action</th>";
  const body = lines
    .map(
      (line, idx) =>
        `<tr>
          <td>${line.item_label}</td>
          <td>${line.qty}</td>
          <td>${line.unit_price}</td>
          <td>${line.line_total ?? "0.00"}</td>
          <td><button class="btn alt row-delete" data-index="${idx}" data-kind="${kind}">Remove</button></td>
        </tr>`
    )
    .join("");
  table.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  table.querySelectorAll("button[data-kind]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.index);
      if (btn.dataset.kind === "invoice") {
        removeInvoiceLine(idx);
      } else if (btn.dataset.kind === "edit-invoice") {
        removeEditInvoiceLine(idx);
      } else if (btn.dataset.kind === "order") {
        removeOrderLine(idx);
      } else {
        removeEditOrderLine(idx);
      }
    });
  });
}

function renderAllocationsTable(tableId, rows, kind) {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = "<th>Document</th><th>Outstanding</th><th>Allocated</th><th>Action</th>";
  const body = rows
    .map(
      (row, idx) =>
        `<tr>
          <td>${row.label}</td>
          <td>${formatMoney(row.outstanding)}</td>
          <td>${formatMoney(row.allocated_amount)}</td>
          <td><button class="btn alt row-delete" data-idx="${idx}" data-kind="${kind}">Remove</button></td>
        </tr>`
    )
    .join("");
  table.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  table.querySelectorAll("button[data-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      if (btn.dataset.kind === "receipt") {
        state.receiptDraftAllocations.splice(idx, 1);
        updateReceiptSummary();
        renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
      } else {
        state.supplierDraftAllocations.splice(idx, 1);
        updateSupplierSummary();
        renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
      }
    });
  });
}

function setActionOptions(module) {
  const select = byId("actionSelect");
  select.innerHTML = ACTIONS[module].map((v) => `<option value="${v}">${v}</option>`).join("");
}

function openSelectedView() {
  const module = byId("moduleSelect").value;
  const action = byId("actionSelect").value;
  document.querySelectorAll(".action-view").forEach((el) => el.classList.remove("is-active"));
  const target = byId(`view-${module}-${action}`);
  if (target) {
    target.classList.add("is-active");
  }
  if (module === "invoice") {
    execute(loadInvoices, "Invoices refreshed.");
  }
  if (module === "order") {
    execute(loadOrders, "Sales orders refreshed.");
  }
  if (module === "delivery") {
    execute(loadDeliveries, "Deliveries refreshed.");
  }
  if (module === "payment") {
    execute(loadPaymentsAndBills, "Payments data refreshed.");
  }
}

function fillPartySelect(selectId, filterType = "all") {
  let data = state.parties;
  if (filterType === "customer") {
    data = state.parties.filter((p) => p.party_type === "customer" || p.party_type === "both");
  }
  if (filterType === "supplier") {
    data = state.parties.filter((p) => p.party_type === "supplier" || p.party_type === "both");
  }
  const el = byId(selectId);
  if (!el) {
    return;
  }
  el.innerHTML = data.map((p) => `<option value="${p.id}">${p.name} (${p.party_type})</option>`).join("");
}

function fillItemSelect(selectId) {
  const el = byId(selectId);
  if (!el) {
    return;
  }
  el.innerHTML = state.items.map((i) => `<option value="${i.id}">${i.sku} - ${i.name}</option>`).join("");
}

function computeDraftTotals(lines) {
  let subtotal = 0;
  let taxTotal = 0;
  lines.forEach((line) => {
    const item = state.items.find((x) => x.id === line.item_id);
    const taxRate = Number(item?.tax_rate || 0);
    const net = Number(line.qty || 0) * Number(line.unit_price || 0);
    const tax = net * (taxRate / 100);
    subtotal += net;
    taxTotal += tax;
  });
  return {
    subtotal: Number(subtotal.toFixed(2)),
    tax_total: Number(taxTotal.toFixed(2)),
    grand_total: Number((subtotal + taxTotal).toFixed(2)),
  };
}

function previewInvoiceLines() {
  if (state.invoiceDraftLines.length) {
    return state.invoiceDraftLines;
  }
  const itemId = Number(byId("invoiceItemId").value || 0);
  const qty = Number(byId("invoiceQty").value || 0);
  const unitPrice = Number(byId("invoiceUnitPrice").value || 0);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    return [];
  }
  const item = state.items.find((i) => i.id === itemId);
  return [{ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) }];
}

function previewEditInvoiceLines() {
  if (state.editInvoiceDraftLines.length) {
    return state.editInvoiceDraftLines;
  }
  const itemId = Number(byId("editInvoiceItemId")?.value || 0);
  const qty = Number(byId("editInvoiceQty")?.value || 0);
  const unitPrice = Number(byId("editInvoiceUnitPrice")?.value || 0);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    return [];
  }
  const item = state.items.find((i) => i.id === itemId);
  return [{ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) }];
}

function previewOrderLines() {
  if (state.orderDraftLines.length) {
    return state.orderDraftLines;
  }
  const itemId = Number(byId("orderItemId").value || 0);
  const qty = Number(byId("orderQty").value || 0);
  const unitPrice = Number(byId("orderUnitPrice").value || 0);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    return [];
  }
  const item = state.items.find((i) => i.id === itemId);
  return [{ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) }];
}

function previewEditOrderLines() {
  if (state.editOrderDraftLines.length) {
    return state.editOrderDraftLines;
  }
  const itemId = Number(byId("editOrderItemId")?.value || 0);
  const qty = Number(byId("editOrderQty")?.value || 0);
  const unitPrice = Number(byId("editOrderUnitPrice")?.value || 0);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    return [];
  }
  const item = state.items.find((i) => i.id === itemId);
  return [{ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) }];
}

function updateInvoiceDraftSummary() {
  const totals = computeDraftTotals(previewInvoiceLines());
  renderSummary("invoiceDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
}

function updateEditInvoiceDraftSummary() {
  const totals = computeDraftTotals(previewEditInvoiceLines());
  renderSummary("editInvoiceDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
}

function updateOrderDraftSummary() {
  const totals = computeDraftTotals(previewOrderLines());
  renderSummary("orderDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
}

function updateEditOrderDraftSummary() {
  const totals = computeDraftTotals(previewEditOrderLines());
  renderSummary("editOrderDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
}

async function loadParties() {
  state.parties = await request("GET", "/parties");
  renderDeleteTable("partiesTable", ["id", "name", "party_type", "tax_id", "Actions"], state.parties, deleteParty);
  renderDeleteTable("partiesDeleteTable", ["id", "name", "party_type", "tax_id", "Actions"], state.parties, deleteParty);
  fillPartySelect("editPartyId", "all");
  fillPartySelect("invoicePartyId", "customer");
  fillPartySelect("editInvoicePartyId", "customer");
  fillPartySelect("orderPartyId", "customer");
  fillPartySelect("editOrderPartyId", "customer");
  fillPartySelect("receiptPartyId", "customer");
  fillPartySelect("supplierPartyId", "supplier");
  loadSelectedPartyForEdit();
  refreshReceiptInvoiceOptions();
  refreshSupplierBillOptions();
}

async function createParty() {
  const name = byId("partyName").value.trim();
  if (!name) {
    throw new Error("Party name is required");
  }
  await request("POST", "/parties", {
    name,
    party_type: byId("partyType").value,
    tax_id: byId("partyTaxId").value.trim() || null,
    payment_terms_days: Number(byId("partyTerms").value || 0),
    credit_limit: 0,
    opening_balance: 0,
  });
  byId("partyName").value = "";
  byId("partyTaxId").value = "";
  byId("partyTerms").value = "0";
  await loadParties();
}

function loadSelectedPartyForEdit() {
  const partyId = Number(byId("editPartyId")?.value || 0);
  const party = state.parties.find((p) => p.id === partyId);
  if (!party) {
    return;
  }
  byId("editPartyName").value = party.name;
  byId("editPartyType").value = party.party_type;
  byId("editPartyTaxId").value = party.tax_id || "";
  byId("editPartyTerms").value = party.payment_terms_days;
}

async function updateParty() {
  const partyId = Number(byId("editPartyId").value);
  if (!partyId || !byId("editPartyName").value.trim()) {
    throw new Error("Select a party and provide a name");
  }
  await request("PUT", `/parties/${partyId}`, {
    name: byId("editPartyName").value.trim(),
    party_type: byId("editPartyType").value,
    tax_id: byId("editPartyTaxId").value.trim() || null,
    payment_terms_days: Number(byId("editPartyTerms").value || 0),
    credit_limit: 0,
  });
  await loadParties();
}

async function deleteParty(id) {
  await request("DELETE", `/parties/${id}`);
  await loadParties();
  setStatus(`Party ${id} deleted.`);
}

async function loadItems() {
  state.items = await request("GET", "/items");
  renderDeleteTable("itemsTable", ["id", "sku", "name", "sales_price", "stock_qty", "Actions"], state.items, deleteItem);
  renderDeleteTable("itemsDeleteTable", ["id", "sku", "name", "sales_price", "stock_qty", "Actions"], state.items, deleteItem);
  ["editItemId", "invoiceItemId", "editInvoiceItemId", "orderItemId", "editOrderItemId"].forEach(fillItemSelect);
  loadSelectedItemForEdit();
  suggestUnitPrices();
}

async function createItem() {
  const sku = byId("itemSku").value.trim();
  const name = byId("itemName").value.trim();
  if (!sku || !name) {
    throw new Error("SKU and name are required");
  }
  await request("POST", "/items", {
    sku,
    name,
    sales_price: Number(byId("itemSales").value || 0),
    purchase_price: Number(byId("itemPurchase").value || 0),
    tax_rate: Number(byId("itemTax").value || 0),
    opening_stock_qty: Number(byId("itemOpening").value || 0),
    uom: "pcs",
    reorder_level: 0,
  });
  byId("itemSku").value = "";
  byId("itemName").value = "";
  byId("itemSales").value = "0";
  byId("itemPurchase").value = "0";
  byId("itemTax").value = "0";
  byId("itemOpening").value = "0";
  await loadItems();
}

function loadSelectedItemForEdit() {
  const itemId = Number(byId("editItemId")?.value || 0);
  const item = state.items.find((i) => i.id === itemId);
  if (!item) {
    return;
  }
  byId("editItemSku").value = item.sku;
  byId("editItemName").value = item.name;
  byId("editItemSales").value = item.sales_price;
  byId("editItemPurchase").value = item.purchase_price;
  byId("editItemTax").value = item.tax_rate;
}

async function updateItem() {
  const itemId = Number(byId("editItemId").value);
  if (!itemId || !byId("editItemSku").value.trim() || !byId("editItemName").value.trim()) {
    throw new Error("Select an item and provide SKU and name");
  }
  await request("PUT", `/items/${itemId}`, {
    sku: byId("editItemSku").value.trim(),
    name: byId("editItemName").value.trim(),
    sales_price: Number(byId("editItemSales").value || 0),
    purchase_price: Number(byId("editItemPurchase").value || 0),
    tax_rate: Number(byId("editItemTax").value || 0),
    uom: "pcs",
    reorder_level: 0,
  });
  await loadItems();
}

async function deleteItem(id) {
  await request("DELETE", `/items/${id}`);
  await loadItems();
  setStatus(`Item ${id} deleted.`);
}

function suggestUnitPrices() {
  const pairs = [
    ["invoiceItemId", "invoiceUnitPrice"],
    ["editInvoiceItemId", "editInvoiceUnitPrice"],
    ["orderItemId", "orderUnitPrice"],
    ["editOrderItemId", "editOrderUnitPrice"],
  ];
  pairs.forEach(([itemIdControl, priceControl]) => {
    const itemId = Number(byId(itemIdControl)?.value || 0);
    const item = state.items.find((x) => x.id === itemId);
    if (item && byId(priceControl)) {
      byId(priceControl).value = Number(item.sales_price || 0).toFixed(2);
    }
  });
}

function addInvoiceLine() {
  const itemId = Number(byId("invoiceItemId").value);
  const qty = Number(byId("invoiceQty").value);
  const unitPrice = Number(byId("invoiceUnitPrice").value);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    throw new Error("Invoice line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.invoiceDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  updateInvoiceDraftSummary();
}

function removeInvoiceLine(index) {
  state.invoiceDraftLines.splice(index, 1);
  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  updateInvoiceDraftSummary();
}

function clearInvoiceLines() {
  state.invoiceDraftLines = [];
  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  updateInvoiceDraftSummary();
}

function addEditInvoiceLine() {
  const itemId = Number(byId("editInvoiceItemId").value);
  const qty = Number(byId("editInvoiceQty").value);
  const unitPrice = Number(byId("editInvoiceUnitPrice").value);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    throw new Error("Invoice line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.editInvoiceDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

function removeEditInvoiceLine(index) {
  state.editInvoiceDraftLines.splice(index, 1);
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

function clearEditInvoiceLines() {
  state.editInvoiceDraftLines = [];
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

function addOrderLine() {
  const itemId = Number(byId("orderItemId").value);
  const qty = Number(byId("orderQty").value);
  const unitPrice = Number(byId("orderUnitPrice").value);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    throw new Error("Order line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.orderDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  updateOrderDraftSummary();
}

function removeOrderLine(index) {
  state.orderDraftLines.splice(index, 1);
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  updateOrderDraftSummary();
}

function clearOrderLines() {
  state.orderDraftLines = [];
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  updateOrderDraftSummary();
}

function addEditOrderLine() {
  const itemId = Number(byId("editOrderItemId").value);
  const qty = Number(byId("editOrderQty").value);
  const unitPrice = Number(byId("editOrderUnitPrice").value);
  if (!itemId || qty <= 0 || unitPrice < 0) {
    throw new Error("Order line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.editOrderDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

function removeEditOrderLine(index) {
  state.editOrderDraftLines.splice(index, 1);
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

function clearEditOrderLines() {
  state.editOrderDraftLines = [];
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

async function createInvoice() {
  const lines = state.invoiceDraftLines.length ? state.invoiceDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : [{ item_id: Number(byId("invoiceItemId").value), qty: Number(byId("invoiceQty").value), unit_price: Number(byId("invoiceUnitPrice").value) }];
  const inv = await request("POST", "/invoices", { party_id: Number(byId("invoicePartyId").value), invoice_date: byId("invoiceDate").value, lines });
  setStatus(`Invoice ${inv.id} created.`);
  clearInvoiceLines();
  await loadInvoices();
}

async function createOrder() {
  const lines = state.orderDraftLines.length ? state.orderDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : [{ item_id: Number(byId("orderItemId").value), qty: Number(byId("orderQty").value), unit_price: Number(byId("orderUnitPrice").value) }];
  const order = await request("POST", "/sales-orders", { party_id: Number(byId("orderPartyId").value), lines });
  setStatus(`Sales order ${order.id} created.`);
  clearOrderLines();
  await loadOrders();
}

async function loadInvoices() {
  state.invoices = await request("GET", "/invoices");
  fillInvoiceEditSelect();
  renderDeleteTable("invoicesDeleteTable", ["id", "party_id", "invoice_date", "status", "Actions"], state.invoices, cancelInvoice, "Cancel");
  renderInvoiceList();
  refreshReceiptInvoiceOptions();
}

function fillInvoiceEditSelect() {
  const el = byId("editInvoiceId");
  if (!el) {
    return;
  }
  el.innerHTML = state.invoices.map((x) => `<option value="${x.id}">#${x.id} | ${x.invoice_date} | ${x.status}</option>`).join("");
  loadSelectedInvoiceForEdit();
}

function loadSelectedInvoiceForEdit() {
  const id = Number(byId("editInvoiceId")?.value || 0);
  const inv = state.invoices.find((x) => x.id === id);
  if (!inv) {
    state.editInvoiceDraftLines = [];
    renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
    updateEditInvoiceDraftSummary();
    return;
  }
  byId("editInvoicePartyId").value = String(inv.party_id);
  byId("editInvoiceDate").value = inv.invoice_date;
  state.editInvoiceDraftLines = (inv.lines || []).map((l) => {
    const item = state.items.find((i) => i.id === l.item_id);
    return { item_id: l.item_id, qty: l.qty, unit_price: l.unit_price, item_label: item ? `${item.sku} - ${item.name}` : String(l.item_id), line_total: (Number(l.qty) * Number(l.unit_price)).toFixed(2) };
  });
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

async function updateInvoiceAction() {
  const id = Number(byId("editInvoiceId").value);
  const party_id = Number(byId("editInvoicePartyId").value);
  const invoice_date = byId("editInvoiceDate").value;
  const lines = state.editInvoiceDraftLines.length ? state.editInvoiceDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : previewEditInvoiceLines().map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price }));
  if (!id || !party_id || !invoice_date || !lines.length) {
    throw new Error("Invoice edit requires invoice, party, date and at least one line");
  }
  await request("PUT", `/invoices/${id}`, { party_id, invoice_date, lines });
  await loadInvoices();
}

async function cancelInvoice(id) {
  await request("POST", `/invoices/${id}/cancel`);
  await loadInvoices();
  setStatus(`Invoice ${id} canceled.`);
}

function renderInvoiceList() {
  const q = (byId("invoiceSearch")?.value || "").trim().toLowerCase();
  const filtered = state.invoices.filter((x) => !q || String(x.id).includes(q) || String(x.party_id).includes(q) || String(x.status).toLowerCase().includes(q));
  const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
  state.invoicePage = Math.min(state.invoicePage, totalPages);
  const start = (state.invoicePage - 1) * state.pageSize;
  const rows = filtered.slice(start, start + state.pageSize).map((x) => ({ id: x.id, party_id: x.party_id, invoice_date: x.invoice_date, status: x.status, grand_total: x.grand_total }));
  renderSelectableTable("invoicesTable", ["id", "party_id", "invoice_date", "status", "grand_total"], rows, showInvoiceDetail);
  byId("invoicePagerInfo").textContent = `Page ${state.invoicePage} / ${totalPages}`;
}

async function loadOrders() {
  state.orders = await request("GET", "/sales-orders");
  fillOrderEditSelect();
  fillDeliveryOrderSelect();
  renderDeleteTable("ordersDeleteTable", ["id", "party_id", "status", "grand_total", "Actions"], state.orders, cancelOrder, "Cancel");
  renderOrderList();
}

function fillOrderEditSelect() {
  const el = byId("editOrderId");
  if (!el) {
    return;
  }
  el.innerHTML = state.orders.map((x) => `<option value="${x.id}">#${x.id} | party ${x.party_id} | ${x.status}</option>`).join("");
  loadSelectedOrderForEdit();
}

function loadSelectedOrderForEdit() {
  const id = Number(byId("editOrderId")?.value || 0);
  const order = state.orders.find((x) => x.id === id);
  if (!order) {
    state.editOrderDraftLines = [];
    renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
    updateEditOrderDraftSummary();
    return;
  }
  byId("editOrderPartyId").value = String(order.party_id);
  state.editOrderDraftLines = (order.lines || []).map((l) => {
    const item = state.items.find((i) => i.id === l.item_id);
    return { item_id: l.item_id, qty: l.qty, unit_price: l.unit_price, item_label: item ? `${item.sku} - ${item.name}` : String(l.item_id), line_total: (Number(l.qty) * Number(l.unit_price)).toFixed(2) };
  });
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

async function updateOrderAction() {
  const id = Number(byId("editOrderId").value);
  const party_id = Number(byId("editOrderPartyId").value);
  const lines = state.editOrderDraftLines.length ? state.editOrderDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : previewEditOrderLines().map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price }));
  if (!id || !party_id || !lines.length) {
    throw new Error("Order edit requires order, party and lines");
  }
  await request("PUT", `/sales-orders/${id}`, { party_id, lines });
  await loadOrders();
}

async function cancelOrder(id) {
  await request("POST", `/sales-orders/${id}/cancel`);
  await loadOrders();
  setStatus(`Sales order ${id} canceled.`);
}

function renderOrderList() {
  const q = (byId("orderSearch")?.value || "").trim().toLowerCase();
  const filtered = state.orders.filter((x) => !q || String(x.id).includes(q) || String(x.party_id).includes(q) || String(x.status).toLowerCase().includes(q));
  const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
  state.orderPage = Math.min(state.orderPage, totalPages);
  const start = (state.orderPage - 1) * state.pageSize;
  const rows = filtered.slice(start, start + state.pageSize).map((x) => ({ id: x.id, party_id: x.party_id, status: x.status, grand_total: x.grand_total }));
  renderSelectableTable("ordersTable", ["id", "party_id", "status", "grand_total"], rows, showOrderDetail);
  byId("orderPagerInfo").textContent = `Page ${state.orderPage} / ${totalPages}`;
}

function formatInvoiceNumber(id) {
  return `#${id.toString().padStart(3, "0")}`;
}

function renderInvoiceDetail(row) {
  if (!row) {
    return `<div class="empty-state">Invoice not found.</div>`;
  }
  const party = state.parties.find((p) => p.id === row.party_id) || { name: `Party ${row.party_id}` };
  const lines = (row.lines || []).map((line, idx) => {
    const item = state.items.find((i) => i.id === line.item_id);
    const itemLabel = item ? `${item.sku} - ${item.name}` : `Item ${line.item_id}`;
    return `
      <tr>
        <td>${idx + 1}</td>
        <td>${itemLabel}</td>
        <td>${line.qty}</td>
        <td>${formatMoney(line.unit_price)}</td>
        <td>${line.tax_rate?.toFixed ? line.tax_rate.toFixed(2) : line.tax_rate}</td>
        <td>${formatMoney(line.line_total)}</td>
      </tr>`;
  }).join("");

  const subtotal = formatMoney(row.subtotal ?? row.grand_total ?? 0);
  const taxTotal = formatMoney(row.tax_total ?? 0);
  const grandTotal = formatMoney(row.grand_total ?? 0);

  return `
    <div class="invoice-preview">
      <div class="invoice-preview__top">
        <div>
          <div class="invoice-brand__label">Tax Invoice</div>
          <div class="invoice-brand__company">Victor Engineering Works</div>
          <div class="invoice-brand__address">Andhra Pradesh<br>GSTIN: 1234 5678 9012<br>Mobile: +91 99999 88888</div>
        </div>
        <div class="invoice-meta">
          <div><span>Invoice No.</span><strong>${formatInvoiceNumber(row.id)}</strong></div>
          <div><span>Invoice Date</span><strong>${row.invoice_date}</strong></div>
          <div><span>Due Date</span><strong>${row.due_date}</strong></div>
          <div><span>Status</span><strong>${row.status}</strong></div>
        </div>
      </div>

      <div class="invoice-address-grid">
        <div class="invoice-address-block">
          <div class="invoice-address-title">Bill To</div>
          <div class="invoice-address-value"><strong>${party.name}</strong><br>Address details not available in preview.</div>
        </div>
        <div class="invoice-address-block">
          <div class="invoice-address-title">Ship To</div>
          <div class="invoice-address-value"><strong>${party.name}</strong><br>Same as bill to</div>
        </div>
      </div>

      <div class="invoice-lines-table">
        <table>
          <thead>
            <tr>
              <th>S. No.</th>
              <th>Items</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Tax</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            ${lines || `<tr><td colspan="6" style="text-align:center;color:#5e738d">No lines available for this invoice.</td></tr>`}
          </tbody>
        </table>
      </div>

      <div class="invoice-summary-grid">
        <div class="invoice-summary-row"><span>Subtotal</span><strong>${subtotal}</strong></div>
        <div class="invoice-summary-row"><span>Tax Total</span><strong>${taxTotal}</strong></div>
        <div class="invoice-summary-row invoice-summary-row--total"><span>Grand Total</span><strong>${grandTotal}</strong></div>
      </div>

      <div class="invoice-footer">
        <div class="invoice-footer-note">
          Amount in words is not available in preview.<br>
          Bank details, terms and conditions, and authorized signature will appear on the final invoice.
        </div>
        <div class="invoice-footer-signature">
          Authorized Signature<br>Victor Engineering Works
        </div>
      </div>
    </div>`;
}

function showInvoiceDetail(id) {
  state.selectedInvoiceId = id;
  const row = state.invoices.find((x) => x.id === id);
  byId("invoiceDetail").innerHTML = renderInvoiceDetail(row);
}

function showOrderDetail(id) {
  state.selectedOrderId = id;
  const row = state.orders.find((x) => x.id === id);
  byId("orderDetail").textContent = row ? JSON.stringify(row, null, 2) : "Order not found.";
}

function fillDeliveryOrderSelect() {
  const el = byId("deliveryOrderId");
  if (!el) {
    return;
  }
  const openOrders = state.orders.filter((o) => String(o.status).toLowerCase() !== "canceled");
  el.innerHTML = openOrders.map((o) => `<option value="${o.id}">#${o.id} | party ${o.party_id} | ${o.status}</option>`).join("");
  renderDeliveryLinesForSelectedOrder();
}

function getDeliveredQtyMap(orderId) {
  const qtyMap = {};
  state.deliveries
    .filter((d) => d.sales_order_id === orderId && String(d.status).toLowerCase() === "posted")
    .forEach((d) => {
      (d.lines || []).forEach((l) => {
        qtyMap[l.sales_order_line_id] = Number(qtyMap[l.sales_order_line_id] || 0) + Number(l.qty || 0);
      });
    });
  return qtyMap;
}

function renderDeliveryLinesForSelectedOrder() {
  const table = byId("deliveryLinesTable");
  if (!table) {
    return;
  }
  const orderId = Number(byId("deliveryOrderId")?.value || 0);
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) {
    table.innerHTML = "<thead><tr><th>Info</th></tr></thead><tbody><tr><td>No sales order selected</td></tr></tbody>";
    return;
  }

  const deliveredMap = getDeliveredQtyMap(orderId);
  const head = "<th>Order Line</th><th>Item</th><th>Ordered Qty</th><th>Delivered Qty</th><th>Remaining Qty</th><th>Deliver Now</th>";
  const body = (order.lines || [])
    .map((l) => {
      const item = state.items.find((i) => i.id === l.item_id);
      const delivered = Number(deliveredMap[l.id] || 0);
      const remaining = Math.max(0, Number(l.qty) - delivered);
      return `<tr>
        <td>${l.id}</td>
        <td>${item ? `${item.sku} - ${item.name}` : l.item_id}</td>
        <td>${l.qty}</td>
        <td>${delivered.toFixed(2)}</td>
        <td>${remaining.toFixed(2)}</td>
        <td><input type="number" min="0" step="0.01" max="${remaining.toFixed(2)}" value="${remaining > 0 ? remaining.toFixed(2) : "0"}" data-line-id="${l.id}" data-max="${remaining.toFixed(2)}" class="delivery-qty-input" /></td>
      </tr>`;
    })
    .join("");

  table.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

async function loadDeliveries() {
  state.deliveries = await request("GET", "/deliveries");
  const rows = state.deliveries.map((d) => ({ id: d.id, sales_order_id: d.sales_order_id, party_id: d.party_id, delivery_date: d.delivery_date, status: d.status }));
  renderSelectableTable("deliveriesTable", ["id", "sales_order_id", "party_id", "delivery_date", "status"], rows, () => {});
  renderDeleteTable("deliveriesDeleteTable", ["id", "sales_order_id", "party_id", "delivery_date", "Actions"], rows, cancelDelivery, "Cancel");
  fillDeliveryOrderSelect();
}

async function createDelivery() {
  const sales_order_id = Number(byId("deliveryOrderId").value);
  const delivery_date = byId("deliveryDate").value;
  if (!sales_order_id || !delivery_date) {
    throw new Error("Select sales order and delivery date");
  }
  const lines = [];
  document.querySelectorAll(".delivery-qty-input").forEach((input) => {
    const qty = Number(input.value || 0);
    const max = Number(input.dataset.max || 0);
    if (qty > 0) {
      if (qty > max + 0.000001) {
        throw new Error(`Delivery qty exceeds remaining for line ${input.dataset.lineId}`);
      }
      lines.push({ order_line_id: Number(input.dataset.lineId), qty });
    }
  });
  if (!lines.length) {
    throw new Error("Enter at least one delivery qty");
  }
  const delivery = await request("POST", "/deliveries/from-sales-order", { sales_order_id, delivery_date, lines });
  await loadDeliveries();
  await loadOrders();
  setStatus(`Delivery ${delivery.id} created.`);
}

async function cancelDelivery(id) {
  await request("POST", `/deliveries/${id}/cancel`);
  await loadDeliveries();
  await loadOrders();
  setStatus(`Delivery ${id} canceled.`);
}

function computeInvoiceOutstanding(invoiceId) {
  const inv = state.invoices.find((x) => x.id === invoiceId);
  if (!inv) {
    return 0;
  }
  let allocated = 0;
  state.payments
    .filter((p) => String(p.payment_type).toLowerCase() === "receipt")
    .forEach((p) => {
      (p.allocations || []).forEach((a) => {
        if (a.invoice_id === invoiceId) {
          allocated += Number(a.allocated_amount || 0);
        }
      });
    });
  return Number((Number(inv.grand_total || 0) - allocated).toFixed(2));
}

function computeBillOutstanding(billId) {
  const bill = state.purchaseBills.find((x) => x.id === billId);
  if (!bill) {
    return 0;
  }
  let allocated = 0;
  state.payments
    .filter((p) => String(p.payment_type).toLowerCase() === "payment")
    .forEach((p) => {
      (p.bill_allocations || []).forEach((a) => {
        if (a.purchase_bill_id === billId) {
          allocated += Number(a.allocated_amount || 0);
        }
      });
    });
  return Number((Number(bill.grand_total || 0) - allocated).toFixed(2));
}

function refreshReceiptInvoiceOptions() {
  const partyId = Number(byId("receiptPartyId")?.value || 0);
  const select = byId("receiptInvoiceId");
  if (!select) {
    return;
  }
  const used = new Set(state.receiptDraftAllocations.map((x) => x.invoice_id));
  const openInvoices = state.invoices.filter((inv) => {
    if (!partyId || inv.party_id !== partyId) {
      return false;
    }
    if (String(inv.status).toLowerCase() !== "posted") {
      return false;
    }
    if (used.has(inv.id)) {
      return false;
    }
    return computeInvoiceOutstanding(inv.id) > 0;
  });
  select.innerHTML = openInvoices.map((inv) => `<option value="${inv.id}">#${inv.id} | Outstanding ${formatMoney(computeInvoiceOutstanding(inv.id))}</option>`).join("");
}

function refreshSupplierBillOptions() {
  const partyId = Number(byId("supplierPartyId")?.value || 0);
  const select = byId("supplierBillId");
  if (!select) {
    return;
  }
  const used = new Set(state.supplierDraftAllocations.map((x) => x.purchase_bill_id));
  const openBills = state.purchaseBills.filter((bill) => {
    if (!partyId || bill.party_id !== partyId) {
      return false;
    }
    if (String(bill.status).toLowerCase() !== "posted") {
      return false;
    }
    if (used.has(bill.id)) {
      return false;
    }
    return computeBillOutstanding(bill.id) > 0;
  });
  select.innerHTML = openBills.map((bill) => `<option value="${bill.id}">#${bill.id} | Outstanding ${formatMoney(computeBillOutstanding(bill.id))}</option>`).join("");
}

function updateReceiptSummary() {
  const amount = Number(byId("receiptAmount")?.value || 0);
  const allocated = state.receiptDraftAllocations.reduce((sum, x) => sum + Number(x.allocated_amount || 0), 0);
  renderSummary("receiptSummary", {
    Amount: formatMoney(amount),
    Allocated: formatMoney(allocated),
    Unapplied: formatMoney(Math.max(0, amount - allocated)),
  });
}

function updateSupplierSummary() {
  const amount = Number(byId("supplierPaymentAmount")?.value || 0);
  const allocated = state.supplierDraftAllocations.reduce((sum, x) => sum + Number(x.allocated_amount || 0), 0);
  renderSummary("supplierPaymentSummary", {
    Amount: formatMoney(amount),
    Allocated: formatMoney(allocated),
    Unapplied: formatMoney(Math.max(0, amount - allocated)),
  });
}

function addReceiptAllocation() {
  const invoice_id = Number(byId("receiptInvoiceId").value);
  const allocated_amount = Number(byId("receiptAllocAmount").value);
  if (!invoice_id || allocated_amount <= 0) {
    throw new Error("Select invoice and allocation amount");
  }
  const outstanding = computeInvoiceOutstanding(invoice_id);
  if (allocated_amount > outstanding) {
    throw new Error("Allocation exceeds outstanding invoice amount");
  }
  state.receiptDraftAllocations.push({
    invoice_id,
    allocated_amount,
    outstanding,
    label: `Invoice #${invoice_id}`,
  });
  byId("receiptAllocAmount").value = "0";
  refreshReceiptInvoiceOptions();
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  updateReceiptSummary();
}

function clearReceiptAllocations() {
  state.receiptDraftAllocations = [];
  refreshReceiptInvoiceOptions();
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  updateReceiptSummary();
}

function addSupplierAllocation() {
  const purchase_bill_id = Number(byId("supplierBillId").value);
  const allocated_amount = Number(byId("supplierAllocAmount").value);
  if (!purchase_bill_id || allocated_amount <= 0) {
    throw new Error("Select purchase bill and allocation amount");
  }
  const outstanding = computeBillOutstanding(purchase_bill_id);
  if (allocated_amount > outstanding) {
    throw new Error("Allocation exceeds outstanding bill amount");
  }
  state.supplierDraftAllocations.push({
    purchase_bill_id,
    allocated_amount,
    outstanding,
    label: `Purchase Bill #${purchase_bill_id}`,
  });
  byId("supplierAllocAmount").value = "0";
  refreshSupplierBillOptions();
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
  updateSupplierSummary();
}

function clearSupplierAllocations() {
  state.supplierDraftAllocations = [];
  refreshSupplierBillOptions();
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
  updateSupplierSummary();
}

async function createReceipt() {
  const party_id = Number(byId("receiptPartyId").value);
  const amount = Number(byId("receiptAmount").value);
  if (!party_id || amount <= 0) {
    throw new Error("Receipt requires party and positive amount");
  }
  const payment = await request("POST", "/payments", {
    party_id,
    payment_type: "receipt",
    amount,
    payment_date: byId("receiptDate").value,
    payment_mode: byId("receiptMode").value || "cash",
    reference: byId("receiptReference").value || "",
    allocations: state.receiptDraftAllocations.map((x) => ({ invoice_id: x.invoice_id, allocated_amount: x.allocated_amount })),
    bill_allocations: [],
  });
  clearReceiptAllocations();
  byId("receiptAmount").value = "0";
  byId("receiptReference").value = "";
  await loadPaymentsAndBills();
  setStatus(`Receipt ${payment.id} created.`);
}

async function createSupplierPayment() {
  const party_id = Number(byId("supplierPartyId").value);
  const amount = Number(byId("supplierPaymentAmount").value);
  if (!party_id || amount <= 0) {
    throw new Error("Supplier payment requires party and positive amount");
  }
  const payment = await request("POST", "/payments", {
    party_id,
    payment_type: "payment",
    amount,
    payment_date: byId("supplierPaymentDate").value,
    payment_mode: byId("supplierPaymentMode").value || "bank",
    reference: byId("supplierPaymentReference").value || "",
    allocations: [],
    bill_allocations: state.supplierDraftAllocations.map((x) => ({ purchase_bill_id: x.purchase_bill_id, allocated_amount: x.allocated_amount })),
  });
  clearSupplierAllocations();
  byId("supplierPaymentAmount").value = "0";
  byId("supplierPaymentReference").value = "";
  await loadPaymentsAndBills();
  setStatus(`Supplier payment ${payment.id} created.`);
}

function renderPaymentsList() {
  const rows = state.payments.map((p) => ({
    id: p.id,
    party_id: p.party_id,
    payment_type: p.payment_type,
    amount: p.amount,
    payment_date: p.payment_date,
    unapplied_amount: p.unapplied_amount,
  }));
  renderSelectableTable("paymentsTable", ["id", "party_id", "payment_type", "amount", "payment_date", "unapplied_amount"], rows, () => {});
}

async function loadPaymentsAndBills() {
  const [payments, bills] = await Promise.all([request("GET", "/payments"), request("GET", "/purchase-bills")]);
  state.payments = payments;
  state.purchaseBills = bills;
  renderPaymentsList();
  refreshReceiptInvoiceOptions();
  refreshSupplierBillOptions();
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
  updateReceiptSummary();
  updateSupplierSummary();
}

function printDetail(title, content) {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) {
    throw new Error("Popup blocked by browser");
  }
  const escaped = String(content || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  win.document.write(`<!doctype html><html><head><title>${title}</title><style>body{font-family:Arial,sans-serif;padding:24px;}pre{white-space:pre-wrap;word-break:break-word;background:#f5f7fb;border:1px solid #dbeafe;padding:12px;border-radius:8px;}</style></head><body><h2>${title}</h2><pre>${escaped}</pre></body></html>`);
  win.document.close();
  win.focus();
  win.print();
}

function printHtmlDetail(title, htmlContent) {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) {
    throw new Error("Popup blocked by browser");
  }
  win.document.write(`<!doctype html><html><head><title>${title}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#192a3a;}h1,h2{margin:0 0 1rem;} .invoice-preview{max-width:800px;margin:0 auto;background:#fff;border:1px solid #d6dce8;border-radius:20px;padding:1.2rem;} .invoice-preview__top, .invoice-address-grid, .invoice-summary-grid, .invoice-footer{display:grid;gap:0.8rem;} .invoice-preview__top{grid-template-columns:1fr minmax(220px,320px);} .invoice-brand__label{font-size:0.78rem;text-transform:uppercase;color:#0f6fff;letter-spacing:0.14em;margin-bottom:0.35rem;font-weight:800;} .invoice-brand__company{font-size:1.3rem;font-weight:800;} .invoice-brand__address{color:#556477;line-height:1.6;} .invoice-meta{background:#f8fbff;border:1px solid #e5ecf7;border-radius:16px;padding:0.95rem;display:grid;gap:0.65rem;} .invoice-meta div{display:flex;justify-content:space-between;color:#4f5f6b;font-size:0.88rem;} .invoice-meta strong{font-weight:700;color:#192a3a;} .invoice-address-grid{grid-template-columns:1fr 1fr;margin-bottom:1rem;} .invoice-address-block{background:#f7faff;border:1px solid #e6eef9;border-radius:16px;padding:0.95rem;} .invoice-address-title{font-size:0.82rem;color:#556477;text-transform:uppercase;letter-spacing:0.12em;margin-bottom:0.45rem;} .invoice-address-value{line-height:1.6;color:#192a3a;} .invoice-lines-table table{width:100%;border-collapse:collapse;} .invoice-lines-table th,.invoice-lines-table td{padding:0.75rem 0.85rem;border:1px solid #e7eff8;font-size:0.92rem;} .invoice-lines-table th{background:#f8fbff;color:#192a3a;font-weight:700;} .invoice-summary-grid{grid-template-columns:1fr minmax(180px,260px);gap:0.75rem;margin-top:1rem;} .invoice-summary-row{display:flex;justify-content:space-between;padding:0.85rem 1rem;background:#f8fbff;border:1px solid #e5ecf7;border-radius:14px;color:#192a3a;} .invoice-summary-row--total{background:#fff;border-color:#cbd6e6;font-weight:700;} .invoice-footer{grid-template-columns:1fr minmax(180px,260px);gap:1rem;margin-top:1rem;} .invoice-footer-note{font-size:0.9rem;color:#556477;line-height:1.6;} .invoice-footer-signature{display:flex;flex-direction:column;justify-content:flex-end;gap:0.35rem;font-weight:700;text-align:right;color:#192a3a;}</style></head><body><h1>${title}</h1>${htmlContent}</body></html>`);
  win.document.close();
  win.focus();
  win.print();
}

function bind() {
  byId("logoutBtn").addEventListener("click", logout);
  byId("moduleSelect").addEventListener("change", () => {
    setActionOptions(byId("moduleSelect").value);
    openSelectedView();
  });
  byId("openActionBtn").addEventListener("click", openSelectedView);

  byId("refreshPartiesAdd").addEventListener("click", () => execute(loadParties, "Parties refreshed."));
  byId("refreshPartyEditList").addEventListener("click", () => execute(loadParties, "Parties refreshed."));
  byId("refreshPartyDeleteList").addEventListener("click", () => execute(loadParties, "Parties refreshed."));
  byId("refreshItemsAdd").addEventListener("click", () => execute(loadItems, "Items refreshed."));
  byId("refreshItemEditList").addEventListener("click", () => execute(loadItems, "Items refreshed."));
  byId("refreshItemDeleteList").addEventListener("click", () => execute(loadItems, "Items refreshed."));

  byId("createPartyBtn").addEventListener("click", () => execute(createParty, "Party added."));
  byId("updatePartyBtn").addEventListener("click", () => execute(updateParty, "Party updated."));
  byId("createItemBtn").addEventListener("click", () => execute(createItem, "Item added."));
  byId("updateItemBtn").addEventListener("click", () => execute(updateItem, "Item updated."));

  byId("addInvoiceLineBtn").addEventListener("click", () => execute(async () => addInvoiceLine(), "Invoice line added."));
  byId("clearInvoiceLinesBtn").addEventListener("click", () => execute(async () => clearInvoiceLines(), "Invoice lines cleared."));
  byId("addEditInvoiceLineBtn").addEventListener("click", () => execute(async () => addEditInvoiceLine(), "Invoice edit line added."));
  byId("clearEditInvoiceLinesBtn").addEventListener("click", () => execute(async () => clearEditInvoiceLines(), "Invoice edit lines cleared."));
  byId("addOrderLineBtn").addEventListener("click", () => execute(async () => addOrderLine(), "Order line added."));
  byId("clearOrderLinesBtn").addEventListener("click", () => execute(async () => clearOrderLines(), "Order lines cleared."));
  byId("addEditOrderLineBtn").addEventListener("click", () => execute(async () => addEditOrderLine(), "Order edit line added."));
  byId("clearEditOrderLinesBtn").addEventListener("click", () => execute(async () => clearEditOrderLines(), "Order edit lines cleared."));
  byId("createInvoiceBtn").addEventListener("click", () => execute(createInvoice, "Invoice created."));
  byId("createOrderBtn").addEventListener("click", () => execute(createOrder, "Sales order created."));

  byId("refreshInvoicesList").addEventListener("click", () => execute(loadInvoices, "Invoices refreshed."));
  byId("refreshOrdersList").addEventListener("click", () => execute(loadOrders, "Sales orders refreshed."));
  byId("refreshInvoicesEdit").addEventListener("click", () => execute(loadInvoices, "Invoices refreshed."));
  byId("refreshInvoicesDelete").addEventListener("click", () => execute(loadInvoices, "Invoices refreshed."));
  byId("refreshOrdersEdit").addEventListener("click", () => execute(loadOrders, "Sales orders refreshed."));
  byId("refreshOrdersDelete").addEventListener("click", () => execute(loadOrders, "Sales orders refreshed."));

  byId("refreshDeliveryCreate").addEventListener("click", () => execute(async () => { await loadOrders(); await loadDeliveries(); }, "Delivery data refreshed."));
  byId("refreshDeliveriesList").addEventListener("click", () => execute(loadDeliveries, "Deliveries refreshed."));
  byId("refreshDeliveriesDelete").addEventListener("click", () => execute(loadDeliveries, "Deliveries refreshed."));
  byId("createDeliveryBtn").addEventListener("click", () => execute(createDelivery, "Delivery created."));

  byId("refreshReceiptData").addEventListener("click", () => execute(loadPaymentsAndBills, "Receipt data refreshed."));
  byId("refreshSupplierPaymentData").addEventListener("click", () => execute(loadPaymentsAndBills, "Supplier payment data refreshed."));
  byId("refreshPaymentsList").addEventListener("click", () => execute(loadPaymentsAndBills, "Payments refreshed."));
  byId("addReceiptAllocBtn").addEventListener("click", () => execute(async () => addReceiptAllocation(), "Allocation added."));
  byId("clearReceiptAllocBtn").addEventListener("click", () => execute(async () => clearReceiptAllocations(), "Allocations cleared."));
  byId("createReceiptBtn").addEventListener("click", () => execute(createReceipt, "Receipt created."));
  byId("addSupplierAllocBtn").addEventListener("click", () => execute(async () => addSupplierAllocation(), "Allocation added."));
  byId("clearSupplierAllocBtn").addEventListener("click", () => execute(async () => clearSupplierAllocations(), "Allocations cleared."));
  byId("createSupplierPaymentBtn").addEventListener("click", () => execute(createSupplierPayment, "Supplier payment created."));

  byId("invoiceSearch").addEventListener("input", () => {
    state.invoicePage = 1;
    renderInvoiceList();
  });
  byId("orderSearch").addEventListener("input", () => {
    state.orderPage = 1;
    renderOrderList();
  });
  byId("invoicePrevPage").addEventListener("click", () => {
    state.invoicePage = Math.max(1, state.invoicePage - 1);
    renderInvoiceList();
  });
  byId("invoiceNextPage").addEventListener("click", () => {
    state.invoicePage += 1;
    renderInvoiceList();
  });
  byId("orderPrevPage").addEventListener("click", () => {
    state.orderPage = Math.max(1, state.orderPage - 1);
    renderOrderList();
  });
  byId("orderNextPage").addEventListener("click", () => {
    state.orderPage += 1;
    renderOrderList();
  });

  byId("printInvoiceDetailBtn").addEventListener("click", () => printHtmlDetail("Invoice Detail", byId("invoiceDetail").innerHTML || "<div>No detail selected.</div>"));
  byId("printOrderDetailBtn").addEventListener("click", () => printDetail("Sales Order Detail", byId("orderDetail").textContent || "No detail selected."));
  byId("updateInvoiceBtn").addEventListener("click", () => execute(updateInvoiceAction, "Invoice updated."));
  byId("updateOrderBtn").addEventListener("click", () => execute(updateOrderAction, "Sales order updated."));

  byId("editPartyId").addEventListener("change", loadSelectedPartyForEdit);
  byId("editItemId").addEventListener("change", loadSelectedItemForEdit);
  byId("editInvoiceId").addEventListener("change", loadSelectedInvoiceForEdit);
  byId("editOrderId").addEventListener("change", loadSelectedOrderForEdit);
  byId("deliveryOrderId").addEventListener("change", renderDeliveryLinesForSelectedOrder);
  byId("receiptPartyId").addEventListener("change", refreshReceiptInvoiceOptions);
  byId("supplierPartyId").addEventListener("change", refreshSupplierBillOptions);

  byId("receiptAmount").addEventListener("input", updateReceiptSummary);
  byId("supplierPaymentAmount").addEventListener("input", updateSupplierSummary);

  byId("invoiceItemId").addEventListener("change", suggestUnitPrices);
  byId("editInvoiceItemId").addEventListener("change", suggestUnitPrices);
  byId("orderItemId").addEventListener("change", suggestUnitPrices);
  byId("editOrderItemId").addEventListener("change", suggestUnitPrices);

  byId("invoiceItemId").addEventListener("change", updateInvoiceDraftSummary);
  byId("invoiceQty").addEventListener("input", updateInvoiceDraftSummary);
  byId("invoiceUnitPrice").addEventListener("input", updateInvoiceDraftSummary);
  byId("editInvoiceItemId").addEventListener("change", updateEditInvoiceDraftSummary);
  byId("editInvoiceQty").addEventListener("input", updateEditInvoiceDraftSummary);
  byId("editInvoiceUnitPrice").addEventListener("input", updateEditInvoiceDraftSummary);
  byId("orderItemId").addEventListener("change", updateOrderDraftSummary);
  byId("orderQty").addEventListener("input", updateOrderDraftSummary);
  byId("orderUnitPrice").addEventListener("input", updateOrderDraftSummary);
  byId("editOrderItemId").addEventListener("change", updateEditOrderDraftSummary);
  byId("editOrderQty").addEventListener("input", updateEditOrderDraftSummary);
  byId("editOrderUnitPrice").addEventListener("input", updateEditOrderDraftSummary);
}

async function execute(fn, ok) {
  try {
    setStatus("Working...");
    await fn();
    setStatus(ok);
  } catch (err) {
    setStatus(err.message, true);
  }
}

async function init() {
  try {
    loadSession();
  } catch {
    return;
  }
  updateAuthBadge();
  setActionOptions("party");
  openSelectedView();

  const today = new Date().toISOString().slice(0, 10);
  byId("invoiceDate").value = today;
  byId("deliveryDate").value = today;
  byId("receiptDate").value = today;
  byId("supplierPaymentDate").value = today;

  bind();

  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");

  updateInvoiceDraftSummary();
  updateEditInvoiceDraftSummary();
  updateOrderDraftSummary();
  updateEditOrderDraftSummary();
  updateReceiptSummary();
  updateSupplierSummary();

  await execute(async () => {
    await Promise.all([
      loadParties(),
      loadItems(),
      loadInvoices(),
      loadOrders(),
      loadDeliveries(),
      loadPaymentsAndBills(),
    ]);
  }, "Ready.");
}

init();
