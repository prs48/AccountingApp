const byId = (id) => document.getElementById(id);

const state = {
  token: "",
  user: null,
  isBusy: false,
  currentModule: null,
  currentAction: null,
  dirtyFlags: {
    invoiceCreate: false,
    invoiceEdit: false,
    orderCreate: false,
    orderEdit: false,
    receipt: false,
    supplier: false,
  },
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
  partySearch: "",
  itemSearch: "",
  selectedInvoiceId: null,
  latestCreatedInvoiceId: null,
  selectedOrderId: null,
  companyProfile: null,
  billSignatureImageData: "",
  selectOptions: {},
  isInitializing: false,
};

const ACTIONS = {
  party: ["add", "edit", "delete"],
  item: ["add", "edit", "delete"],
  invoice: ["create", "edit", "delete", "list"],
  order: ["create", "edit", "delete", "list"],
  delivery: ["create", "list", "delete"],
  payment: ["receipt", "supplier-payment", "list"],
};

const SUBMIT_BUTTON_IDS = [
  "createPartyBtn",
  "updatePartyBtn",
  "createItemBtn",
  "updateItemBtn",
  "addInvoiceLineBtn",
  "addEditInvoiceLineBtn",
  "addOrderLineBtn",
  "addEditOrderLineBtn",
  "createInvoiceBtn",
  "updateInvoiceBtn",
  "createOrderBtn",
  "updateOrderBtn",
  "createDeliveryBtn",
  "addReceiptAllocBtn",
  "createReceiptBtn",
  "addSupplierAllocBtn",
  "createSupplierPaymentBtn",
];

function clearFieldError(fieldId) {
  const field = byId(fieldId);
  if (!field) {
    return;
  }
  field.classList.remove("input-error");
  const msg = byId(`${fieldId}Error`);
  if (msg) {
    msg.remove();
  }
}

function clearInlineErrors() {
  document.querySelectorAll(".input-error").forEach((el) => el.classList.remove("input-error"));
  document.querySelectorAll(".field-error").forEach((el) => el.remove());
}

function showFieldError(fieldId, message) {
  const field = byId(fieldId);
  if (!field) {
    return;
  }
  clearFieldError(fieldId);
  field.classList.add("input-error");
  field.focus();
  const error = document.createElement("div");
  error.id = `${fieldId}Error`;
  error.className = "field-error";
  error.textContent = message;
  field.insertAdjacentElement("afterend", error);
  setViewFeedback(message, true);
}

function setSubmitButtonsBusy(isBusy) {
  SUBMIT_BUTTON_IDS.forEach((id) => {
    const button = byId(id);
    if (button) {
      button.disabled = isBusy;
    }
  });
}

function setDirty(flag, value = true) {
  if (Object.prototype.hasOwnProperty.call(state.dirtyFlags, flag)) {
    state.dirtyFlags[flag] = value;
    updateDraftStateBadge();
  }
}

function clearAllDirtyFlags() {
  Object.keys(state.dirtyFlags).forEach((key) => {
    state.dirtyFlags[key] = false;
  });
  updateDraftStateBadge();
}

function hasUnsavedDrafts() {
  return Object.values(state.dirtyFlags).some(Boolean);
}

function unsavedDraftNames() {
  const labels = {
    invoiceCreate: "Invoice Create Draft",
    invoiceEdit: "Invoice Edit Draft",
    orderCreate: "Order Create Draft",
    orderEdit: "Order Edit Draft",
    receipt: "Receipt Draft",
    supplier: "Supplier Payment Draft",
  };
  return Object.entries(state.dirtyFlags)
    .filter(([, dirty]) => dirty)
    .map(([key]) => labels[key]);
}

function updateDraftStateBadge() {
  const badge = byId("draftStateBadge");
  if (!badge) {
    return;
  }
  const dirty = unsavedDraftNames();
  if (!dirty.length) {
    badge.textContent = "Draft: Clean";
    badge.classList.remove("is-dirty");
    return;
  }
  badge.textContent = `Draft: ${dirty.length} Unsaved`;
  badge.classList.add("is-dirty");
}

function setViewFeedback(message, isError = false, isSuccess = false) {
  const activeView = document.querySelector(".action-view.is-active");
  if (!activeView) {
    return;
  }
  let node = activeView.querySelector(".view-feedback");
  if (!message) {
    if (node) {
      node.remove();
    }
    return;
  }
  if (!node) {
    node = document.createElement("div");
    node.className = "view-feedback";
    const head = activeView.querySelector(".panel-head");
    if (head) {
      head.insertAdjacentElement("afterend", node);
    } else {
      activeView.prepend(node);
    }
  }
  node.textContent = message;
  node.classList.toggle("error", isError);
  node.classList.toggle("success", isSuccess);
}

function setSelectOptions(selectId, options, emptyLabel = "No options available") {
  state.selectOptions[selectId] = options;
  const el = byId(selectId);
  if (!el) {
    return;
  }
  const previous = el.value;
  if (!options.length) {
    el.innerHTML = `<option value="">${emptyLabel}</option>`;
    return;
  }
  el.innerHTML = options.map((opt) => `<option value="${opt.value}">${opt.label}</option>`).join("");
  if (previous && options.some((opt) => String(opt.value) === String(previous))) {
    el.value = previous;
  }
}

function filterSelectOptions(selectId, query) {
  const all = state.selectOptions[selectId] || [];
  const q = String(query || "").trim().toLowerCase();
  const filtered = !q ? all : all.filter((opt) => String(opt.label).toLowerCase().includes(q));
  const el = byId(selectId);
  if (!el) {
    return;
  }
  if (!filtered.length) {
    el.innerHTML = '<option value="">No matching options</option>';
    return;
  }
  const previous = el.value;
  el.innerHTML = filtered.map((opt) => `<option value="${opt.value}">${opt.label}</option>`).join("");
  if (previous && filtered.some((opt) => String(opt.value) === String(previous))) {
    el.value = previous;
  }
}

function bindSelectSearch(searchId, selectId) {
  const search = byId(searchId);
  if (!search) {
    return;
  }
  search.addEventListener("input", () => {
    filterSelectOptions(selectId, search.value);
  });
}

function confirmNavigationIfDirty(module, action) {
  if (!state.currentModule || !state.currentAction) {
    return true;
  }
  if (module === state.currentModule && action === state.currentAction) {
    return true;
  }
  if (!hasUnsavedDrafts()) {
    return true;
  }
  const dirty = unsavedDraftNames().join(", ");
  const ok = window.confirm(`You have unsaved work in: ${dirty}. Switch view and lose pending changes?`);
  if (ok) {
    clearAllDirtyFlags();
    return true;
  }
  byId("moduleSelect").value = state.currentModule;
  setActionOptions(state.currentModule);
  renderActionBar(state.currentModule);
  byId("actionSelect").value = state.currentAction;
  setActiveWorkspaceChips(state.currentModule, state.currentAction);
  return false;
}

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

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function defaultSignerName() {
  return String(state.user?.full_name || state.user?.username || "Authorized User");
}

function defaultCompanyBranding() {
  return {
    companyName: "NewApp Accounting",
    companyTaxId: "",
    companyAddress: "",
    companySignatureImageData: "",
  };
}

function normalizedBranding(branding) {
  const defaults = defaultCompanyBranding();
  return {
    companyName: String(branding?.companyName ?? defaults.companyName).trim() || defaults.companyName,
    companyTaxId: String(branding?.companyTaxId ?? "").trim(),
    companyAddress: String(branding?.companyAddress ?? "").trim(),
    companySignatureImageData: String(branding?.companySignatureImageData ?? "").trim(),
  };
}

async function loadCompanyProfile() {
  const payload = await request("GET", "/company-profile");
  state.companyProfile = normalizedBranding({
    companyName: payload?.company_name,
    companyTaxId: payload?.company_tax_id,
    companyAddress: payload?.company_address,
    companySignatureImageData: payload?.company_signature_image_data,
  });
  state.billSignatureImageData = state.companyProfile.companySignatureImageData;
  syncInvoiceBrandingControls(state.companyProfile);
  renderInvoiceBillPreviews();
}

async function saveCompanyProfile() {
  const branding = normalizedBranding(currentBillBrandingSettings());
  const payload = await request("PUT", "/company-profile", {
    company_name: branding.companyName,
    company_tax_id: branding.companyTaxId,
    company_address: branding.companyAddress,
    company_signature_image_data: branding.companySignatureImageData,
  });
  state.companyProfile = normalizedBranding({
    companyName: payload?.company_name,
    companyTaxId: payload?.company_tax_id,
    companyAddress: payload?.company_address,
    companySignatureImageData: payload?.company_signature_image_data,
  });
  state.billSignatureImageData = state.companyProfile.companySignatureImageData;
  syncInvoiceBrandingControls(state.companyProfile);
  renderInvoiceBillPreviews();
}

