document.addEventListener('DOMContentLoaded', () => {
  const sidebar = document.getElementById('sidebar');
  const toggle = document.getElementById('sidebarToggle');
  const overlay = document.getElementById('sidebarOverlay');
  const clock = document.getElementById('liveClock');
  const searchInput = document.getElementById('globalSearch');
  const profileToggle = document.getElementById('profileToggle');
  const profileDropdown = document.getElementById('profileDropdown');
  const kpiGrid = document.getElementById('kpiGrid');
  const notificationsList = document.getElementById('notificationsList');
  const stockAlertsList = document.getElementById('stockAlertsList');
  const topCustomersList = document.getElementById('topCustomersList');
  const receivablesList = document.getElementById('receivablesList');
  const recentTransactionsBody = document.getElementById('recentTransactionsBody');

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

  const formatCurrency = (value) => {
    const number = Number(value ?? 0);
    return `₹${number.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  };

  const populateUserInfo = () => {
    const rawUser = sessionStorage.getItem('auth_user');
    const user = rawUser ? JSON.parse(rawUser) : null;
    const fullName = user?.full_name || 'Operations User';
    const role = user?.role || 'user';
    const displayName = fullName.split(' ')[0] || fullName;

    document.getElementById('welcomeUserName').textContent = `Welcome back, ${displayName}`;
    document.getElementById('welcomeUserValue').textContent = fullName;
    document.getElementById('welcomeCompanyName').textContent = 'Rafiya Traders Pvt. Ltd.';
    document.getElementById('welcomeFinancialPeriod').textContent = 'FY 2025-26';
    document.getElementById('financialPeriodBadge').textContent = 'FY 2025-26';
    document.getElementById('topbarProfileName').textContent = fullName;
    document.getElementById('topbarProfileRole').textContent = role.charAt(0).toUpperCase() + role.slice(1);
    document.getElementById('profileAvatar').textContent = displayName.slice(0, 2).toUpperCase();
    document.getElementById('welcomeMeta').textContent = `Rafiya Traders Pvt. Ltd. • Financial Period: FY 2025-26 • Role: ${role}`;
  };

  const renderList = (container, items, renderItem) => {
    if (!container) return;
    if (!items?.length) {
      container.innerHTML = '<li><span>No data available yet.</span></li>';
      return;
    }
    container.innerHTML = items.map(renderItem).join('');
  };

  const renderKpis = (kpis = []) => {
    if (!kpiGrid) return;
    kpiGrid.innerHTML = kpis.map((item) => `
      <article class="kpi-card">
        <div class="kpi-card__label">${item.label}</div>
        <div class="kpi-card__value">${item.value}</div>
        <div class="kpi-card__meta ${item.tone === 'warning' ? 'is-warning' : item.tone === 'positive' ? 'is-positive' : ''}">${item.meta}</div>
      </article>
    `).join('');
  };

  const renderTransactions = (transactions = []) => {
    if (!recentTransactionsBody) return;
    recentTransactionsBody.innerHTML = transactions.map((row) => `
      <tr>
        <td>${row.date}</td>
        <td>${row.transaction}</td>
        <td>${row.party}</td>
        <td>${row.amount}</td>
        <td><span class="pill ${row.status === 'Pending' ? 'pill--warning' : 'pill--success'}">${row.status}</span></td>
      </tr>
    `).join('');
  };

  const renderDashboard = (payload) => {
    populateUserInfo();
    renderKpis(payload.kpis || []);
    renderList(notificationsList, payload.notifications || [], (item) => `<li><strong>${item.title}</strong><span>${item.meta}</span></li>`);
    renderList(stockAlertsList, payload.stock_alerts || [], (item) => `<li><strong>${item.name}</strong><span>${item.meta}</span></li>`);
    renderList(topCustomersList, payload.top_customers || [], (item) => `<li><strong>${item.name}</strong><span>${item.meta}</span></li>`);
    renderList(receivablesList, payload.receivables || [], (item) => `<li><strong>${item.name}</strong><span>${item.meta}</span></li>`);
    renderTransactions(payload.recent_transactions || []);
    document.getElementById('welcomeCompanyName').textContent = payload.company_name || 'Your Company';
    document.getElementById('welcomeFinancialPeriod').textContent = payload.financial_period || 'Current period';
    document.getElementById('financialPeriodBadge').textContent = payload.financial_period || 'Current period';
  };

  const loadSummary = async () => {
    try {
      const headers = {};
      const token = sessionStorage.getItem('auth_token');
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch('/dashboard/summary', { headers });
      if (!response.ok) throw new Error('Unable to load dashboard summary');
      const payload = await response.json();
      renderDashboard(payload);
    } catch (error) {
      renderDashboard({
        company_name: 'Rafiya Traders Pvt. Ltd.',
        financial_period: 'FY 2025-26',
        kpis: [
          { label: 'Revenue', value: formatCurrency(180000), meta: 'This month', tone: 'positive' },
          { label: 'Profit', value: formatCurrency(490000), meta: 'Estimated', tone: 'positive' },
          { label: 'Expenses', value: formatCurrency(380000), meta: 'This month', tone: 'neutral' },
          { label: 'Receivables', value: formatCurrency(480000), meta: 'Outstanding', tone: 'warning' },
        ],
        notifications: [
          { title: '3 invoices due tomorrow', meta: 'Collections priority' },
          { title: 'Supplier bill approval pending', meta: 'Procurement review' },
          { title: 'Inventory reorder recommended', meta: 'Low stock items' },
        ],
        stock_alerts: [
          { name: 'Office chairs', meta: '4 units left' },
          { name: 'Printer ink', meta: '2 units left' },
        ],
        top_customers: [
          { name: 'Northwind Traders', meta: 'Customer account' },
          { name: 'Blue Peak Ltd', meta: 'Customer account' },
        ],
        receivables: [
          { name: 'Atlas Supplies', meta: 'Open balance pending' },
          { name: 'Solace Interiors', meta: 'Open balance pending' },
        ],
        recent_transactions: [
          { date: '11 Jul', transaction: 'Invoice #INV-1042', party: 'Northwind Traders', amount: '₹84,500', status: 'Posted' },
          { date: '10 Jul', transaction: 'Payment received', party: 'Blue Peak Ltd', amount: '₹19,900', status: 'Cleared' },
          { date: '09 Jul', transaction: 'Purchase bill #PB-221', party: 'Metro Supplies', amount: '₹41,120', status: 'Pending' },
        ],
      });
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
  populateUserInfo();
  loadSummary();

  if (window.Chart) {
    const ctx = document.getElementById('revenueChart');
    if (ctx) {
      new Chart(ctx, {
        type: 'line',
        data: {
          labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
          datasets: [{
            label: 'Revenue',
            data: [3.2, 3.7, 4.1, 4.6, 5.2, 5.8, 6.4],
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.16)',
            borderWidth: 3,
            fill: true,
            tension: 0.35,
            pointRadius: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { callback: (value) => `₹${value}L` } },
          },
        },
      });
    }
  }

  if (window.lucide) window.lucide.createIcons();

  window.addEventListener('resize', () => {
    if (window.innerWidth > 760) closeSidebar();
  });
});
