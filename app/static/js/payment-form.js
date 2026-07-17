const byId = (id) => document.getElementById(id);

const state = {
  token: sessionStorage.getItem('auth_token') || '',
  parties: [],
};

function currency(value) {
  return `₹${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

function showMessage(message, isError = false) {
  const box = byId('messageBox');
  box.hidden = false;
  box.textContent = message;
  box.className = `message${isError ? ' error' : ''}`;
}

function selectedParty() {
  const selectedId = Number(byId('partySelect').value);
  return state.parties.find((party) => party.id === selectedId) || null;
}

function syncPartyType() {
  const party = selectedParty();
  if (!party) return;
  byId('partyTypeSelect').value = party.party_type;
  updatePreview();
}

function updatePreview() {
  const party = selectedParty();
  byId('previewParty').textContent = party ? party.name : '—';
  byId('previewType').textContent = byId('paymentTypeSelect').value;
  byId('previewMethod').textContent = byId('paymentMethodSelect').value.replace('_', ' ');
  byId('previewAmount').textContent = currency(byId('amountInput').value || 0);
}

function draftPayload() {
  return {
    party_id: Number(byId('partySelect').value),
    party_type: byId('partyTypeSelect').value,
    payment_type: byId('paymentTypeSelect').value,
    amount: Number(byId('amountInput').value || 0),
    payment_method: byId('paymentMethodSelect').value,
    reference_number: byId('referenceInput').value,
    payment_date: byId('paymentDateInput').value,
    remarks: byId('remarksInput').value,
    status: byId('statusSelect').value,
  };
}

function saveDraft() {
  localStorage.setItem('payment-form-draft', JSON.stringify(draftPayload()));
  showMessage('Draft saved locally.');
}

function restoreDraft() {
  const raw = localStorage.getItem('payment-form-draft');
  if (!raw) return;
  try {
    const draft = JSON.parse(raw);
    if (draft.party_id) byId('partySelect').value = String(draft.party_id);
    if (draft.party_type) byId('partyTypeSelect').value = draft.party_type;
    if (draft.payment_type) byId('paymentTypeSelect').value = draft.payment_type;
    if (draft.amount) byId('amountInput').value = draft.amount;
    if (draft.payment_method) byId('paymentMethodSelect').value = draft.payment_method;
    if (draft.reference_number) byId('referenceInput').value = draft.reference_number;
    if (draft.payment_date) byId('paymentDateInput').value = draft.payment_date;
    if (draft.remarks) byId('remarksInput').value = draft.remarks;
    if (draft.status) byId('statusSelect').value = draft.status;
    updatePreview();
  } catch (error) {
    console.error(error);
  }
}

async function loadParties() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch('/parties', { headers });
  if (!response.ok) throw new Error('Unable to load parties');

  state.parties = await response.json();
  byId('partySelect').innerHTML = state.parties.map((party) => `<option value="${party.id}">${party.name}</option>`).join('');
  syncPartyType();
}

async function submitPayment() {
  const payload = {
    party_id: Number(byId('partySelect').value),
    payment_type: byId('paymentTypeSelect').value,
    amount: Number(byId('amountInput').value || 0),
    payment_method: byId('paymentMethodSelect').value,
    reference_number: byId('referenceInput').value,
    payment_date: byId('paymentDateInput').value,
    remarks: byId('remarksInput').value,
    status: byId('statusSelect').value,
    created_by: 'system',
  };

  if (payload.amount <= 0) {
    showMessage('Amount must be greater than zero.', true);
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
  };

  const response = await fetch('/api/payments', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    showMessage(error.detail || 'Unable to create payment.', true);
    return;
  }

  localStorage.removeItem('payment-form-draft');
  showMessage('Payment created successfully. Redirecting to payments list...');
  window.setTimeout(() => {
    window.location.href = '/payments';
  }, 600);
}

function bindEvents() {
  byId('partySelect').addEventListener('change', syncPartyType);
  byId('paymentTypeSelect').addEventListener('change', updatePreview);
  byId('paymentMethodSelect').addEventListener('change', updatePreview);
  byId('amountInput').addEventListener('input', updatePreview);

  byId('saveDraftBtn').addEventListener('click', saveDraft);
  byId('submitBtn').addEventListener('click', submitPayment);

  document.addEventListener('keydown', (event) => {
    const isShortcut = event.ctrlKey || event.metaKey;
    if (!isShortcut) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      saveDraft();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  byId('paymentDateInput').value = todayString();
  bindEvents();

  try {
    await loadParties();
    restoreDraft();
  } catch (error) {
    showMessage(error.message, true);
  }

  updatePreview();
});