function findInvoiceById(id) {
  return state.invoices.find((x) => x.id === id) || null;
}

function resolveInvoiceLines(invoice) {
  return (invoice?.lines || []).map((line) => {
    const item = state.items.find((i) => i.id === line.item_id);
    const qty = Number(line.qty || 0);
    const unitPrice = Number(line.unit_price || 0);
    const lineTotal = Number(line.line_total ?? (qty * unitPrice));
    return {
      itemLabel: item ? `${item.sku} - ${item.name}` : `Item ${line.item_id}`,
      qty,
      unitPrice,
      lineTotal,
    };
  });
}

function buildInvoiceBillMarkup(invoice, options = {}) {
  if (!invoice) {
    return '<div class="invoice-bill-preview empty">Invoice not found.</div>';
  }
  const party = state.parties.find((p) => p.id === invoice.party_id);
  const lines = resolveInvoiceLines(invoice);
  const includeSignature = Boolean(options.includeSignature);
  const signerName = String(options.signerName || defaultSignerName()).trim() || defaultSignerName();
  const branding = {
    ...defaultCompanyBranding(),
    ...(options.branding || {}),
  };
  const dueDate = invoice.due_date || "";
  const lineRows = lines.length
    ? lines
      .map(
        (line) => `<tr>
          <td>${escapeHtml(line.itemLabel)}</td>
          <td class="num">${escapeHtml(String(line.qty))}</td>
          <td class="num">${escapeHtml(formatMoney(line.unitPrice))}</td>
          <td class="num">${escapeHtml(formatMoney(line.lineTotal))}</td>
        </tr>`
      )
      .join("")
    : '<tr><td colspan="4">No lines available.</td></tr>';

  const signatureBlock = includeSignature
    ? `<div class="bill-signature"><div class="bill-signature-box">${branding.companySignatureImageData ? `<img class="bill-signature-image" src="${escapeHtml(branding.companySignatureImageData)}" alt="Signature" />` : ""}<div class="bill-signature-line">Authorized Signatory<br>${escapeHtml(signerName)}</div></div></div>`
    : "";

  return `
    <div class="bill-head">
      <div>
        <h4 class="bill-title">TAX INVOICE</h4>
        <div class="bill-kv"><strong>${escapeHtml(branding.companyName)}</strong></div>
        ${branding.companyAddress ? `<div class="bill-kv">${escapeHtml(branding.companyAddress)}</div>` : ""}
        ${branding.companyTaxId ? `<div class="bill-kv"><strong>Tax ID:</strong> ${escapeHtml(branding.companyTaxId)}</div>` : ""}
        <div class="bill-kv">Invoice #${escapeHtml(String(invoice.id))}</div>
      </div>
      <div>
        <div class="bill-kv"><strong>Bill To:</strong> ${escapeHtml(party ? party.name : `Party ${invoice.party_id}`)}</div>
        <div class="bill-kv"><strong>Type:</strong> ${escapeHtml(party ? party.party_type : "customer")}</div>
        <div class="bill-kv"><strong>Invoice Date:</strong> ${escapeHtml(String(invoice.invoice_date || ""))}</div>
        <div class="bill-kv"><strong>Due Date:</strong> ${escapeHtml(String(dueDate))}</div>
        <div class="bill-kv"><strong>Status:</strong> ${escapeHtml(String(invoice.status || ""))}</div>
      </div>
    </div>
    <table class="bill-lines">
      <thead>
        <tr>
          <th>Item</th>
          <th class="num">Qty</th>
          <th class="num">Rate</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${lineRows}</tbody>
    </table>
    <div class="bill-totals">
      <div class="bill-total-row"><span>Subtotal</span><span>${escapeHtml(formatMoney(invoice.subtotal))}</span></div>
      <div class="bill-total-row"><span>Tax</span><span>${escapeHtml(formatMoney(invoice.tax_total))}</span></div>
      <div class="bill-total-row grand"><span>Grand Total</span><span>${escapeHtml(formatMoney(invoice.grand_total))}</span></div>
    </div>
    ${signatureBlock}
  `;
}

function syncInvoiceSignatureControls(includeSignature, signerName) {
  const toggles = ["invoiceBillSignatureToggle", "invoiceCreateSignatureToggle"];
  const inputs = ["invoiceBillSignatureName", "invoiceCreateSignatureName"];
  toggles.forEach((id) => {
    const el = byId(id);
    if (el) {
      el.checked = includeSignature;
    }
  });
  inputs.forEach((id) => {
    const el = byId(id);
    if (el && el.value !== signerName) {
      el.value = signerName;
    }
  });
}

function syncInvoiceBrandingControls(branding) {
  const profile = normalizedBranding(branding || state.companyProfile || defaultCompanyBranding());
  const inputs = [
    ["invoiceBillCompanyName", profile.companyName],
    ["invoiceCreateCompanyName", profile.companyName],
    ["invoiceBillCompanyTaxId", profile.companyTaxId],
    ["invoiceCreateCompanyTaxId", profile.companyTaxId],
    ["invoiceBillCompanyAddress", profile.companyAddress],
    ["invoiceCreateCompanyAddress", profile.companyAddress],
  ];
  inputs.forEach(([id, value]) => {
    const el = byId(id);
    if (el && el.value !== value) {
      el.value = value;
    }
  });

  const hasImage = Boolean(state.billSignatureImageData || profile.companySignatureImageData);
  const statusText = hasImage ? "Signature image ready." : "No signature image selected.";
  ["invoiceBillSignatureImageStatus", "invoiceCreateSignatureImageStatus"].forEach((id) => {
    const statusEl = byId(id);
    if (statusEl) {
      statusEl.textContent = statusText;
    }
  });
}

function currentBillBrandingSettings() {
  const defaults = normalizedBranding(state.companyProfile || defaultCompanyBranding());
  return {
    companyName: String(byId("invoiceBillCompanyName")?.value || byId("invoiceCreateCompanyName")?.value || defaults.companyName).trim() || defaults.companyName,
    companyTaxId: String(byId("invoiceBillCompanyTaxId")?.value || byId("invoiceCreateCompanyTaxId")?.value || "").trim(),
    companyAddress: String(byId("invoiceBillCompanyAddress")?.value || byId("invoiceCreateCompanyAddress")?.value || "").trim(),
    companySignatureImageData: String(state.billSignatureImageData || defaults.companySignatureImageData || "").trim(),
  };
}

function applySignatureImageData(dataUrl) {
  state.billSignatureImageData = String(dataUrl || "").trim();
  syncInvoiceBrandingControls(currentBillBrandingSettings());
  renderInvoiceBillPreviews();
}

function readSignatureImageFile(file) {
  if (!file) {
    return Promise.resolve("");
  }
  if (file.type !== "image/png") {
    throw new Error("Only PNG signature images are supported");
  }
  if (file.size > 1024 * 1024) {
    throw new Error("Signature image must be 1MB or smaller");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read signature image"));
    reader.readAsDataURL(file);
  });
}

function currentBillSignatureSettings() {
  const include = byId("invoiceBillSignatureToggle")?.checked || byId("invoiceCreateSignatureToggle")?.checked || false;
  const signer = byId("invoiceBillSignatureName")?.value || byId("invoiceCreateSignatureName")?.value || defaultSignerName();
  return { includeSignature: include, signerName: signer };
}

function renderInvoiceBillPreviews() {
  const settings = currentBillSignatureSettings();
  const branding = currentBillBrandingSettings();
  const listPreview = byId("invoiceBillPreview");
  const createPreview = byId("createdInvoiceBillPreview");
  const selectedInvoice = findInvoiceById(Number(state.selectedInvoiceId || 0));
  const createdInvoice = findInvoiceById(Number(state.latestCreatedInvoiceId || 0));

  if (listPreview) {
    if (selectedInvoice) {
      listPreview.classList.remove("empty");
      listPreview.innerHTML = buildInvoiceBillMarkup(selectedInvoice, { ...settings, branding });
    } else {
      listPreview.classList.add("empty");
      listPreview.textContent = "Select an invoice row to view printable bill preview.";
    }
  }
  if (createPreview) {
    if (createdInvoice) {
      createPreview.classList.remove("empty");
      createPreview.innerHTML = buildInvoiceBillMarkup(createdInvoice, { ...settings, branding });
    } else {
      createPreview.classList.add("empty");
      createPreview.textContent = "Create an invoice to generate a printable bill preview.";
    }
  }
}

