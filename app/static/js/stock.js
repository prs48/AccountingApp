const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  items: [],
  movements: [],
  filtered: [],
  selectedIds: new Set(),
  selectedItem: null,
  page: 1,
  pageSize: 8,
  sortKey: 'name',
  sortDirection: 'asc',
  loading: true,
};

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function itemCategory(item) {
  return item.category || 'Uncategorized';
}

function currentStock(item) {
  return Number(item.stock_qty || 0);
}

function reservedStock(item) {
  return Number(item.reserved_stock || 0);
}

function availableStock(item) {
  return currentStock(item) - reservedStock(item);
}

function stockStatus(item) {
  const current = currentStock(item);
  const reorder = Number(item.reorder_level || 0);
  if (current <= 0) {
    return { key: 'out', label: 'Out of stock', css: 'badge badge--out' };
  }
  if (reorder > 0 && current <= reorder) {
    return { key: 'low', label: 'Low stock', css: 'badge badge--low' };
  }
  return { key: 'in', label: 'In stock', css: 'badge badge--in' };
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (token) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[token]));
}

function updateKPIs() {
  const totalItems = state.items.length;
  const totalStockValue = state.items.reduce((sum, item) => sum + (currentStock(item) * Number(item.purchase_price || 0)), 0);
  const lowStock = state.items.filter((item) => stockStatus(item).key === 'low').length;
  const outOfStock = state.items.filter((item) => stockStatus(item).key === 'out').length;

  byId('kpiTotalItems').textContent = totalItems;
  byId('kpiStockValue').textContent = formatMoney(totalStockValue);
  byId('kpiLowStock').textContent = lowStock;
  byId('kpiOutOfStock').textContent = outOfStock;
}

function setLoading(isLoading) {
  state.loading = isLoading;
  byId('loadingState').hidden = !isLoading;
  byId('emptyState').hidden = true;
}

function sortRows(rows) {
  const numericKeys = new Set(['stock_qty', 'reserved_stock', 'available_stock', 'reorder_level', 'purchase_price']);

  return [...rows].sort((left, right) => {
    const leftValue = state.sortKey === 'available_stock' ? availableStock(left) : left[state.sortKey];
    const rightValue = state.sortKey === 'available_stock' ? availableStock(right) : right[state.sortKey];

    if (numericKeys.has(state.sortKey)) {
      return state.sortDirection === 'asc' ? Number(leftValue || 0) - Number(rightValue || 0) : Number(rightValue || 0) - Number(leftValue || 0);
    }

    return state.sortDirection === 'asc'
      ? String(leftValue || '').localeCompare(String(rightValue || ''))
      : String(rightValue || '').localeCompare(String(leftValue || ''));
  });
}

