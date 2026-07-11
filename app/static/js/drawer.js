(function(){
  window.App = window.App || {};
  const drawer = {};
  drawer.open = function(id){ const el = document.getElementById(id); if(!el) return; el.setAttribute('aria-hidden','false'); document.documentElement.style.overflow='hidden'; };
  drawer.close = function(id){ const el = document.getElementById(id); if(!el) return; el.setAttribute('aria-hidden','true'); document.documentElement.style.overflow=''; };
  drawer.toggle = function(id){ const el = document.getElementById(id); if(!el) return; if(el.getAttribute('aria-hidden')==='false') drawer.close(id); else drawer.open(id); };
  // close drawer on click of element .drawer-close
  document.addEventListener('click',(e)=>{ if(e.target.classList.contains('drawer-close')){ const parent = e.target.closest('.drawer'); if(parent) parent.setAttribute('aria-hidden','true'); } });
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') document.querySelectorAll('.drawer[aria-hidden="false"]').forEach(d=>d.setAttribute('aria-hidden','true')); });
  window.App.drawer = drawer;
})();