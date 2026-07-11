(function(){
  window.App = window.App || {};
  const modal = {};
  modal.open = function(id){ const el = document.getElementById(id); if(!el) return; el.setAttribute('aria-hidden','false'); document.body.classList.add('no-scroll'); };
  modal.close = function(id){ const el = document.getElementById(id); if(!el) return; el.setAttribute('aria-hidden','true'); document.body.classList.remove('no-scroll'); };
  modal.closeAll = function(){ document.querySelectorAll('.modal[aria-hidden="false"]').forEach(m=>m.setAttribute('aria-hidden','true')); document.body.classList.remove('no-scroll'); };
  // close on ESC
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') modal.closeAll(); });
  window.App.modal = modal;
})();