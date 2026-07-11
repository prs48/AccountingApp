(function(){
  window.App = window.App || {};
  const auth = {};
  auth.getCurrentUser = function(){ try{ return JSON.parse(localStorage.getItem('currentUser')||'null'); }catch(e){ return null } };
  auth.logout = function(){ localStorage.removeItem('authToken'); localStorage.removeItem('currentUser'); window.location.href = '/login'; };
  auth.isLoggedIn = function(){ return !!localStorage.getItem('authToken'); };
  window.App.auth = auth;
})();