function renderTable() {
  const body = byId('stockTableBody');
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
  body.innerHTML = pageRows.map((item) => {
    const status = stockStatus(item);
    return `
      <tr data-item-id="${item.id}" class="${state.selectedItem?.id === item.id ? 'is-selected' : ''}">
        <td><input class="row-checkbox" data-id="${item.id}" type="checkbox" ${state.selectedIds.has(item.id) ? 'checked' : ''} /></td>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.sku || '—')}</td>
        <td>${escapeHtml(itemCategory(item))}</td>
        <td>${currentStock(item).toFixed(2)}</td>
        <td>${reservedStock(item).toFixed(2)}</td>
        <td>${availableStock(item).toFixed(2)}</td>
        <td>${Number(item.reorder_level || 0).toFixed(2)}</td>
        <td>${formatMoney(item.purchase_price)}</td>
        <td><span class="${status.css}">${status.label}</span></td>
        <td>
          <div class="actions-cell">
            <button class="action-chip" data-action="view" data-id="${item.id}" type="button">View</button>
            <button class="action-chip" data-action="adjust" data-id="${item.id}" type="button">Adjust</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  body.querySelectorAll('.row-checkbox').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = Number(checkbox.dataset.id);
      if (checkbox.checked) {
        state.selectedIds.add(id);
      } else {
        state.selectedIds.delete(id);
      }
      byId('selectionSummary').textContent = `${state.selectedIds.size} selected`;
      byId('selectAllRows').checked = state.selectedIds.size > 0 && state.selectedIds.size === state.filtered.length;
    });
  });

  body.querySelectorAll('tr[data-item-id]').forEach((row) => {
    row.addEventListener('click', (event) => {
      if (event.target.closest('.row-checkbox') || event.target.closest('.action-chip')) return;
      openDrawer(Number(row.dataset.itemId));
    });
  });

  body.querySelectorAll('.action-chip').forEach((button) => {
    button.addEventListener('click', () => {
      const itemId = Number(button.dataset.id);
      if (button.dataset.action === 'view') {
        openDrawer(itemId);
      } else {
        openAdjustmentModal(itemId);
      }
    });
  });

  if (window.lucide) window.lucide.createIcons();
}

function populateCategoryFilter() {
  const categories = [...new Set(state.items.map((item) => itemCategory(item)))].sort((left, right) => left.localeCompare(right));
  const select = byId('categoryFilter');
  select.innerHTML = ['<option value="all">All categories</option>', ...categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)].join('');
}

function applyFilters() {
  const search = byId('searchInput').value.trim().toLowerCase();
  const category = byId('categoryFilter').value;
  const status = byId('stockStatusFilter').value;

  state.filtered = state.items.filter((item) => {
    const haystack = `${item.name || ''} ${item.sku || ''} ${itemCategory(item)} ${item.hsn || ''} ${item.barcode || ''}`.toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    const matchesCategory = category === 'all' || itemCategory(item) === category;
    const matchesStatus = status === 'all' || stockStatus(item).key === status;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  state.page = 1;
  renderTable();
}

function latestMovementDate(itemId, movementType) {
  const movement = state.movements
    .filter((entry) => Number(entry.item_id) === Number(itemId) && String(entry.movement_type).toLowerCase() === movementType)
    .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0))[0];
  return movement ? formatDate(movement.created_at) : '—';
}

function renderOverview() {
  const item = state.selectedItem;
  if (!item) return;

  byId('drawerContent').innerHTML = `
    <div class="profile-card">
      <h4>${escapeHtml(item.name)}</h4>
      <p class="subtle">SKU: ${escapeHtml(item.sku || '—')}</p>
      <div class="actions-cell">
        <button class="btn btn-primary" type="button" data-action="adjust-from-drawer">Adjust Stock</button>
      </div>
    </div>
    <div class="info-card">
      <h4>Overview</h4>
      <div class="info-grid">
        <div class="info-row"><span>Current Stock</span><strong>${currentStock(item).toFixed(2)}</strong></div>
        <div class="info-row"><span>Reserved</span><strong>${reservedStock(item).toFixed(2)}</strong></div>
        <div class="info-row"><span>Available</span><strong>${availableStock(item).toFixed(2)}</strong></div>
        <div class="info-row"><span>Reorder Level</span><strong>${Number(item.reorder_level || 0).toFixed(2)}</strong></div>
        <div class="info-row"><span>Average Cost</span><strong>${formatMoney(item.purchase_price)}</strong></div>
        <div class="info-row"><span>Last Purchase</span><strong>${latestMovementDate(item.id, 'in')}</strong></div>
        <div class="info-row"><span>Last Sale</span><strong>${latestMovementDate(item.id, 'out')}</strong></div>
      </div>
    </div>
  `;

  byId('drawerContent').querySelector('[data-action="adjust-from-drawer"]').addEventListener('click', () => {
    openAdjustmentModal(item.id);
  });
}

function renderNonFunctionalTab(title) {
  byId('drawerContent').innerHTML = `
    <div class="empty-state">
      <h3>${title}</h3>
      <p>This tab is available in the layout and will be enabled in a future sprint.</p>
    </div>
  `;
}

function switchDrawerTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tab === tab);
  });

  if (tab === 'overview') {
    renderOverview();
    return;
  }

  const tabTitles = {
    movements: 'Movements',
    'purchase-history': 'Purchase History',
    'sales-history': 'Sales History',
    adjustments: 'Adjustments',
  };
  renderNonFunctionalTab(tabTitles[tab] || 'Tab');
}

function openDrawer(itemId) {
  const item = state.items.find((entry) => entry.id === itemId);
  if (!item) return;
  state.selectedItem = item;
  byId('drawerTitle').textContent = item.name;
  byId('stockDrawer').hidden = false;
  switchDrawerTab('overview');
}

function closeDrawer() {
  byId('stockDrawer').hidden = true;
  state.selectedItem = null;
}

function resolveAdjustmentItem(itemId = null) {
  if (itemId) return state.items.find((item) => item.id === itemId) || null;
  if (state.selectedItem) return state.selectedItem;
  if (state.selectedIds.size > 0) {
    const selectedId = Number([...state.selectedIds][0]);
    return state.items.find((item) => item.id === selectedId) || null;
  }
  return null;
}

function openAdjustmentModal(itemId = null) {
  const item = resolveAdjustmentItem(itemId);
  if (!item) {
    if (window.App?.toast?.warning) window.App.toast.warning('Select an item first to adjust stock.');
    return;
  }

  byId('adjustmentForm').reset();
  byId('adjustmentItemId').value = item.id;
  byId('adjustmentModalTitle').textContent = `Adjust Stock - ${item.name}`;
  byId('adjustmentModal').hidden = false;
}

function closeAdjustmentModal() {
  byId('adjustmentModal').hidden = true;
}

async function loadData() {
  setLoading(true);
  try {
    const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
    const [itemsResponse, movementsResponse] = await Promise.all([
      fetch('/api/items?page=1&page_size=2000&sort_by=name&sort_dir=asc', { headers }),
      fetch('/stock/movements', { headers }),
    ]);

    if (!itemsResponse.ok || !movementsResponse.ok) {
      throw new Error('Unable to load stock data');
    }

    const itemsPayload = await itemsResponse.json();
    state.items = Array.isArray(itemsPayload) ? itemsPayload : (itemsPayload.items || []);
    state.movements = await movementsResponse.json();
    state.filtered = [...state.items];

    updateKPIs();
    populateCategoryFilter();
    renderTable();
  } catch (error) {
    byId('emptyState').hidden = false;
    byId('stockTableBody').innerHTML = '';
    if (window.App?.toast?.error) window.App.toast.error('Failed to load stock module data.');
  } finally {
    setLoading(false);
  }
}

async function saveAdjustment(event) {
  event.preventDefault();
  const form = byId('adjustmentForm');
  const formData = new FormData(form);

  const itemId = Number(formData.get('item_id'));
  const adjustmentType = String(formData.get('adjustment_type') || 'increase');
  const quantity = Number(formData.get('quantity') || 0);
  const reason = String(formData.get('reason') || 'Stock correction');
  const remarks = String(formData.get('remarks') || '');

  if (!itemId || quantity <= 0) {
    if (window.App?.toast?.warning) window.App.toast.warning('Enter a valid quantity to continue.');
    return;
  }

  const payload = {
    item_id: itemId,
    movement_type: adjustmentType === 'decrease' ? 'out' : 'in',
    qty: quantity,
    reason,
    reference: remarks,
  };

  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
  };

  try {
    const response = await fetch('/stock/movements', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || 'Unable to apply stock adjustment');
    }

    closeAdjustmentModal();
    await loadData();

    if (state.selectedItem) {
      openDrawer(state.selectedItem.id);
    }

    if (window.App?.toast?.success) window.App.toast.success('Stock adjustment applied successfully.');
  } catch (error) {
    if (window.App?.toast?.error) {
      window.App.toast.error(error.message || 'Stock adjustment failed.');
    }
  }
}

function exportCsv() {
  const header = 'item_name,sku,category,current_stock,reserved,available,reorder_level,average_cost,status';
  const rows = state.filtered.map((item) => [
    `"${String(item.name || '').replace(/"/g, '""')}"`,
    `"${String(item.sku || '').replace(/"/g, '""')}"`,
    `"${String(itemCategory(item)).replace(/"/g, '""')}"`,
    currentStock(item),
    reservedStock(item),
    availableStock(item),
    Number(item.reorder_level || 0),
    Number(item.purchase_price || 0),
    stockStatus(item).label,
  ].join(',')).join('\n');

  const blob = new Blob([`${header}\n${rows}`], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'stock-management.csv';
  link.click();
}

function bindEvents() {
  byId('searchInput').addEventListener('input', applyFilters);
  byId('categoryFilter').addEventListener('change', applyFilters);
  byId('stockStatusFilter').addEventListener('change', applyFilters);

  byId('selectAllRows').addEventListener('change', (event) => {
    if (event.target.checked) {
      state.selectedIds = new Set(state.filtered.map((item) => item.id));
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

  byId('closeDrawerBtn').addEventListener('click', closeDrawer);
  byId('stockDrawer').addEventListener('click', (event) => {
    if (event.target.classList.contains('drawer-backdrop')) closeDrawer();
  });

  byId('adjustStockBtn').addEventListener('click', () => openAdjustmentModal());
  byId('closeModalBtn').addEventListener('click', closeAdjustmentModal);
  byId('cancelModalBtn').addEventListener('click', closeAdjustmentModal);
  byId('adjustmentForm').addEventListener('submit', saveAdjustment);

  byId('exportBtn').addEventListener('click', exportCsv);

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

  document.querySelectorAll('.tab-btn').forEach((tab) => {
    tab.addEventListener('click', () => {
      switchDrawerTab(tab.dataset.tab);
    });
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  bindEvents();
  await loadData();
  if (window.lucide) window.lucide.createIcons();
});