function openInvoiceBillWindow(invoice, autoPrint = true) {
  if (!invoice) {
    throw new Error("Select an invoice to print");
  }
  const settings = currentBillSignatureSettings();
  const branding = currentBillBrandingSettings();
  const win = window.open("", "_blank", "width=900,height=980");
  if (!win) {
    throw new Error("Popup blocked by browser");
  }
  const markup = buildInvoiceBillMarkup(invoice, { ...settings, branding });
  win.document.write(`<!doctype html><html><head><title>Invoice #${invoice.id}</title><style>
    body{font-family:Arial,sans-serif;padding:20px;color:#0f172a}
    .bill-head{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #cbd5e1;padding-bottom:10px;margin-bottom:10px}
    .bill-title{margin:0 0 6px;font-size:24px;letter-spacing:1px}
    .bill-kv{font-size:13px;line-height:1.45}
    .bill-lines{width:100%;border-collapse:collapse;margin-top:10px}
    .bill-lines th,.bill-lines td{border-bottom:1px solid #e2e8f0;padding:8px 6px;font-size:13px}
    .bill-lines th{text-transform:uppercase;font-size:11px;color:#475569;text-align:left}
    .num{text-align:right}
    .bill-totals{margin-top:14px;margin-left:auto;max-width:320px}
    .bill-total-row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed #cbd5e1}
    .bill-total-row.grand{font-weight:700;border-bottom:0}
    .bill-signature{margin-top:24px;display:flex;justify-content:flex-end}
    .bill-signature-box{width:260px;text-align:center}
    .bill-signature-image{max-width:220px;max-height:80px;object-fit:contain;display:block;margin:0 0 8px auto}
    .bill-signature-line{border-top:1px solid #334155;padding-top:4px;margin-top:32px;font-size:12px}
  </style></head><body>${markup}</body></html>`);
  win.document.close();
  win.focus();
  if (autoPrint) {
    win.print();
  }
  return win;
}

function printInvoiceBill(invoice) {
  openInvoiceBillWindow(invoice, true);
}

function downloadInvoiceBillPdf(invoice) {
  // Browser PDF generation flow: user picks "Save as PDF" in the print dialog.
  openInvoiceBillWindow(invoice, true);
}

function isNumericColumn(columnName) {
  const key = String(columnName || "").toLowerCase();
  return ["qty", "amount", "price", "total", "debit", "credit", "balance", "outstanding", "allocated", "stock"].some((x) => key.includes(x));
}

