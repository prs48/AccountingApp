const byId = (id) => document.getElementById(id);

const state = {
  fromDate: "",
  toDate: "",
  token: "",
  user: null,
  exports: {
    trialBalance: { rows: [], columns: [] },
    profitLoss: { rows: [], columns: [] },
    generalLedger: { rows: [], columns: [] },
    partyStatement: { rows: [], columns: [] },
    unappliedAdvances: { rows: [], columns: [] },
  },
};

function authHeaders() {
  if (!state.token) {
    return {};
  }
  return { Authorization: `Bearer ${state.token}` };
}

function formatMoney(value) {
  const n = Number(value ?? 0);
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function setStatus(message, isError = false) {
  const box = byId("statusBox");
  box.textContent = message;
  box.classList.toggle("error", isError);
}

async function apiGet(path, params = {}) {
  const query = new URLSearchParams(params).toString();
  const url = query ? `${path}?${query}` : path;
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Request failed: ${res.status}`);
  }
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Request failed: ${res.status}`);
  }
  return res.json();
}

function updateAuthBadge() {
  const badge = byId("authBadge");
  if (!state.user) {
    badge.textContent = "Not authenticated";
    return;
  }
  badge.textContent = `${state.user.full_name} (${state.user.role})`;
}

async function login() {
  const username = byId("username").value.trim();
  const password = byId("password").value;
  if (!username || !password) {
    throw new Error("Username and password are required");
  }
  const data = await apiPost("/auth/login", { username, password });
  state.token = data.access_token;
  state.user = {
    username: data.username,
    role: data.role,
    full_name: data.full_name,
  };
  updateAuthBadge();
}

function logout() {
  state.token = "";
  state.user = null;
  updateAuthBadge();
}

function renderSummary(targetId, kv) {
  const root = byId(targetId);
  root.innerHTML = "";
  Object.entries(kv).forEach(([k, v]) => {
    const card = document.createElement("div");
    card.className = "summary-card";
    card.innerHTML = `<div class="k">${k}</div><div class="v">${v}</div>`;
    root.appendChild(card);
  });
}

function renderTable(tableId, columns, rows) {
  const table = byId(tableId);
  const th = columns.map((c) => `<th>${c.label}</th>`).join("");
  const td = rows
    .map((row) => `<tr>${columns.map((c) => `<td>${c.render ? c.render(row[c.key], row) : (row[c.key] ?? "")}</td>`).join("")}</tr>`)
    .join("");
  table.innerHTML = `<thead><tr>${th}</tr></thead><tbody>${td}</tbody>`;
}

function renderBars(targetId, bars) {
  const root = byId(targetId);
  root.innerHTML = "";
  if (!bars.length) {
    root.innerHTML = "<div class=\"bar-label\">No chart data available.</div>";
    return;
  }
  const max = Math.max(...bars.map((b) => Math.abs(Number(b.value) || 0)), 1);
  bars.forEach((bar) => {
    const pct = Math.max(2, Math.round((Math.abs(Number(bar.value) || 0) / max) * 100));
    const row = document.createElement("div");
    row.className = "bar-row";
    row.innerHTML = `
      <div class="bar-label" title="${bar.label}">${bar.label}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
      <div class="bar-value">${formatMoney(bar.value)}</div>
    `;
    root.appendChild(row);
  });
}

function toCsv(columns, rows) {
  const header = columns.map((c) => c.label).join(",");
  const body = rows
    .map((row) =>
      columns
        .map((c) => {
          const raw = row[c.key] ?? "";
          const text = String(raw).replaceAll('"', '""');
          return `"${text}"`;
        })
        .join(",")
    )
    .join("\n");
  return `${header}\n${body}`;
}

