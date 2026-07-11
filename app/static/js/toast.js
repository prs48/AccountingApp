(function(){
  window.App = window.App || {};
  const TOAST_TIMEOUT = 4500;
  let container;
  function ensure(){ if(container) return; container = document.createElement('div'); container.className='app-toast-container'; Object.assign(container.style,{position:'fixed',right:'16px',bottom:'16px',zIndex:varZ('z-toast')}); document.body.appendChild(container);} 
  function varZ(name){ return getComputedStyle(document.documentElement).getPropertyValue('--'+name)||9000 }
  function show(msg, type='info', timeout=TOAST_TIMEOUT){ ensure(); const el = document.createElement('div'); el.className='toast toast-'+type; el.textContent = msg; Object.assign(el.style,{background:'#fff',padding:'10px 14px',borderRadius:'8px',boxShadow:'0 6px 24px rgba(2,6,23,0.12)',marginTop:'8px'}); container.appendChild(el); setTimeout(()=>{ el.style.opacity=0; setTimeout(()=>el.remove(),300); }, timeout); return el; }
  const toast = { success:(m,t)=>show(m,'success',t), error:(m,t)=>show(m,'error',t), warning:(m,t)=>show(m,'warning',t), info:(m,t)=>show(m,'info',t) };
  window.App.toast = toast;
})();