function renderDeleteTable(tableId, columns, rows, onDelete, actionLabel = "Delete") {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = columns.map((c) => `<th class="${isNumericColumn(c) ? "num" : ""}">${c}</th>`).join("");
  if (!rows.length) {
    table.innerHTML = `<thead><tr>${head}</tr></thead><tbody><tr><td colspan="${columns.length}">No records found.</td></tr></tbody>`;
    return;
  }
  const body = rows
    .map(
      (r) =>
        `<tr>
          ${columns.slice(0, -1).map((c) => `<td class="${isNumericColumn(c) ? "num" : ""}">${r[c] ?? ""}</td>`).join("")}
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
  const head = columns.map((c) => `<th class="${isNumericColumn(c) ? "num" : ""}">${c}</th>`).join("");
  if (!rows.length) {
    table.innerHTML = `<thead><tr>${head}</tr></thead><tbody><tr><td colspan="${columns.length}">No records found.</td></tr></tbody>`;
    return;
  }
  const body = rows
    .map((r) => `<tr class="click-row" data-id="${r.id}">${columns.map((c) => `<td class="${isNumericColumn(c) ? "num" : ""}">${r[c] ?? ""}</td>`).join("")}</tr>`)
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

function renderReadOnlyLines(tableId, lines) {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = "<th>Item</th><th class=\"num\">Qty</th><th class=\"num\">Unit Price</th><th class=\"num\">Line Total</th>";
  if (!lines.length) {
    table.innerHTML = `<thead><tr>${head}</tr></thead><tbody><tr><td colspan="4">No lines available.</td></tr></tbody>`;
    return;
  }
  const body = lines
    .map(
      (line) =>
        `<tr>
          <td>${line.item_label}</td>
          <td class="num">${line.qty}</td>
          <td class="num">${line.unit_price}</td>
          <td class="num">${line.line_total ?? "0.00"}</td>
        </tr>`
    )
    .join("");
  table.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

function renderDraftLines(tableId, lines, kind) {
  const table = byId(tableId);
  if (!table) {
    return;
  }
  const head = "<th>Item</th><th class=\"num\">Qty</th><th class=\"num\">Unit Price</th><th class=\"num\">Line Total</th><th>Action</th>";
  if (!lines.length) {
    table.innerHTML = `<thead><tr>${head}</tr></thead><tbody><tr><td colspan="5">No draft lines added yet.</td></tr></tbody>`;
    return;
  }
  const body = lines
    .map(
      (line, idx) =>
        `<tr>
          <td>${line.item_label}</td>
          <td class="num">${line.qty}</td>
          <td class="num">${line.unit_price}</td>
          <td class="num">${line.line_total ?? "0.00"}</td>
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
  const head = "<th>Document</th><th class=\"num\">Outstanding</th><th class=\"num\">Allocated</th><th>Action</th>";
  if (!rows.length) {
    table.innerHTML = `<thead><tr>${head}</tr></thead><tbody><tr><td colspan="4">No allocations added.</td></tr></tbody>`;
    return;
  }
  const body = rows
    .map(
      (row, idx) =>
        `<tr>
          <td>${row.label}</td>
          <td class="num">${formatMoney(row.outstanding)}</td>
          <td class="num">${formatMoney(row.allocated_amount)}</td>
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
        setDirty("receipt", state.receiptDraftAllocations.length > 0);
        updateReceiptSummary();
        renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
      } else {
        state.supplierDraftAllocations.splice(idx, 1);
        setDirty("supplier", state.supplierDraftAllocations.length > 0);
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

function formatTitle(value) {
  return String(value || "")
    .replaceAll("-", " ")
    .split(" ")
    .filter(Boolean)
    .map((x) => x.charAt(0).toUpperCase() + x.slice(1))
    .join(" ");
}

function updateCurrentViewBadge(module, action) {
  const badge = byId("currentViewBadge");
  if (!badge) {
    return;
  }
  badge.textContent = `Current View: ${formatTitle(module)} / ${formatTitle(action)}`;
}

function applyDensity(density) {
  const value = density === "compact" ? "compact" : "comfortable";
  document.body.classList.toggle("density-compact", value === "compact");
  const select = byId("densitySelect");
  if (select) {
    select.value = value;
  }
  sessionStorage.setItem("workspace_density", value);
}

function loadWorkspacePrefs() {
  const module = sessionStorage.getItem("workspace_module") || "party";
  const fallbackAction = ACTIONS[module]?.[0] || "add";
  const action = sessionStorage.getItem("workspace_action") || fallbackAction;
  const density = sessionStorage.getItem("workspace_density") || "comfortable";
  return { module, action, density };
}

function updateViewMeta(viewId, module, action) {
  const meta = document.querySelector(`[data-view-meta="${viewId}"]`);
  if (!meta) {
    return;
  }
  meta.textContent = `Section: ${formatTitle(module)}  |  Action: ${formatTitle(action)}`;
}

function renderActionAccordion(module, activeAction) {
  const root = byId("actionAccordionList");
  if (!root) {
    return;
  }
  const rows = ACTIONS[module]
    .map((action) => {
      const viewId = `view-${module}-${action}`;
      const viewNode = byId(viewId);
      const heading = viewNode?.querySelector("h2")?.textContent || `${formatTitle(module)}: ${formatTitle(action)}`;
      const isActive = action === activeAction;
      return `
        <details class="action-accordion-item" ${isActive ? "open" : ""}>
          <summary>${heading}</summary>
          <div class="action-accordion-body">
            <div class="section-note">Open action: ${formatTitle(action)} under ${formatTitle(module)}.</div>
            <button class="btn" data-accordion-module="${module}" data-accordion-action="${action}">Switch To This Action</button>
          </div>
        </details>
      `;
    })
    .join("");

  root.innerHTML = rows;
  root.querySelectorAll("button[data-accordion-module]").forEach((btn) => {
    btn.addEventListener("click", () => {
      byId("moduleSelect").value = btn.dataset.accordionModule;
      setActionOptions(btn.dataset.accordionModule);
      renderActionBar(btn.dataset.accordionModule);
      byId("actionSelect").value = btn.dataset.accordionAction;
      openSelectedView();
    });
  });
}

function bindKeyboardShortcuts() {
  const modules = Object.keys(ACTIONS);
  window.addEventListener("keydown", (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    const activeTag = document.activeElement?.tagName?.toLowerCase();
    const typing = activeTag === "input" || activeTag === "textarea" || activeTag === "select";
    if (typing) {
      return;
    }

    if (/^[1-6]$/.test(event.key)) {
      const moduleIndex = Number(event.key) - 1;
      if (modules[moduleIndex]) {
        event.preventDefault();
        const module = modules[moduleIndex];
        byId("moduleSelect").value = module;
        setActionOptions(module);
        renderActionBar(module);
        byId("actionSelect").value = ACTIONS[module][0];
        openSelectedView();
      }
      return;
    }

    const module = byId("moduleSelect").value;
    const action = byId("actionSelect").value;
    const actions = ACTIONS[module] || [];
    const index = actions.indexOf(action);

    if (event.key === "ArrowRight" && index >= 0 && index < actions.length - 1) {
      event.preventDefault();
      byId("actionSelect").value = actions[index + 1];
      openSelectedView();
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      byId("actionSelect").value = actions[index - 1];
      openSelectedView();
    }
  });
}

function renderActionBar(module) {
  const root = byId("actionBar");
  if (!root) {
    return;
  }
  root.innerHTML = ACTIONS[module]
    .map((action) => `<button class="tab workspace-chip action-chip" data-action="${action}">${formatTitle(action)}</button>`)
    .join("");

  root.querySelectorAll(".action-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      byId("actionSelect").value = btn.dataset.action;
      openSelectedView();
    });
  });
}

function renderModuleBar() {
  const root = byId("moduleBar");
  if (!root) {
    return;
  }
  root.innerHTML = Object.keys(ACTIONS)
    .map((module) => `<button class="tab workspace-chip module-chip" data-module="${module}">${formatTitle(module)}</button>`)
    .join("");

  root.querySelectorAll(".module-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      byId("moduleSelect").value = btn.dataset.module;
      setActionOptions(btn.dataset.module);
      byId("actionSelect").value = ACTIONS[btn.dataset.module][0];
      renderActionBar(btn.dataset.module);
      openSelectedView();
    });
  });
}

function setActiveWorkspaceChips(module, action) {
  document.querySelectorAll(".module-chip").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.module === module);
  });
  document.querySelectorAll(".action-chip").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.action === action);
  });
}

function setWizardStep(prefix, stepNo) {
  document.querySelectorAll(`[id^="${prefix}Step"]`).forEach((el) => el.classList.remove("is-active"));
  document.querySelectorAll(`#${prefix}WizardNav .wizard-tab`).forEach((el) => el.classList.remove("is-active"));

  const stepEl = byId(`${prefix}Step${stepNo}`);
  if (stepEl) {
    stepEl.classList.add("is-active");
  }
  const tabEl = document.querySelector(`#${prefix}WizardNav .wizard-tab[data-target="${prefix}Step${stepNo}"]`);
  if (tabEl) {
    tabEl.classList.add("is-active");
  }
}

function buildInvoiceReviewLines() {
  return (state.invoiceDraftLines.length ? state.invoiceDraftLines : previewInvoiceLines()).map((line) => {
    const item = state.items.find((i) => i.id === line.item_id);
    return {
      item_label: line.item_label || (item ? `${item.sku} - ${item.name}` : String(line.item_id)),
      qty: line.qty,
      unit_price: line.unit_price,
      line_total: line.line_total || (Number(line.qty) * Number(line.unit_price)).toFixed(2),
    };
  });
}

function buildOrderReviewLines() {
  return (state.orderDraftLines.length ? state.orderDraftLines : previewOrderLines()).map((line) => {
    const item = state.items.find((i) => i.id === line.item_id);
    return {
      item_label: line.item_label || (item ? `${item.sku} - ${item.name}` : String(line.item_id)),
      qty: line.qty,
      unit_price: line.unit_price,
      line_total: line.line_total || (Number(line.qty) * Number(line.unit_price)).toFixed(2),
    };
  });
}

function updateInvoiceReview() {
  const lines = buildInvoiceReviewLines();
  const totals = computeDraftTotals(lines);
  const partyId = Number(byId("invoicePartyId")?.value || 0);
  const party = state.parties.find((p) => p.id === partyId);
  byId("invoiceReviewMeta").textContent = JSON.stringify(
    {
      party: party ? `${party.name} (${party.party_type})` : "Not selected",
      invoice_date: byId("invoiceDate")?.value || "",
      line_count: lines.length,
    },
    null,
    2
  );
  renderSummary("invoiceReviewSummary", {
    Subtotal: formatMoney(totals.subtotal),
    Tax: formatMoney(totals.tax_total),
    GrandTotal: formatMoney(totals.grand_total),
  });
  renderReadOnlyLines("invoiceReviewLinesTable", lines);
}

function updateOrderReview() {
  const lines = buildOrderReviewLines();
  const totals = computeDraftTotals(lines);
  const partyId = Number(byId("orderPartyId")?.value || 0);
  const party = state.parties.find((p) => p.id === partyId);
  byId("orderReviewMeta").textContent = JSON.stringify(
    {
      party: party ? `${party.name} (${party.party_type})` : "Not selected",
      line_count: lines.length,
    },
    null,
    2
  );
  renderSummary("orderReviewSummary", {
    Subtotal: formatMoney(totals.subtotal),
    Tax: formatMoney(totals.tax_total),
    GrandTotal: formatMoney(totals.grand_total),
  });
  renderReadOnlyLines("orderReviewLinesTable", lines);
}

function openSelectedView() {
  const module = byId("moduleSelect").value;
  const action = byId("actionSelect").value;
  if (!confirmNavigationIfDirty(module, action)) {
    return;
  }
  document.querySelectorAll(".action-view").forEach((el) => el.classList.remove("is-active"));
  const target = byId(`view-${module}-${action}`);
  if (target) {
    target.classList.add("is-active");
    updateViewMeta(target.id, module, action);
  }
  setViewFeedback("");
  updateCurrentViewBadge(module, action);
  setActiveWorkspaceChips(module, action);
  state.currentModule = module;
  state.currentAction = action;
  sessionStorage.setItem("workspace_module", module);
  sessionStorage.setItem("workspace_action", action);
  if (module === "invoice" && action === "create") {
    setWizardStep("invoiceCreate", 1);
    updateInvoiceReview();
  }
  if (module === "order" && action === "create") {
    setWizardStep("orderCreate", 1);
    updateOrderReview();
  }
  if (!state.isInitializing && module === "invoice") {
    execute(loadInvoices, "Invoices refreshed.");
  }
  if (!state.isInitializing && module === "order") {
    execute(loadOrders, "Sales orders refreshed.");
  }
  if (!state.isInitializing && module === "delivery") {
    execute(loadDeliveries, "Deliveries refreshed.");
  }
  if (!state.isInitializing && module === "payment") {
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
  setSelectOptions(
    selectId,
    data.map((p) => ({
      value: p.id,
      label: `${p.name} (${p.party_type})`,
    }))
  );
}

function renderPartyTables() {
  const q = state.partySearch.trim().toLowerCase();
  const rows = !q
    ? state.parties
    : state.parties.filter((p) =>
      String(p.name || "").toLowerCase().includes(q)
      || String(p.party_type || "").toLowerCase().includes(q)
      || String(p.tax_id || "").toLowerCase().includes(q)
    );
  renderDeleteTable("partiesTable", ["id", "name", "party_type", "tax_id", "Actions"], rows, deleteParty);
  renderDeleteTable("partiesDeleteTable", ["id", "name", "party_type", "tax_id", "Actions"], rows, deleteParty);
}

function fillItemSelect(selectId) {
  const el = byId(selectId);
  if (!el) {
    return;
  }
  setSelectOptions(
    selectId,
    state.items.map((i) => ({
      value: i.id,
      label: `${i.sku} - ${i.name}`,
    }))
  );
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
  updateInvoiceReview();
}

function updateEditInvoiceDraftSummary() {
  const totals = computeDraftTotals(previewEditInvoiceLines());
  renderSummary("editInvoiceDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
}

function updateOrderDraftSummary() {
  const totals = computeDraftTotals(previewOrderLines());
  renderSummary("orderDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
  updateOrderReview();
}

function updateEditOrderDraftSummary() {
  const totals = computeDraftTotals(previewEditOrderLines());
  renderSummary("editOrderDraftSummary", { Subtotal: formatMoney(totals.subtotal), Tax: formatMoney(totals.tax_total), GrandTotal: formatMoney(totals.grand_total) });
}

async function loadParties() {
  state.parties = await request("GET", "/parties");
  renderPartyTables();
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

function renderItemTables() {
  const q = state.itemSearch.trim().toLowerCase();
  const rows = !q
    ? state.items
    : state.items.filter((i) =>
      String(i.sku || "").toLowerCase().includes(q)
      || String(i.name || "").toLowerCase().includes(q)
    );
  renderDeleteTable("itemsTable", ["id", "sku", "name", "sales_price", "stock_qty", "Actions"], rows, deleteItem);
  renderDeleteTable("itemsDeleteTable", ["id", "sku", "name", "sales_price", "stock_qty", "Actions"], rows, deleteItem);
}

async function createParty() {
  const name = byId("partyName").value.trim();
  if (!name) {
    showFieldError("partyName", "Party name is required");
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
  if (!partyId) {
    showFieldError("editPartyId", "Select a party");
    throw new Error("Select a party and provide a name");
  }
  if (!byId("editPartyName").value.trim()) {
    showFieldError("editPartyName", "Party name is required");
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
  if (!window.confirm(`Delete party ${id}? This cannot be undone.`)) {
    return;
  }
  await request("DELETE", `/parties/${id}`);
  await loadParties();
  setStatus(`Party ${id} deleted.`);
}

async function loadItems() {
  state.items = await request("GET", "/items");
  renderItemTables();
  ["editItemId", "invoiceItemId", "editInvoiceItemId", "orderItemId", "editOrderItemId"].forEach(fillItemSelect);
  loadSelectedItemForEdit();
  suggestUnitPrices();
}

async function createItem() {
  const sku = byId("itemSku").value.trim();
  const name = byId("itemName").value.trim();
  if (!sku) {
    showFieldError("itemSku", "SKU is required");
    throw new Error("SKU and name are required");
  }
  if (!name) {
    showFieldError("itemName", "Item name is required");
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
  if (!itemId) {
    showFieldError("editItemId", "Select an item");
    throw new Error("Select an item and provide SKU and name");
  }
  if (!byId("editItemSku").value.trim()) {
    showFieldError("editItemSku", "SKU is required");
    throw new Error("Select an item and provide SKU and name");
  }
  if (!byId("editItemName").value.trim()) {
    showFieldError("editItemName", "Item name is required");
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
  if (!window.confirm(`Delete item ${id}? This cannot be undone.`)) {
    return;
  }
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
  if (!itemId) {
    showFieldError("invoiceItemId", "Select an item");
    throw new Error("Invoice line requires valid item, qty and price");
  }
  if (qty <= 0) {
    showFieldError("invoiceQty", "Qty must be greater than 0");
    throw new Error("Invoice line requires valid item, qty and price");
  }
  if (unitPrice < 0) {
    showFieldError("invoiceUnitPrice", "Unit price cannot be negative");
    throw new Error("Invoice line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.invoiceDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  setDirty("invoiceCreate", true);
  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  updateInvoiceDraftSummary();
}

function removeInvoiceLine(index) {
  state.invoiceDraftLines.splice(index, 1);
  setDirty("invoiceCreate", state.invoiceDraftLines.length > 0);
  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  updateInvoiceDraftSummary();
}

function clearInvoiceLines() {
  state.invoiceDraftLines = [];
  setDirty("invoiceCreate", false);
  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  updateInvoiceDraftSummary();
}

function addEditInvoiceLine() {
  const itemId = Number(byId("editInvoiceItemId").value);
  const qty = Number(byId("editInvoiceQty").value);
  const unitPrice = Number(byId("editInvoiceUnitPrice").value);
  if (!itemId) {
    showFieldError("editInvoiceItemId", "Select an item");
    throw new Error("Invoice line requires valid item, qty and price");
  }
  if (qty <= 0) {
    showFieldError("editInvoiceQty", "Qty must be greater than 0");
    throw new Error("Invoice line requires valid item, qty and price");
  }
  if (unitPrice < 0) {
    showFieldError("editInvoiceUnitPrice", "Unit price cannot be negative");
    throw new Error("Invoice line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.editInvoiceDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  setDirty("invoiceEdit", true);
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

function removeEditInvoiceLine(index) {
  state.editInvoiceDraftLines.splice(index, 1);
  setDirty("invoiceEdit", true);
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

function clearEditInvoiceLines() {
  state.editInvoiceDraftLines = [];
  setDirty("invoiceEdit", true);
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

function addOrderLine() {
  const itemId = Number(byId("orderItemId").value);
  const qty = Number(byId("orderQty").value);
  const unitPrice = Number(byId("orderUnitPrice").value);
  if (!itemId) {
    showFieldError("orderItemId", "Select an item");
    throw new Error("Order line requires valid item, qty and price");
  }
  if (qty <= 0) {
    showFieldError("orderQty", "Qty must be greater than 0");
    throw new Error("Order line requires valid item, qty and price");
  }
  if (unitPrice < 0) {
    showFieldError("orderUnitPrice", "Unit price cannot be negative");
    throw new Error("Order line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.orderDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  setDirty("orderCreate", true);
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  updateOrderDraftSummary();
}

function removeOrderLine(index) {
  state.orderDraftLines.splice(index, 1);
  setDirty("orderCreate", state.orderDraftLines.length > 0);
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  updateOrderDraftSummary();
}

function clearOrderLines() {
  state.orderDraftLines = [];
  setDirty("orderCreate", false);
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  updateOrderDraftSummary();
}

function addEditOrderLine() {
  const itemId = Number(byId("editOrderItemId").value);
  const qty = Number(byId("editOrderQty").value);
  const unitPrice = Number(byId("editOrderUnitPrice").value);
  if (!itemId) {
    showFieldError("editOrderItemId", "Select an item");
    throw new Error("Order line requires valid item, qty and price");
  }
  if (qty <= 0) {
    showFieldError("editOrderQty", "Qty must be greater than 0");
    throw new Error("Order line requires valid item, qty and price");
  }
  if (unitPrice < 0) {
    showFieldError("editOrderUnitPrice", "Unit price cannot be negative");
    throw new Error("Order line requires valid item, qty and price");
  }
  const item = state.items.find((i) => i.id === itemId);
  state.editOrderDraftLines.push({ item_id: itemId, qty, unit_price: unitPrice, item_label: item ? `${item.sku} - ${item.name}` : String(itemId), line_total: (qty * unitPrice).toFixed(2) });
  setDirty("orderEdit", true);
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

function removeEditOrderLine(index) {
  state.editOrderDraftLines.splice(index, 1);
  setDirty("orderEdit", true);
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

function clearEditOrderLines() {
  state.editOrderDraftLines = [];
  setDirty("orderEdit", true);
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

async function createInvoice() {
  const lines = state.invoiceDraftLines.length ? state.invoiceDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : [{ item_id: Number(byId("invoiceItemId").value), qty: Number(byId("invoiceQty").value), unit_price: Number(byId("invoiceUnitPrice").value) }];
  if (!Number(byId("invoicePartyId").value)) {
    showFieldError("invoicePartyId", "Party is required");
    throw new Error("Invoice header is incomplete");
  }
  if (!byId("invoiceDate").value) {
    showFieldError("invoiceDate", "Invoice date is required");
    throw new Error("Invoice header is incomplete");
  }
  if (!lines.length) {
    showFieldError("invoiceQty", "Add at least one line");
    throw new Error("Add at least one invoice line");
  }
  const inv = await request("POST", "/invoices", { party_id: Number(byId("invoicePartyId").value), invoice_date: byId("invoiceDate").value, lines });
  setStatus(`Invoice ${inv.id} created.`);
  clearInvoiceLines();
  setDirty("invoiceCreate", false);
  setWizardStep("invoiceCreate", 3);
  state.latestCreatedInvoiceId = inv.id;
  state.selectedInvoiceId = inv.id;
  updateInvoiceReview();
  await loadInvoices();
  renderInvoiceBillPreviews();
}

async function createOrder() {
  const lines = state.orderDraftLines.length ? state.orderDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : [{ item_id: Number(byId("orderItemId").value), qty: Number(byId("orderQty").value), unit_price: Number(byId("orderUnitPrice").value) }];
  if (!Number(byId("orderPartyId").value)) {
    showFieldError("orderPartyId", "Party is required");
    throw new Error("Order header is incomplete");
  }
  if (!lines.length) {
    showFieldError("orderQty", "Add at least one line");
    throw new Error("Add at least one order line");
  }
  const order = await request("POST", "/sales-orders", { party_id: Number(byId("orderPartyId").value), lines });
  setStatus(`Sales order ${order.id} created.`);
  clearOrderLines();
  setDirty("orderCreate", false);
  setWizardStep("orderCreate", 1);
  updateOrderReview();
  await loadOrders();
}

async function loadInvoices() {
  state.invoices = await request("GET", "/invoices");
  fillInvoiceEditSelect();
  renderDeleteTable("invoicesDeleteTable", ["id", "party_id", "invoice_date", "status", "Actions"], state.invoices, cancelInvoice, "Cancel");
  renderInvoiceList();
  refreshReceiptInvoiceOptions();
  const selectedId = Number(state.selectedInvoiceId || state.latestCreatedInvoiceId || 0);
  if (selectedId && findInvoiceById(selectedId)) {
    showInvoiceDetail(selectedId);
  } else {
    renderInvoiceBillPreviews();
  }
}

function fillInvoiceEditSelect() {
  const el = byId("editInvoiceId");
  if (!el) {
    return;
  }
  setSelectOptions(
    "editInvoiceId",
    state.invoices.map((x) => ({ value: x.id, label: `#${x.id} | ${x.invoice_date} | ${x.status}` }))
  );
  loadSelectedInvoiceForEdit();
}

function loadSelectedInvoiceForEdit() {
  const id = Number(byId("editInvoiceId")?.value || 0);
  const inv = state.invoices.find((x) => x.id === id);
  if (!inv) {
    state.editInvoiceDraftLines = [];
    setDirty("invoiceEdit", false);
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
  setDirty("invoiceEdit", false);
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  updateEditInvoiceDraftSummary();
}

async function updateInvoiceAction() {
  const id = Number(byId("editInvoiceId").value);
  const party_id = Number(byId("editInvoicePartyId").value);
  const invoice_date = byId("editInvoiceDate").value;
  const lines = state.editInvoiceDraftLines.length ? state.editInvoiceDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : previewEditInvoiceLines().map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price }));
  if (!id) {
    showFieldError("editInvoiceId", "Select an invoice");
    throw new Error("Invoice edit requires invoice, party, date and at least one line");
  }
  if (!party_id) {
    showFieldError("editInvoicePartyId", "Party is required");
    throw new Error("Invoice edit requires invoice, party, date and at least one line");
  }
  if (!invoice_date) {
    showFieldError("editInvoiceDate", "Invoice date is required");
    throw new Error("Invoice edit requires invoice, party, date and at least one line");
  }
  if (!lines.length) {
    showFieldError("editInvoiceQty", "Add at least one line");
    throw new Error("Invoice edit requires invoice, party, date and at least one line");
  }
  await request("PUT", `/invoices/${id}`, { party_id, invoice_date, lines });
  setDirty("invoiceEdit", false);
  await loadInvoices();
}

async function cancelInvoice(id) {
  if (!window.confirm(`Cancel invoice ${id}? This action posts a reversal.`)) {
    return;
  }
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
  setSelectOptions(
    "editOrderId",
    state.orders.map((x) => {
      const party = state.parties.find((p) => p.id === x.party_id);
      return { value: x.id, label: `#${x.id} | ${party ? party.name : `Party ${x.party_id}`} | ${x.status}` };
    })
  );
  loadSelectedOrderForEdit();
}

function loadSelectedOrderForEdit() {
  const id = Number(byId("editOrderId")?.value || 0);
  const order = state.orders.find((x) => x.id === id);
  if (!order) {
    state.editOrderDraftLines = [];
    setDirty("orderEdit", false);
    renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
    updateEditOrderDraftSummary();
    return;
  }
  byId("editOrderPartyId").value = String(order.party_id);
  state.editOrderDraftLines = (order.lines || []).map((l) => {
    const item = state.items.find((i) => i.id === l.item_id);
    return { item_id: l.item_id, qty: l.qty, unit_price: l.unit_price, item_label: item ? `${item.sku} - ${item.name}` : String(l.item_id), line_total: (Number(l.qty) * Number(l.unit_price)).toFixed(2) };
  });
  setDirty("orderEdit", false);
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  updateEditOrderDraftSummary();
}

async function updateOrderAction() {
  const id = Number(byId("editOrderId").value);
  const party_id = Number(byId("editOrderPartyId").value);
  const lines = state.editOrderDraftLines.length ? state.editOrderDraftLines.map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price })) : previewEditOrderLines().map((l) => ({ item_id: l.item_id, qty: l.qty, unit_price: l.unit_price }));
  if (!id) {
    showFieldError("editOrderId", "Select an order");
    throw new Error("Order edit requires order, party and lines");
  }
  if (!party_id) {
    showFieldError("editOrderPartyId", "Party is required");
    throw new Error("Order edit requires order, party and lines");
  }
  if (!lines.length) {
    showFieldError("editOrderQty", "Add at least one line");
    throw new Error("Order edit requires order, party and lines");
  }
  await request("PUT", `/sales-orders/${id}`, { party_id, lines });
  setDirty("orderEdit", false);
  await loadOrders();
}

async function cancelOrder(id) {
  if (!window.confirm(`Cancel sales order ${id}?`)) {
    return;
  }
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
<<<<<<< HEAD
  byId("invoiceDetail").innerHTML = renderInvoiceDetail(row);
=======
  byId("invoiceDetail").textContent = row ? JSON.stringify(row, null, 2) : "Invoice not found.";
  renderInvoiceBillPreviews();
>>>>>>> 6e185ffb7a51973d22e3f9c6144c159275b42c35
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
  setSelectOptions(
    "deliveryOrderId",
    openOrders.map((o) => {
      const party = state.parties.find((p) => p.id === o.party_id);
      return { value: o.id, label: `#${o.id} | ${party ? party.name : `Party ${o.party_id}`} | ${o.status}` };
    }),
    "No open sales orders"
  );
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
  if (!sales_order_id) {
    showFieldError("deliveryOrderId", "Sales order is required");
    throw new Error("Select sales order and delivery date");
  }
  if (!delivery_date) {
    showFieldError("deliveryDate", "Delivery date is required");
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
    showFieldError("deliveryDate", "Enter at least one delivery quantity");
    throw new Error("Enter at least one delivery qty");
  }
  const delivery = await request("POST", "/deliveries/from-sales-order", { sales_order_id, delivery_date, lines });
  await loadDeliveries();
  await loadOrders();
  setStatus(`Delivery ${delivery.id} created.`);
}

async function cancelDelivery(id) {
  if (!window.confirm(`Cancel delivery ${id}? Stock and status will be adjusted.`)) {
    return;
  }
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
  setSelectOptions(
    "receiptInvoiceId",
    openInvoices.map((inv) => ({ value: inv.id, label: `#${inv.id} | Outstanding ${formatMoney(computeInvoiceOutstanding(inv.id))}` })),
    "No open invoices for selected customer"
  );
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
  setSelectOptions(
    "supplierBillId",
    openBills.map((bill) => ({ value: bill.id, label: `#${bill.id} | Outstanding ${formatMoney(computeBillOutstanding(bill.id))}` })),
    "No open purchase bills for selected supplier"
  );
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
  if (!invoice_id) {
    showFieldError("receiptInvoiceId", "Select an invoice");
    throw new Error("Select invoice and allocation amount");
  }
  if (allocated_amount <= 0) {
    showFieldError("receiptAllocAmount", "Allocation must be greater than 0");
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
  setDirty("receipt", true);
  refreshReceiptInvoiceOptions();
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  updateReceiptSummary();
}

function clearReceiptAllocations() {
  state.receiptDraftAllocations = [];
  setDirty("receipt", false);
  refreshReceiptInvoiceOptions();
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  updateReceiptSummary();
}

function addSupplierAllocation() {
  const purchase_bill_id = Number(byId("supplierBillId").value);
  const allocated_amount = Number(byId("supplierAllocAmount").value);
  if (!purchase_bill_id) {
    showFieldError("supplierBillId", "Select a purchase bill");
    throw new Error("Select purchase bill and allocation amount");
  }
  if (allocated_amount <= 0) {
    showFieldError("supplierAllocAmount", "Allocation must be greater than 0");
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
  setDirty("supplier", true);
  refreshSupplierBillOptions();
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
  updateSupplierSummary();
}

function clearSupplierAllocations() {
  state.supplierDraftAllocations = [];
  setDirty("supplier", false);
  refreshSupplierBillOptions();
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
  updateSupplierSummary();
}

async function createReceipt() {
  const party_id = Number(byId("receiptPartyId").value);
  const amount = Number(byId("receiptAmount").value);
  if (!party_id) {
    showFieldError("receiptPartyId", "Customer is required");
    throw new Error("Receipt requires party and positive amount");
  }
  if (amount <= 0) {
    showFieldError("receiptAmount", "Amount must be greater than 0");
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
  setDirty("receipt", false);
  await loadPaymentsAndBills();
  setStatus(`Receipt ${payment.id} created.`);
}

async function createSupplierPayment() {
  const party_id = Number(byId("supplierPartyId").value);
  const amount = Number(byId("supplierPaymentAmount").value);
  if (!party_id) {
    showFieldError("supplierPartyId", "Supplier is required");
    throw new Error("Supplier payment requires party and positive amount");
  }
  if (amount <= 0) {
    showFieldError("supplierPaymentAmount", "Amount must be greater than 0");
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
  setDirty("supplier", false);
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
  byId("densitySelect").addEventListener("change", () => {
    applyDensity(byId("densitySelect").value);
  });
  byId("moduleSelect").addEventListener("change", () => {
    setActionOptions(byId("moduleSelect").value);
    renderActionBar(byId("moduleSelect").value);
    openSelectedView();
  });
  byId("openActionBtn").addEventListener("click", openSelectedView);

  bindSelectSearch("invoicePartySearch", "invoicePartyId");
  bindSelectSearch("invoiceItemSearch", "invoiceItemId");
  bindSelectSearch("editInvoicePartySearch", "editInvoicePartyId");
  bindSelectSearch("editInvoiceItemSearch", "editInvoiceItemId");
  bindSelectSearch("orderPartySearch", "orderPartyId");
  bindSelectSearch("orderItemSearch", "orderItemId");
  bindSelectSearch("editOrderPartySearch", "editOrderPartyId");
  bindSelectSearch("editOrderItemSearch", "editOrderItemId");
  bindSelectSearch("deliveryOrderSearch", "deliveryOrderId");
  bindSelectSearch("receiptPartySearch", "receiptPartyId");
  bindSelectSearch("receiptInvoiceSearch", "receiptInvoiceId");
  bindSelectSearch("supplierPartySearch", "supplierPartyId");
  bindSelectSearch("supplierBillSearch", "supplierBillId");
  document.querySelectorAll("#invoiceCreateWizardNav .wizard-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const stepNo = Number((btn.dataset.target || "").replace("invoiceCreateStep", ""));
      if (stepNo) {
        setWizardStep("invoiceCreate", stepNo);
      }
    });
  });
  document.querySelectorAll("#orderCreateWizardNav .wizard-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const stepNo = Number((btn.dataset.target || "").replace("orderCreateStep", ""));
      if (stepNo) {
        setWizardStep("orderCreate", stepNo);
      }
    });
  });

  byId("invoiceToStep2Btn").addEventListener("click", () => execute(async () => {
    if (!Number(byId("invoicePartyId").value) || !byId("invoiceDate").value) {
      throw new Error("Please complete invoice header first");
    }
    setWizardStep("invoiceCreate", 2);
  }, "Invoice header saved."));
  byId("invoiceBackToStep1Btn").addEventListener("click", () => setWizardStep("invoiceCreate", 1));
  byId("invoiceToStep3Btn").addEventListener("click", () => execute(async () => {
    const lines = state.invoiceDraftLines.length ? state.invoiceDraftLines : previewInvoiceLines();
    if (!lines.length) {
      throw new Error("Add at least one invoice line before review");
    }
    updateInvoiceReview();
    setWizardStep("invoiceCreate", 3);
  }, "Invoice review ready."));
  byId("invoiceBackToStep2Btn").addEventListener("click", () => setWizardStep("invoiceCreate", 2));

  byId("orderToStep2Btn").addEventListener("click", () => execute(async () => {
    if (!Number(byId("orderPartyId").value)) {
      throw new Error("Please select party first");
    }
    setWizardStep("orderCreate", 2);
  }, "Order header saved."));
  byId("orderBackToStep1Btn").addEventListener("click", () => setWizardStep("orderCreate", 1));
  byId("orderToStep3Btn").addEventListener("click", () => execute(async () => {
    const lines = state.orderDraftLines.length ? state.orderDraftLines : previewOrderLines();
    if (!lines.length) {
      throw new Error("Add at least one order line before review");
    }
    updateOrderReview();
    setWizardStep("orderCreate", 3);
  }, "Order review ready."));
  byId("orderBackToStep2Btn").addEventListener("click", () => setWizardStep("orderCreate", 2));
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
  byId("clearInvoiceLinesBtn").addEventListener("click", () => execute(async () => {
    if (!window.confirm("Clear all draft invoice lines?")) {
      return;
    }
    clearInvoiceLines();
  }, "Invoice lines cleared."));
  byId("addEditInvoiceLineBtn").addEventListener("click", () => execute(async () => addEditInvoiceLine(), "Invoice edit line added."));
  byId("clearEditInvoiceLinesBtn").addEventListener("click", () => execute(async () => {
    if (!window.confirm("Clear all editable invoice lines?")) {
      return;
    }
    clearEditInvoiceLines();
  }, "Invoice edit lines cleared."));
  byId("addOrderLineBtn").addEventListener("click", () => execute(async () => addOrderLine(), "Order line added."));
  byId("clearOrderLinesBtn").addEventListener("click", () => execute(async () => {
    if (!window.confirm("Clear all draft order lines?")) {
      return;
    }
    clearOrderLines();
  }, "Order lines cleared."));
  byId("addEditOrderLineBtn").addEventListener("click", () => execute(async () => addEditOrderLine(), "Order edit line added."));
  byId("clearEditOrderLinesBtn").addEventListener("click", () => execute(async () => {
    if (!window.confirm("Clear all editable order lines?")) {
      return;
    }
    clearEditOrderLines();
  }, "Order edit lines cleared."));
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
  byId("clearReceiptAllocBtn").addEventListener("click", () => execute(async () => {
    if (!window.confirm("Clear all receipt allocations?")) {
      return;
    }
    clearReceiptAllocations();
  }, "Allocations cleared."));
  byId("createReceiptBtn").addEventListener("click", () => execute(createReceipt, "Receipt created."));
  byId("addSupplierAllocBtn").addEventListener("click", () => execute(async () => addSupplierAllocation(), "Allocation added."));
  byId("clearSupplierAllocBtn").addEventListener("click", () => execute(async () => {
    if (!window.confirm("Clear all supplier allocations?")) {
      return;
    }
    clearSupplierAllocations();
  }, "Allocations cleared."));
  byId("createSupplierPaymentBtn").addEventListener("click", () => execute(createSupplierPayment, "Supplier payment created."));

  const applyPartySearch = (value) => {
    state.partySearch = value;
    if (byId("partySearchInput").value !== value) {
      byId("partySearchInput").value = value;
    }
    if (byId("partyDeleteSearchInput").value !== value) {
      byId("partyDeleteSearchInput").value = value;
    }
    renderPartyTables();
  };
  byId("partySearchInput").addEventListener("input", () => applyPartySearch(byId("partySearchInput").value));
  byId("partyDeleteSearchInput").addEventListener("input", () => applyPartySearch(byId("partyDeleteSearchInput").value));

  const applyItemSearch = (value) => {
    state.itemSearch = value;
    if (byId("itemSearchInput").value !== value) {
      byId("itemSearchInput").value = value;
    }
    if (byId("itemDeleteSearchInput").value !== value) {
      byId("itemDeleteSearchInput").value = value;
    }
    renderItemTables();
  };
  byId("itemSearchInput").addEventListener("input", () => applyItemSearch(byId("itemSearchInput").value));
  byId("itemDeleteSearchInput").addEventListener("input", () => applyItemSearch(byId("itemDeleteSearchInput").value));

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

<<<<<<< HEAD
  byId("printInvoiceDetailBtn").addEventListener("click", () => printHtmlDetail("Invoice Detail", byId("invoiceDetail").innerHTML || "<div>No detail selected.</div>"));
=======
  const refreshBillPreviewFromControls = () => {
    const settings = currentBillSignatureSettings();
    const branding = currentBillBrandingSettings();
    syncInvoiceSignatureControls(settings.includeSignature, settings.signerName);
    syncInvoiceBrandingControls(branding);
    renderInvoiceBillPreviews();
  };
  byId("invoiceBillSignatureToggle")?.addEventListener("change", refreshBillPreviewFromControls);
  byId("invoiceCreateSignatureToggle")?.addEventListener("change", refreshBillPreviewFromControls);
  byId("invoiceBillSignatureName")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceCreateSignatureName")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceBillCompanyName")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceCreateCompanyName")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceBillCompanyTaxId")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceCreateCompanyTaxId")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceBillCompanyAddress")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceCreateCompanyAddress")?.addEventListener("input", refreshBillPreviewFromControls);
  byId("invoiceBillSignatureImage")?.addEventListener("change", () => execute(async () => {
    const file = byId("invoiceBillSignatureImage")?.files?.[0] || byId("invoiceCreateSignatureImage")?.files?.[0] || null;
    const dataUrl = await readSignatureImageFile(file);
    applySignatureImageData(dataUrl);
  }, "Signature image loaded."));
  byId("invoiceCreateSignatureImage")?.addEventListener("change", () => execute(async () => {
    const file = byId("invoiceCreateSignatureImage")?.files?.[0] || byId("invoiceBillSignatureImage")?.files?.[0] || null;
    const dataUrl = await readSignatureImageFile(file);
    applySignatureImageData(dataUrl);
  }, "Signature image loaded."));
  byId("clearInvoiceBillSignatureImageBtn")?.addEventListener("click", () => execute(async () => {
    byId("invoiceBillSignatureImage").value = "";
    byId("invoiceCreateSignatureImage").value = "";
    applySignatureImageData("");
  }, "Signature image cleared."));
  byId("clearInvoiceCreateSignatureImageBtn")?.addEventListener("click", () => execute(async () => {
    byId("invoiceBillSignatureImage").value = "";
    byId("invoiceCreateSignatureImage").value = "";
    applySignatureImageData("");
  }, "Signature image cleared."));

  byId("printInvoiceBillBtn")?.addEventListener("click", () => execute(async () => {
    const invoice = findInvoiceById(Number(state.selectedInvoiceId || 0));
    printInvoiceBill(invoice);
  }, "Invoice bill sent to printer."));
  byId("printCreatedInvoiceBtn")?.addEventListener("click", () => execute(async () => {
    const invoice = findInvoiceById(Number(state.latestCreatedInvoiceId || state.selectedInvoiceId || 0));
    printInvoiceBill(invoice);
  }, "Invoice bill sent to printer."));
  byId("downloadInvoicePdfBtn")?.addEventListener("click", () => execute(async () => {
    const invoice = findInvoiceById(Number(state.selectedInvoiceId || 0));
    downloadInvoiceBillPdf(invoice);
  }, "PDF dialog opened. Choose Save as PDF."));
  byId("downloadCreatedInvoicePdfBtn")?.addEventListener("click", () => execute(async () => {
    const invoice = findInvoiceById(Number(state.latestCreatedInvoiceId || state.selectedInvoiceId || 0));
    downloadInvoiceBillPdf(invoice);
  }, "PDF dialog opened. Choose Save as PDF."));
  byId("saveInvoiceBrandingBtn")?.addEventListener("click", () => execute(saveCompanyProfile, "Company branding saved."));
  byId("saveInvoiceCreateBrandingBtn")?.addEventListener("click", () => execute(saveCompanyProfile, "Company branding saved."));

  byId("printInvoiceDetailBtn").addEventListener("click", () => printDetail("Invoice Detail", byId("invoiceDetail").textContent || "No detail selected."));
>>>>>>> 6e185ffb7a51973d22e3f9c6144c159275b42c35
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

  byId("invoicePartyId").addEventListener("change", () => setDirty("invoiceCreate", true));
  byId("invoiceDate").addEventListener("change", () => setDirty("invoiceCreate", true));
  byId("orderPartyId").addEventListener("change", () => setDirty("orderCreate", true));
  byId("editInvoicePartyId").addEventListener("change", () => setDirty("invoiceEdit", true));
  byId("editInvoiceDate").addEventListener("change", () => setDirty("invoiceEdit", true));
  byId("editOrderPartyId").addEventListener("change", () => setDirty("orderEdit", true));
  byId("receiptPartyId").addEventListener("change", () => setDirty("receipt", true));
  byId("receiptDate").addEventListener("change", () => setDirty("receipt", true));
  byId("receiptAmount").addEventListener("input", () => setDirty("receipt", true));
  byId("receiptMode").addEventListener("input", () => setDirty("receipt", true));
  byId("receiptReference").addEventListener("input", () => setDirty("receipt", true));
  byId("supplierPartyId").addEventListener("change", () => setDirty("supplier", true));
  byId("supplierPaymentDate").addEventListener("change", () => setDirty("supplier", true));
  byId("supplierPaymentAmount").addEventListener("input", () => setDirty("supplier", true));
  byId("supplierPaymentMode").addEventListener("input", () => setDirty("supplier", true));
  byId("supplierPaymentReference").addEventListener("input", () => setDirty("supplier", true));

  document.querySelectorAll("input, select, textarea").forEach((el) => {
    const handler = () => {
      if (el.id) {
        clearFieldError(el.id);
      }
    };
    el.addEventListener("input", handler);
    el.addEventListener("change", handler);
  });

  window.addEventListener("beforeunload", (event) => {
    if (!hasUnsavedDrafts()) {
      return;
    }
    event.preventDefault();
    event.returnValue = "";
  });

  byId("invoiceItemId").addEventListener("change", suggestUnitPrices);
  byId("editInvoiceItemId").addEventListener("change", suggestUnitPrices);
  byId("orderItemId").addEventListener("change", suggestUnitPrices);
  byId("editOrderItemId").addEventListener("change", suggestUnitPrices);
  byId("invoicePartyId").addEventListener("change", updateInvoiceReview);
  byId("invoiceDate").addEventListener("change", updateInvoiceReview);
  byId("orderPartyId").addEventListener("change", updateOrderReview);

  byId("invoiceItemId").addEventListener("change", updateInvoiceDraftSummary);
  byId("invoiceItemId").addEventListener("change", () => setDirty("invoiceCreate", true));
  byId("invoiceQty").addEventListener("input", updateInvoiceDraftSummary);
  byId("invoiceQty").addEventListener("input", () => setDirty("invoiceCreate", true));
  byId("invoiceUnitPrice").addEventListener("input", updateInvoiceDraftSummary);
  byId("invoiceUnitPrice").addEventListener("input", () => setDirty("invoiceCreate", true));
  byId("editInvoiceItemId").addEventListener("change", updateEditInvoiceDraftSummary);
  byId("editInvoiceItemId").addEventListener("change", () => setDirty("invoiceEdit", true));
  byId("editInvoiceQty").addEventListener("input", updateEditInvoiceDraftSummary);
  byId("editInvoiceQty").addEventListener("input", () => setDirty("invoiceEdit", true));
  byId("editInvoiceUnitPrice").addEventListener("input", updateEditInvoiceDraftSummary);
  byId("editInvoiceUnitPrice").addEventListener("input", () => setDirty("invoiceEdit", true));
  byId("orderItemId").addEventListener("change", updateOrderDraftSummary);
  byId("orderItemId").addEventListener("change", () => setDirty("orderCreate", true));
  byId("orderQty").addEventListener("input", updateOrderDraftSummary);
  byId("orderQty").addEventListener("input", () => setDirty("orderCreate", true));
  byId("orderUnitPrice").addEventListener("input", updateOrderDraftSummary);
  byId("orderUnitPrice").addEventListener("input", () => setDirty("orderCreate", true));
  byId("editOrderItemId").addEventListener("change", updateEditOrderDraftSummary);
  byId("editOrderItemId").addEventListener("change", () => setDirty("orderEdit", true));
  byId("editOrderQty").addEventListener("input", updateEditOrderDraftSummary);
  byId("editOrderQty").addEventListener("input", () => setDirty("orderEdit", true));
  byId("editOrderUnitPrice").addEventListener("input", updateEditOrderDraftSummary);
  byId("editOrderUnitPrice").addEventListener("input", () => setDirty("orderEdit", true));
}

async function execute(fn, ok) {
  if (state.isBusy) {
    return;
  }
  state.isBusy = true;
  clearInlineErrors();
  setSubmitButtonsBusy(true);
  try {
    setStatus("Working...");
    await fn();
    setStatus(ok);
    setViewFeedback(ok, false, true);
  } catch (err) {
    setStatus(err.message, true);
    setViewFeedback(err.message, true);
  } finally {
    state.isBusy = false;
    setSubmitButtonsBusy(false);
  }
}

async function init() {
  try {
    loadSession();
  } catch {
    return;
  }
  updateAuthBadge();
  syncInvoiceSignatureControls(false, defaultSignerName());
  syncInvoiceBrandingControls(defaultCompanyBranding());
  state.isInitializing = true;
  renderModuleBar();
  const prefs = loadWorkspacePrefs();
  applyDensity(prefs.density);
  const initialModule = ACTIONS[prefs.module] ? prefs.module : "party";
  const initialAction = ACTIONS[initialModule].includes(prefs.action) ? prefs.action : ACTIONS[initialModule][0];
  byId("moduleSelect").value = initialModule;
  setActionOptions(initialModule);
  renderActionBar(initialModule);
  byId("actionSelect").value = initialAction;
  updateDraftStateBadge();
  openSelectedView();

  const today = new Date().toISOString().slice(0, 10);
  byId("invoiceDate").value = today;
  byId("deliveryDate").value = today;
  byId("receiptDate").value = today;
  byId("supplierPaymentDate").value = today;

  bind();
  bindKeyboardShortcuts();

  renderDraftLines("invoiceLinesTable", state.invoiceDraftLines, "invoice");
  renderDraftLines("editInvoiceLinesTable", state.editInvoiceDraftLines, "edit-invoice");
  renderDraftLines("orderLinesTable", state.orderDraftLines, "order");
  renderDraftLines("editOrderLinesTable", state.editOrderDraftLines, "edit-order");
  renderAllocationsTable("receiptAllocTable", state.receiptDraftAllocations, "receipt");
  renderAllocationsTable("supplierAllocTable", state.supplierDraftAllocations, "supplier");
  setWizardStep("invoiceCreate", 1);
  setWizardStep("orderCreate", 1);

  updateInvoiceDraftSummary();
  updateEditInvoiceDraftSummary();
  updateOrderDraftSummary();
  updateEditOrderDraftSummary();
  updateInvoiceReview();
  updateOrderReview();
  updateReceiptSummary();
  updateSupplierSummary();
  renderInvoiceBillPreviews();

  setStatus("Ready. Shortcuts: Alt+1..6 modules, Alt+Left/Right actions.");

  await execute(async () => {
    await Promise.all([
      loadCompanyProfile(),
      loadParties(),
      loadItems(),
      loadInvoices(),
      loadOrders(),
      loadDeliveries(),
      loadPaymentsAndBills(),
    ]);
  }, "Ready.");
  state.isInitializing = false;
  openSelectedView();
}

init();
