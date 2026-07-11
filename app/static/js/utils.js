(function(){
  window.App = window.App || {};
  const utils = {};

  utils.debounce = function(fn, ms=300){ let t; return function(...args){ clearTimeout(t); t = setTimeout(()=>fn.apply(this,args), ms); }; };

  utils.escapeHtml = function(s){ return String(s||'').replace(/[&<>"']/g, (c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c])); };

  utils.formatCurrency = function(n, opts={currency:'INR'}){
    if(n==null || n==='') return '—';
    try{ return new Intl.NumberFormat(undefined,{style:'currency',currency:opts.currency,maximumFractionDigits:2}).format(Number(n)); }catch(e){ return '₹'+Number(n).toFixed(2); }
  };

  utils.formatDate = function(iso){ if(!iso) return '—'; const d = new Date(iso); return d.toLocaleDateString(); };

  utils.generateId = function(prefix='id'){ return prefix+'-'+Math.random().toString(36).slice(2,9); };

  utils.downloadCSV = function(filename, rows){
    const csv = rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
    const blob = new Blob([csv],{type:'text/csv'}); const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename || 'export.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };

  window.App.utils = utils;
})();