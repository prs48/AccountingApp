(function(){
  window.App = window.App || {};
  const BASE = (window.__API_BASE_URL__ || '').replace(/\/$/, '') || '';

  function authHeader(){
    const token = localStorage.getItem('authToken');
    return token ? { 'Authorization': 'Bearer '+token } : {};
  }

  async function request(path, opts={}){
    const url = BASE + path;
    const headers = Object.assign({'Accept':'application/json'}, opts.headers || {}, authHeader());
    const cfg = Object.assign({}, opts, { headers, credentials: 'same-origin' });
    const res = await fetch(url, cfg);
    const text = await res.text();
    const contentType = res.headers.get('content-type') || '';
    if(!res.ok){
      let err = text;
      try{ if(contentType.includes('application/json')) err = JSON.parse(text); }catch(e){}
      const e = new Error(err?.detail || err || 'Request failed');
      e.status = res.status; throw e;
    }
    if(!text) return null;
    if(contentType.includes('application/json')) return JSON.parse(text);
    return text;
  }

  const api = {
    get: (path)=> request(path, { method: 'GET' }),
    post: (path, body)=> request(path, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) }),
    put: (path, body)=> request(path, { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) }),
    delete: (path)=> request(path, { method: 'DELETE' }),
    raw: request,
    BASE
  };

  window.App.api = api;
})();