// shell.js — sidebar and topbar behavior extracted from dashboard-shell.js
document.addEventListener('DOMContentLoaded', () => {
  const sidebar = document.getElementById('sidebar');
  const toggle = document.getElementById('sidebarToggle');
  const overlay = document.getElementById('sidebarOverlay');
  const clock = document.getElementById('liveClock');
  const searchInput = document.getElementById('globalSearch');
  const profileToggle = document.getElementById('profileToggle');
  const profileDropdown = document.getElementById('profileDropdown');

  const closeSidebar = () => {
    if (!sidebar) return;
    sidebar.classList.remove('is-open');
    if (overlay) overlay.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  };

  const openSidebar = () => {
    if (!sidebar) return;
    sidebar.classList.add('is-open');
    if (overlay) overlay.hidden = false;
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
  };

  const updateClock = () => {
    if (clock) {
      clock.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  };

  if (toggle && sidebar) {
    toggle.addEventListener('click', () => {
      const isOpen = sidebar.classList.contains('is-open');
      if (isOpen) closeSidebar(); else openSidebar();
    });
  }

  if (overlay) overlay.addEventListener('click', closeSidebar);

  if (searchInput) {
    searchInput.addEventListener('focus', () => {
      searchInput.setAttribute('placeholder', 'Try invoices, parties, or items');
    });
  }

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      searchInput?.focus();
      searchInput?.select();
    }
  });

  if (profileToggle && profileDropdown) {
    profileToggle.addEventListener('click', () => {
      const isHidden = profileDropdown.hasAttribute('hidden');
      if (isHidden) {
        profileDropdown.removeAttribute('hidden');
        profileToggle.setAttribute('aria-expanded', 'true');
      } else {
        profileDropdown.setAttribute('hidden', '');
        profileToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.querySelectorAll('.sidebar__group-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const body = button.nextElementSibling;
      const isExpanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!isExpanded));
      if (body) body.hidden = isExpanded;
    });
  });

  updateClock();
  window.setInterval(updateClock, 1000);

  window.addEventListener('resize', () => {
    if (window.innerWidth > 760) closeSidebar();
  });
});
