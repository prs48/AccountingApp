// Items module JS — uses existing FastAPI endpoints
(() => {
  const ENDPOINT = '/items';
  const PAGE_SIZE = 25;

  let state = {
    page: 1,
    pageSize: PAGE_SIZE,
    sortBy: 'name',
    sortDir: 'asc',
    q: '',
    selected: new Set(),
  };

  const els = {
    kpiTotalItems: document.getElementById('kpiTotalItems'),
    kpiInventoryValue: document.getElementById('kpiInventoryValue'),
    kpiLowStock: document.getElementById('kpiLowStock'),
    kpiOutOfStock: document.getElementById('kpiOutOfStock'),
    searchInput: document.getElementById('searchInput'),
    itemsTbody: document.getElementById('itemsTbody'),
    pageInfo: document.getElementById('pageInfo'),
    prevPage: document.getElementById('prevPage'),
    nextPage: document.getElementById('nextPage'),
    selectAll: document.getElementById('selectAll'),
    bulkActions: document.getElementById('bulkActions'),
    bulkCount: document.getElementById('bulkCount'),
    importBtn: document.getElementById('importBtn'),
    exportBtn: document.getElementById('exportBtn'),
    newItemBtn: document.getElementById('newItemBtn'),
    addItemModal: document.getElementById('addItemModal'),
    modalClose: document.getElementById('modalClose'),
    modalCancel: document.getElementById('modalCancel'),
    itemForm: document.getElementById('itemForm'),
    itemDrawer: document.getElementById('itemDrawer'),
    drawerClose: document.getElementById('drawerClose'),
  };

  async function fetchJSON(url, opts={}){
    const res = await fetch(url, opts);
    if(!res.ok) throw new Error(await res.text());
    return res.json();
  }

  function formatCurrency(n){ return n==null? '—' : '₹'+Number(n).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }

  async function loadKPIs(){
    try{
      const data = await fetchJSON('/dashboard/summary');
      els.kpiTotalItems.textContent = data.kpis ? data.kpis[0].value || '—' : '—';
      els.kpiInventoryValue.textContent = data.kpis ? data.kpis[1].value || '—' : '—';
      els.kpiLowStock.textContent = data.kpis ? data.kpis[2].value || '—' : '—';
      els.kpiOutOfStock.textContent = data.kpis ? data.kpis[3].value || '—' : '—';
    }catch(e){ console.warn('KPIs load failed', e); }
  }

  function buildRow(item){
    const tr = document.createElement('tr');
    tr.dataset.id = item.id;

    tr.innerHTML = `
      <td><input type="checkbox" class="row-select" data-id="${item.id}"></td>
      <td><img class="item-thumb" src="${item.image_url || '/static/img/placeholder-item.png'}" alt="${escapeHtml(item.name)}"></td>
      <td class="col-name">${escapeHtml(item.name)}</td>
      <td>${escapeHtml(item.sku||'')}</td>
      <td>${escapeHtml(item.barcode||'')}</td>
      <td>${escapeHtml(item.hsn||'')}</td>
      <td>${escapeHtml(item.category||'')}</td>
      <td>${Number(item.available_stock||0).toFixed(2)}</td>
      <td>${Number(item.reserved_stock||0).toFixed(2)}</td>
      <td>${escapeHtml(item.unit||'')}</td>
      <td>${formatCurrency(item.purchase_price)}</td>
      <td>${formatCurrency(item.sales_price)}</td>
      <td>${escapeHtml((item.gst||0)+'%')}</td>
      <td><span class="status-badge ${item.status==='active'?'status-active':'status-inactive'}">${escapeHtml(item.status||'inactive')}</span></td>
      <td>
        <button class="btn btn-sm btn-ghost row-open">Open</button>
        <button class="btn btn-sm btn-ghost row-edit">Edit</button>
      </td>
    `;

    tr.querySelectorAll('.row-open').forEach(btn=>btn.addEventListener('click',(e)=>openDrawer(item.id)));
    tr.querySelectorAll('.row-edit').forEach(btn=>btn.addEventListener('click',(e)=>openEditModal(item)));
    tr.addEventListener('click',(e)=>{ if(e.target.type!=='checkbox' && !e.target.classList.contains('btn')) openDrawer(item.id); });
    const checkbox = tr.querySelector('.row-select');
    checkbox.addEventListener('change', onRowSelect);
    return tr;
  }

  function render(items, total){
    els.itemsTbody.innerHTML = '';
    items.forEach(it=>els.itemsTbody.appendChild(buildRow(it)));
    const start = (state.page-1)*state.pageSize+1;
    const end = Math.min(state.page*state.pageSize,total);
    els.pageInfo.textContent = `${start}-${end} of ${total}`;
    els.selectAll.checked = false;
    state.selected.clear(); updateBulkUI();
  }

  async function loadItems(){
    const qs = new URLSearchParams({page:state.page,page_size:state.pageSize,sort_by:state.sortBy,sort_dir:state.sortDir,q:state.q});
    const data = await fetchJSON(ENDPOINT+'?'+qs.toString());
    render(data.items||[], data.total||0);
  }

  function onRowSelect(e){
    const id = e.target.dataset.id;
    if(e.target.checked) state.selected.add(id); else state.selected.delete(id);
    updateBulkUI();
  }

  function updateBulkUI(){
    const n = state.selected.size;
    if(n>0){ els.bulkActions.hidden=false; els.bulkCount.textContent = n; } else { els.bulkActions.hidden=true; }
  }

  function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, (c)=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }

  // Drawer
  async function openDrawer(id){
    try{
      const item = await fetchJSON(ENDPOINT+'/'+id);
      document.getElementById('drawerItemName').textContent = item.name || 'Item';
      document.getElementById('drawerSKU').textContent = item.sku || '—';
      document.getElementById('drawerBarcodeVal').textContent = item.barcode || '—';
      document.getElementById('drawerHSN').textContent = item.hsn || '—';
      document.getElementById('drawerGST').textContent = (item.gst||0)+'%';
      document.getElementById('drawerPurchasePrice').textContent = formatCurrency(item.purchase_price);
      document.getElementById('drawerSalesPrice').textContent = formatCurrency(item.sales_price);
      document.getElementById('drawerAvailable').textContent = item.available_stock || 0;
      document.getElementById('drawerReserved').textContent = item.reserved_stock || 0;
      // panels
      document.getElementById('overviewContent').textContent = item.notes || '—';
      document.getElementById('stockContent').textContent = `Warehouse: ${item.warehouse||'Main'} — Available ${item.available_stock||0}`;
      document.getElementById('pricingContent').textContent = `Purchase: ${formatCurrency(item.purchase_price)} · Selling: ${formatCurrency(item.sales_price)}`;
      // show drawer
      els.itemDrawer.setAttribute('aria-hidden','false');
    }catch(e){ console.error('Open drawer failed', e); alert('Could not load item'); }
  }

  function closeDrawer(){ els.itemDrawer.setAttribute('aria-hidden','true'); }

  // Modal
  function openAddModal(){ els.addItemModal.setAttribute('aria-hidden','false'); }
  function closeAddModal(){ els.addItemModal.setAttribute('aria-hidden','true'); els.itemForm.reset(); }

  function openEditModal(item){
    openAddModal();
    // populate
    for(const k in item){ const el = els.itemForm.elements.namedItem(k); if(el) el.value = item[k]; }
  }

  async function submitItemForm(e){
    e.preventDefault();
    const form = new FormData(els.itemForm);
    const payload = Object.fromEntries(form.entries());
    // number casts
    ['purchase_price','sales_price','reorder_level','min_stock','max_stock'].forEach(k=>{ if(payload[k]) payload[k]=Number(payload[k]); });
    try{
      await fetchJSON(ENDPOINT, {method:'POST',headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      closeAddModal();
      await loadItems();
    }catch(err){ console.error(err); alert('Save failed'); }
  }

  // import/export
  function exportCSV(){
    const rows = [['Name','SKU','Barcode','HSN','Category','Available','Reserved','Unit','Purchase Price','Sales Price','GST','Status']];
    document.querySelectorAll('#itemsTbody tr').forEach(tr=>{
      const cols = Array.from(tr.querySelectorAll('td')).slice(2,14).map(td=>td.textContent.trim());
      rows.push(cols);
    });
    const csv = rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv],{type:'text/csv'});
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download='items-export.csv'; a.click(); URL.revokeObjectURL(url);
  }

  async function init(){
    loadKPIs();
    await loadItems();

    els.searchInput.addEventListener('input', debounce((e)=>{ state.q = e.target.value; state.page=1; loadItems(); }, 400));
    document.querySelectorAll('[data-sort]').forEach(th=>th.addEventListener('click', (e)=>{
      const key = th.dataset.sort;
      if(state.sortBy===key) state.sortDir = state.sortDir==='asc'?'desc':'asc'; else state.sortBy=key, state.sortDir='asc';
      loadItems();
    }));

    els.prevPage.addEventListener('click', ()=>{ if(state.page>1){ state.page--; loadItems(); }});
    els.nextPage.addEventListener('click', ()=>{ state.page++; loadItems(); });

    els.selectAll.addEventListener('change', (e)=>{
      document.querySelectorAll('.row-select').forEach(cb=>{ cb.checked = e.target.checked; cb.dispatchEvent(new Event('change')); });
    });

    els.exportBtn.addEventListener('click', exportCSV);
    els.newItemBtn.addEventListener('click', ()=>{ openAddModal(); });
    els.modalClose.addEventListener('click', closeAddModal);
    els.modalCancel.addEventListener('click', closeAddModal);
    els.itemForm.addEventListener('submit', submitItemForm);
    els.drawerClose.addEventListener('click', closeDrawer);

    // drawer tabs
    document.querySelectorAll('.tab-btn').forEach(btn=>btn.addEventListener('click', (e)=>{
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      document.querySelector(`.tab-panel[data-panel="${btn.dataset.tab}"]`).classList.add('active');
    }));
  }

  function debounce(fn,ms){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), ms); }; }

  // init on DOM ready
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();