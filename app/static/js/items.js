// Items module JS — uses existing FastAPI endpoints
(() => {
  const ENDPOINT = '/api/items';
  const PAGE_SIZE = 25;

  let state = {
    page: 1,
    pageSize: PAGE_SIZE,
    sortBy: 'name',
    sortDir: 'asc',
    q: '',
    selected: new Set(),
  };

  state.filters = {
    category: "",
    gst: "",
    unit: "",
    stock: ""
};

  let editingItemId = null;
  let currentItem = null;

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
    filterBtn: document.getElementById("filterBtn"),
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
      <td>${Number(item.stock_qty||0).toFixed(2)}</td>
      <td>${Number(item.reserved_stock||0).toFixed(2)}</td>
      <td>${escapeHtml(item.uom||'')}</td>
      <td>${formatCurrency(item.purchase_price)}</td>
      <td>${formatCurrency(item.sales_price)}</td>
      <td>${escapeHtml((item.tax_rate||0)+'%')}</td>
      <td><span class="status-badge ${item.status==='active'?'status-active':'status-inactive'}">${escapeHtml(item.status||'inactive')}</span></td>
      <td>
        <button class="btn btn-sm btn-ghost row-open">Open</button>
        <button class="btn btn-sm btn-ghost row-edit">Edit</button>
        <button class="btn btn-sm btn-danger row-delete">Delete</button>
      </td>
    `;

    tr.querySelectorAll('.row-open').forEach(btn=>btn.addEventListener('click',(e)=>openDrawer(item.id)));
    tr.querySelectorAll('.row-edit').forEach(btn=>btn.addEventListener('click',(e)=>openEditModal(item)));
   tr.querySelectorAll('.row-delete').forEach(btn =>btn.addEventListener('click', () => deleteItem(item.id)));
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
      currentItem = item;
      document.getElementById('drawerItemName').textContent = item.name || 'Item';
      document.getElementById('drawerSKU').textContent = item.sku || '—';
      document.getElementById('drawerBarcodeVal').textContent = item.barcode || '—';
      document.getElementById('drawerHSN').textContent = item.hsn || '—';
      document.getElementById('drawerGST').textContent = (item.tax_rate||0)+'%';
      document.getElementById('drawerPurchasePrice').textContent = formatCurrency(item.purchase_price);
      document.getElementById('drawerSalesPrice').textContent = formatCurrency(item.sales_price);
      document.getElementById('drawerAvailable').textContent = item.stock_qty || 0;
      document.getElementById('drawerReserved').textContent = item.reserved_stock || 0;
      // panels
      document.getElementById('overviewContent').textContent = item.notes || '—';
      document.getElementById('stockContent').textContent = `Warehouse: ${item.warehouse||'Main'} — Available ${item.stock_qty||0}`;
      document.getElementById('pricingContent').textContent = `Purchase: ${formatCurrency(item.purchase_price)} · Selling: ${formatCurrency(item.sales_price)}`;
      // show drawer
      els.itemDrawer.setAttribute('aria-hidden','false');
    }catch(e){ console.error('Open drawer failed', e); alert('Could not load item'); }
  }

  function closeDrawer(){ els.itemDrawer.setAttribute('aria-hidden','true'); }

  // Modal
  function openAddModal(){  editingItemId = null; els.itemForm.reset(); els.addItemModal.setAttribute('aria-hidden','false');}
    // function closeAddModal(){ els.addItemModal.setAttribute('aria-hidden','true'); els.itemForm.reset(); }
  function closeAddModal(){ editingItemId = null; els.itemForm.reset(); els.addItemModal.setAttribute('aria-hidden','true');}
  // function openEditModal(item){
  //   openAddModal();
  //   // populate
  //   for(const k in item){ const el = els.itemForm.elements.namedItem(k); if(el) el.value = item[k]; }
  // }

  function openEditModal(item){
    editingItemId = item.id;

    els.addItemModal.setAttribute('aria-hidden','false');

    for (const key in item) {
        const field = els.itemForm.elements.namedItem(key);
        if (field) {
            field.value = item[key] ?? '';
        }
    }

    //document.getElementById('modalTitle').textContent = 'Edit Item';
}
  async function submitItemForm(e){
    e.preventDefault();
    const form = new FormData(els.itemForm);
    const payload = Object.fromEntries(form.entries());
    // number casts
    ['purchase_price', 'sales_price', 'reorder_level', 'min_stock', 'max_stock'].forEach(k => {
    payload[k] = payload[k] === '' ? 0 : Number(payload[k]);
});
    try {

    const url = editingItemId
        ? `${ENDPOINT}/${editingItemId}`
        : ENDPOINT;

    const method = editingItemId
        ? 'PUT'
        : 'POST';

    await fetchJSON(url, {
        method,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });

    closeAddModal();
    await loadItems();

  } catch(err){
      console.error(err);
      // alert('Save failed');
      App.toast.error("Failed to save item");
  }
  }

  async function deleteItem(id) {

    const confirmed = confirm(
        "Are you sure you want to delete this item?"
    );

    if (!confirmed) return;

    try {

        await fetchJSON(`${ENDPOINT}/${id}`, {
            method: "DELETE"
        });

        await loadItems();

    } catch (err) {
        console.error(err);
        // alert("Delete failed");
        App.toast.error("Failed to delete item");
    }
}

function duplicateCurrentItem() {

    if (!currentItem) return;

    openAddModal();

    els.itemForm.reset();

    els.itemForm.name.value = currentItem.name + " Copy";
    els.itemForm.sku.value = currentItem.sku + "-" + Date.now().toString().slice(-4);
    els.itemForm.barcode.value = currentItem.barcode || "";
    els.itemForm.category.value = currentItem.category || "";

    els.itemForm.purchase_price.value = currentItem.purchase_price || 0;
    els.itemForm.sales_price.value = currentItem.sales_price || 0;
    els.itemForm.unit.value = currentItem.uom || "";
    els.itemForm.gst.value = currentItem.tax_rate || 0;

    els.itemForm.reorder_level.value = currentItem.reorder_level || 0;
    els.itemForm.min_stock.value = currentItem.min_stock || 0;
    els.itemForm.max_stock.value = currentItem.max_stock || 0;

    els.itemForm.hsn.value = currentItem.hsn || "";
    els.itemForm.image_url.value = currentItem.image_url || "";
    els.itemForm.notes.value = currentItem.notes || "";

}

//   async function importItems(e){
//     const file = e.target.files[0];
//     if(!file) return;
//     const formData = new FormData();
//     formData.append("file", file);
//     try{
//         await fetch(`${ENDPOINT}/import`,{
//             method:"POST",
//             body:formData
//         });
//         App.toast.success("Items imported successfully");
//         loadItems();
//     }catch(err){
//         console.error(err);
//         App.toast.error("Import failed");
//     }
//     e.target.value = "";

// }

// const response = await fetch(`${ENDPOINT}/import`,{
//     method:"POST",
//     body:formData
// });

// const result = await response.json();

// showToast(
//     `${result.imported} items imported successfully`,
//     "success"
// );

// loadItems();

  function importItems() {
      App.toast.info("Import feature is coming soon!");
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

  
function printBarcode() {
    console.log("Print barcode clicked");
    if (!currentItem) {
        App.toast.error("No item selected");
        return;
    }

    const win = window.open("", "_blank", "width=500,height=400");

    win.document.write(`
        <html>
        <head>
            <title>Barcode</title>

            <style>

                body{
                    font-family:Arial,sans-serif;
                    text-align:center;
                    padding:30px;
                }

                h2{
                    margin-bottom:10px;
                }

                .sku{
                    font-size:18px;
                    margin-bottom:25px;
                }

                .barcode{

                    font-family:monospace;

                    font-size:44px;

                    letter-spacing:4px;

                    margin:25px 0;

                }

                .price{

                    font-size:24px;

                    font-weight:bold;

                }

            </style>

        </head>

        <body>

            <h2>${currentItem.name}</h2>

            <div class="sku">${currentItem.sku}</div>

            <div class="barcode">
                *${currentItem.sku}*
            </div>

            <div class="price">
                ₹${Number(currentItem.sales_price).toFixed(2)}
            </div>

            <script>
                window.onload = function(){
                    window.print();
                }
            <\/script>

        </body>

        </html>
    `);

    win.document.close();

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

    els.filterBtn.addEventListener("click", () => {
    const panel = document.getElementById("filterPanel");
    panel.hidden = !panel.hidden;});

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
    els.importBtn.addEventListener("click", () => {document.getElementById("importFile").click();});
    document.getElementById("drawerDuplicate").addEventListener("click", duplicateCurrentItem);
    document.getElementById("drawerEdit").addEventListener("click", () => {if (currentItem) { openEditModal(currentItem);  }});
    document.getElementById("importFile").addEventListener("change", importItems);
    document.getElementById("drawerBarcode").addEventListener("click", printBarcode);


    // drawer tabs
    document.querySelectorAll('.tab-btn').forEach(btn=>btn.addEventListener('click', (e)=>{
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      document.querySelector(`.tab-panel[data-panel="${btn.dataset.tab}"]`).classList.add('active');
      
    }));
    if (window.lucide) {
    window.lucide.createIcons();
}
  }

  function debounce(fn,ms){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), ms); }; }

  // init on DOM ready
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