function downloadCsv(filename, columns, rows) {
  if (!rows.length) {
    throw new Error("No rows to export. Run the report first.");
  }
  const csv = toCsv(columns, rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function exportReport(name, filename) {
  const ref = state.exports[name];
  downloadCsv(filename, ref.columns, ref.rows);
}

function getDateRange() {
  return { from_date: state.fromDate, to_date: state.toDate };
}

async function runTrialBalance() {
  const data = await apiGet("/reports/trial-balance", getDateRange());
  const columns = [
    { key: "account_code", label: "Code" },
    { key: "account_name", label: "Account" },
    { key: "total_debit", label: "Debit", render: formatMoney },
    { key: "total_credit", label: "Credit", render: formatMoney },
    { key: "net_debit", label: "Net Debit", render: formatMoney },
    { key: "net_credit", label: "Net Credit", render: formatMoney },
  ];
  renderSummary("trialBalanceSummary", {
    TotalDebit: formatMoney(data.summary.total_debit),
    TotalCredit: formatMoney(data.summary.total_credit),
    NetDebit: formatMoney(data.summary.total_net_debit),
    NetCredit: formatMoney(data.summary.total_net_credit),
  });
  renderTable("trialBalanceTable", columns, data.rows);
  state.exports.trialBalance = { rows: data.rows, columns };
  renderBars(
    "trialBalanceChart",
    [...data.rows]
      .sort((a, b) => Math.abs((b.net_debit || 0) - (b.net_credit || 0)) - Math.abs((a.net_debit || 0) - (a.net_credit || 0)))
      .slice(0, 8)
      .map((r) => ({ label: `${r.account_code}`, value: (r.net_debit || 0) - (r.net_credit || 0) }))
  );
}

async function runProfitLoss() {
  const data = await apiGet("/reports/profit-loss", getDateRange());
  const columns = [
    { key: "account_code", label: "Code" },
    { key: "account_name", label: "Account" },
    { key: "section", label: "Section" },
    { key: "amount", label: "Amount", render: formatMoney },
  ];
  renderSummary("profitLossSummary", {
    Income: formatMoney(data.summary.total_income),
    Expense: formatMoney(data.summary.total_expense),
    NetProfit: formatMoney(data.summary.net_profit),
  });
  renderTable("profitLossTable", columns, data.rows);
  state.exports.profitLoss = { rows: data.rows, columns };
  renderBars("profitLossChart", [
    { label: "Income", value: data.summary.total_income },
    { label: "Expense", value: data.summary.total_expense },
    { label: "Net", value: data.summary.net_profit },
  ]);
}

async function runGeneralLedger() {
  const accountId = byId("glAccount").value;
  const data = await apiGet("/reports/general-ledger", { account_id: accountId, ...getDateRange() });
  const columns = [
    { key: "entry_date", label: "Date" },
    { key: "source_type", label: "Source" },
    { key: "source_id", label: "Source Id" },
    { key: "narration", label: "Narration" },
    { key: "debit", label: "Debit", render: formatMoney },
    { key: "credit", label: "Credit", render: formatMoney },
    { key: "running_balance", label: "Running", render: formatMoney },
  ];
  renderSummary("generalLedgerSummary", {
    Opening: formatMoney(data.opening_balance),
    Debit: formatMoney(data.total_debit),
    Credit: formatMoney(data.total_credit),
    Closing: formatMoney(data.closing_balance),
  });
  renderTable("generalLedgerTable", columns, data.lines);
  state.exports.generalLedger = { rows: data.lines, columns };
  renderBars("generalLedgerChart", [
    { label: "Opening", value: data.opening_balance },
    { label: "Debit", value: data.total_debit },
    { label: "Credit", value: data.total_credit },
    { label: "Closing", value: data.closing_balance },
  ]);
}

async function runPartyStatement() {
  const partyId = byId("partySelect").value;
  const data = await apiGet(`/reports/party-statement/${partyId}`, getDateRange());
  const columns = [
    { key: "tx_date", label: "Date" },
    { key: "doc_type", label: "Doc Type" },
    { key: "doc_id", label: "Doc Id" },
    { key: "debit", label: "Debit", render: formatMoney },
    { key: "credit", label: "Credit", render: formatMoney },
    { key: "balance_after", label: "Balance", render: formatMoney },
  ];
  renderSummary("partyStatementSummary", {
    Party: data.party_name,
    Opening: formatMoney(data.opening_balance),
    Closing: formatMoney(data.closing_balance),
  });
  renderTable("partyStatementTable", columns, data.rows);
  state.exports.partyStatement = { rows: data.rows, columns };
  renderBars("partyStatementChart", [
    { label: "Opening", value: data.opening_balance },
    { label: "Closing", value: data.closing_balance },
  ]);
}

async function runUnappliedAdvances() {
  const partyType = byId("advancePartyType").value;
  const data = await apiGet("/reports/unapplied-advances", { party_type: partyType });
  const columns = [
    { key: "payment_id", label: "Payment Id" },
    { key: "party_name", label: "Party" },
    { key: "payment_date", label: "Date" },
    { key: "payment_type", label: "Type" },
    { key: "amount", label: "Amount", render: formatMoney },
    { key: "unapplied_amount", label: "Unapplied", render: formatMoney },
  ];
  renderSummary("unappliedAdvancesSummary", {
    PartyType: data.party_type,
    TotalUnapplied: formatMoney(data.total_unapplied),
    Records: data.rows.length,
  });
  renderTable("unappliedAdvancesTable", columns, data.rows);
  state.exports.unappliedAdvances = { rows: data.rows, columns };
  renderBars(
    "unappliedAdvancesChart",
    [...data.rows]
      .sort((a, b) => (b.unapplied_amount || 0) - (a.unapplied_amount || 0))
      .slice(0, 8)
      .map((r) => ({ label: r.party_name, value: r.unapplied_amount }))
  );
}

async function loadLookups() {
  const [accounts, parties] = await Promise.all([apiGet("/ledger/accounts"), apiGet("/parties")]);

  const gl = byId("glAccount");
  gl.innerHTML = accounts.map((a) => `<option value="${a.id}">${a.code} - ${a.name}</option>`).join("");

  const p = byId("partySelect");
  p.innerHTML = parties.map((x) => `<option value="${x.id}">${x.name} (${x.party_type})</option>`).join("");
}

function bindTabs() {
  const tabs = Array.from(document.querySelectorAll(".tab"));
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("is-active"));
      tab.classList.add("is-active");
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("is-active"));
      byId(tab.dataset.tab).classList.add("is-active");
    });
  });
}

function bindActions() {
  const today = new Date().toISOString().slice(0, 10);
  byId("fromDate").value = today;
  byId("toDate").value = today;
  state.fromDate = today;
  state.toDate = today;

  byId("applyDates").addEventListener("click", () => {
    state.fromDate = byId("fromDate").value;
    state.toDate = byId("toDate").value;
    setStatus(`Date range updated: ${state.fromDate} -> ${state.toDate}`);
  });

  byId("runTrialBalance").addEventListener("click", () => execute(runTrialBalance, "Trial Balance generated."));
  byId("runProfitLoss").addEventListener("click", () => execute(runProfitLoss, "Profit and Loss generated."));
  byId("runGeneralLedger").addEventListener("click", () => execute(runGeneralLedger, "General Ledger generated."));
  byId("runPartyStatement").addEventListener("click", () => execute(runPartyStatement, "Party Statement generated."));
  byId("runUnappliedAdvances").addEventListener("click", () => execute(runUnappliedAdvances, "Unapplied Advances generated."));
  byId("exportTrialBalance").addEventListener("click", () => execute(() => exportReport("trialBalance", "trial-balance.csv"), "Trial Balance exported."));
  byId("exportProfitLoss").addEventListener("click", () => execute(() => exportReport("profitLoss", "profit-loss.csv"), "Profit and Loss exported."));
  byId("exportGeneralLedger").addEventListener("click", () => execute(() => exportReport("generalLedger", "general-ledger.csv"), "General Ledger exported."));
  byId("exportPartyStatement").addEventListener("click", () => execute(() => exportReport("partyStatement", "party-statement.csv"), "Party Statement exported."));
  byId("exportUnappliedAdvances").addEventListener("click", () => execute(() => exportReport("unappliedAdvances", "unapplied-advances.csv"), "Unapplied Advances exported."));
  byId("loginBtn").addEventListener("click", () => execute(login, "Authenticated successfully."));
  byId("logoutBtn").addEventListener("click", () => {
    logout();
    setStatus("Logged out.");
  });
}

async function execute(fn, okMsg) {
  try {
    setStatus("Loading...");
    await fn();
    setStatus(okMsg);
  } catch (err) {
    setStatus(err.message, true);
  }
}

async function init() {
  bindTabs();
  bindActions();
  updateAuthBadge();
  try {
    await login();
    await loadLookups();
    setStatus("Ready.");
  } catch (err) {
    setStatus(err.message, true);
  }
}

init();
