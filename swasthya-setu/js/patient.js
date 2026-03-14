// =====================================================
// SWASTHYA SETU - Patient Dashboard Logic
// js/patient.js — Realtime Database version
// =====================================================

'use strict';

let isEmergency = false;
let currentQR = null;
let allPatients = [];

// ── DOM Ready ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    setupSidebar();
    setupTabs();
    setupForm();
    setupModals();
    setupSearch();
    loadPatients();
    updateQuickStats();
    checkOutbreaks();
    updateOfflineQueueUI();
    setupDeleteAll();

    // Responsive
    if (window.innerWidth <= 768) {
        document.getElementById('sidebarToggle').style.display = 'flex';
        document.getElementById('registerGrid').style.gridTemplateColumns = '1fr';
    }
    window.addEventListener('resize', () => {
        const grid = document.getElementById('registerGrid');
        if (grid) grid.style.gridTemplateColumns = window.innerWidth <= 768 ? '1fr' : '1fr 360px';
    });
});

// ── Sidebar Toggle ─────────────────────────────────────────
function setupSidebar() {
    const toggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    if (toggle) {
        toggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    }
    // Sidebar nav links
    document.querySelectorAll('.sidebar-nav a[data-tab]').forEach(link => {
        link.addEventListener('click', e => {
            e.preventDefault();
            const tab = link.dataset.tab;
            activateTab(tab === 'register' ? 'tabRegister' : tab === 'history' ? 'tabHistory' : 'tabReferrals',
                tab === 'register' ? 'panelRegister' : tab === 'history' ? 'panelHistory' : 'panelReferrals');
            document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
            link.classList.add('active');
        });
    });
}

// ── Tabs ───────────────────────────────────────────────────
function setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.target;
            document.querySelectorAll('.tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            document.getElementById(target).classList.add('active');
            if (target === 'panelHistory') renderHistoryTable(allPatients);
            if (target === 'panelReferrals') renderReferralsGrid(allPatients);
        });
    });
}

function activateTab(btnId, panelId) {
    document.querySelectorAll('.tab-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    const btn = document.getElementById(btnId);
    const panel = document.getElementById(panelId);
    if (btn) { btn.classList.add('active'); btn.setAttribute('aria-selected', 'true'); }
    if (panel) panel.classList.add('active');
}

// ── Emergency Buttons ──────────────────────────────────────
function setupForm() {
    ['emergencyBtn', 'emergencyTopBtn'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', (e) => toggleEmergency(e));
    });

    // Risk score live calculation
    ['temperature', 'bloodPressure', 'pulse', 'symptoms'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', liveRiskScore);
    });

    // Form submit
    const form = document.getElementById('patientForm');
    if (form) form.addEventListener('submit', handlePatientSubmit);

    // Reset
    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', resetForm);

    // Print & Copy
    document.getElementById('printBtn')?.addEventListener('click', () => window.print());
    document.getElementById('copyTokenBtn')?.addEventListener('click', () => {
        const token = document.getElementById('tokenDisplay').textContent;
        navigator.clipboard.writeText(token).then(() => showToast('Token copied to clipboard!', 'success'));
    });
}

function toggleEmergency(e) {
    if (e) e.preventDefault();
    isEmergency = !isEmergency;

    const emBtn = document.getElementById('emergencyBtn');
    const topBtn = document.getElementById('emergencyTopBtn');

    if (isEmergency) {
        if (emBtn) { emBtn.textContent = '✅ Emergency Mode ON'; emBtn.style.background = '#b91c1c'; }
        if (topBtn) { topBtn.textContent = '✅ ON'; topBtn.style.background = '#b91c1c'; }
        showToast('⚡ Emergency mode enabled — This referral will be marked URGENT', 'warning', 5000);
    } else {
        if (emBtn) { emBtn.textContent = '🚨 Emergency Referral'; emBtn.style.background = ''; }
        if (topBtn) { topBtn.textContent = '🚨 Emergency'; topBtn.style.background = ''; }
    }
    liveRiskScore();
}

function liveRiskScore() {
    const data = {
        temperature: document.getElementById('temperature')?.value,
        bloodPressure: document.getElementById('bloodPressure')?.value,
        pulse: document.getElementById('pulse')?.value,
        symptoms: document.getElementById('symptoms')?.value,
        isEmergency
    };
    const score = calculateRiskScore(data);
    const level = getRiskLevel(score);
    const ring = document.getElementById('riskRing');
    const numEl = document.getElementById('riskNumber');
    const labelEl = document.getElementById('riskLabel');
    const barFill = document.getElementById('riskBarFill');
    const desc = document.getElementById('riskDescription');
    const riskCard = document.getElementById('riskCard');
    if (!ring) return;
    riskCard.style.display = 'block';
    numEl.textContent = score;
    labelEl.textContent = level.label;
    ring.className = `risk-ring ${level.cls}`;
    barFill.style.width = score + '%';
    barFill.style.background = level.color;

    const msgs = {
        LOW: '✅ Vitals appear stable. Routine referral recommended.',
        MEDIUM: '⚠️ Moderate risk detected. Prioritize hospital visit within 24 hours.',
        CRITICAL: '🚨 High risk! Immediate emergency referral required.'
    };
    desc.textContent = msgs[level.label] || '';
}

// ── Patient Form Submit ────────────────────────────────────
async function handlePatientSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('patientName').value.trim();
    const age = document.getElementById('patientAge').value;
    const gender = document.getElementById('patientGender').value;
    const village = document.getElementById('patientVillage').value.trim();
    const symptoms = document.getElementById('symptoms').value.trim();
    const temperature = document.getElementById('temperature').value;
    const bloodPressure = document.getElementById('bloodPressure').value;
    const pulse = document.getElementById('pulse').value;
    const medicines = document.getElementById('medicines').value.trim();
    const phone = document.getElementById('patientPhone').value.trim();

    // Validation
    if (!name || !age || !gender || !village || !symptoms) {
        showToast('Please fill all required fields', 'error');
        return;
    }

    const submitBtn = document.getElementById('submitBtn');
    const submitText = document.getElementById('submitText');
    const loader = document.getElementById('submitLoader');
    submitText.style.display = 'none';
    loader.style.display = 'inline-block';
    submitBtn.disabled = true;

    const token = generateToken();
    const riskScore = calculateRiskScore({ temperature, bloodPressure, pulse, symptoms, isEmergency });
    const riskLevel = getRiskLevel(riskScore);

    const patientData = {
        token,
        name,
        age: parseInt(age),
        gender,
        village,
        phone,
        symptoms,
        temperature,
        bloodPressure,
        pulse,
        medicines,
        riskScore,
        riskLevel: riskLevel.label,
        isEmergency,
        status: 'pending',
        createdAt: isOnline() ? firebase.database.ServerValue.TIMESTAMP : Date.now(),
        updatedAt: isOnline() ? firebase.database.ServerValue.TIMESTAMP : Date.now()
    };

    try {
        if (isOnline()) {
            await db.ref('patients/' + token).set(patientData);
            showToast(`✅ Patient registered! Token: ${token}`, 'success', 6000);
        } else {
            // Offline fallback
            OfflineQueue.add(patientData);
            updateOfflineQueueUI();
            showToast(`📱 Saved offline. Token: ${token} (will sync when online)`, 'warning', 6000);
        }

        displayToken(token, isEmergency, riskScore);
        loadPatients();
        updateQuickStats();
        if (isEmergency) toggleEmergency();

    } catch (err) {
        console.error(err);
        // Save offline on Firebase error
        OfflineQueue.add(patientData);
        updateOfflineQueueUI();
        displayToken(token, isEmergency, riskScore);
        showToast(`📱 Saved locally. Will sync when online. Token: ${token}`, 'warning', 6000);
    } finally {
        submitText.style.display = 'inline';
        loader.style.display = 'none';
        submitBtn.disabled = false;
    }
}

function isOnline() { return navigator.onLine; }

function displayToken(token, emergency, riskScore) {
    const card = document.getElementById('tokenCard');
    const display = document.getElementById('tokenDisplay');
    const badge = document.getElementById('emergencyBadgeWrap');
    const qrEl = document.getElementById('qrcode');

    card.style.display = 'block';
    display.textContent = token;
    badge.style.display = emergency ? 'block' : 'none';

    // QR Code
    qrEl.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
        currentQR = new QRCode(qrEl, {
            text: `https://fullstack-f7848.web.app/referral.html?token=${token}`,
            width: 180,
            height: 180,
            colorDark: '#0f172a',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.H
        });
    }

    // Also show risk
    liveRiskScore();
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ── Load Patients ──────────────────────────────────────────
async function loadPatients() {
    try {
        const snap = await db.ref('patients').once('value');
        const data = snap.val() || {};
        allPatients = Object.values(data).sort((a, b) => {
            const ta = a.createdAt || 0;
            const tb = b.createdAt || 0;
            return tb - ta; // desc
        });

        // Merge offline queue
        const queue = OfflineQueue.getAll();
        queue.forEach(q => {
            if (!allPatients.find(p => p.token === q.token)) {
                allPatients.unshift({ ...q, _offline: true });
            }
        });

        renderHistoryTable(allPatients);
        renderReferralsGrid(allPatients);
        updateQuickStats();
        checkOutbreaks();
    } catch (err) {
        // Offline: show local queue
        allPatients = OfflineQueue.getAll().map(q => ({ ...q, _offline: true }));
        renderHistoryTable(allPatients);
        renderReferralsGrid(allPatients);
    }
}

// ── History Table ──────────────────────────────────────────
function renderHistoryTable(patients) {
    const tbody = document.getElementById('historyTableBody');
    if (!tbody) return;

    if (!patients.length) {
        tbody.innerHTML = '<tr><td colspan="9" class="table-empty">🏥 No patient records yet. Register the first patient using the form.</td></tr>';
        return;
    }

    tbody.innerHTML = patients.map(p => {
        const risk = getRiskLevel(p.riskScore || 0);
        const statusBadge = p.status === 'treated'
            ? '<span class="badge badge-green">✅ Treated</span>'
            : p.isEmergency
                ? '<span class="badge badge-red">🚨 Emergency</span>'
                : '<span class="badge badge-amber">⏳ Pending</span>';
        const offlineBadge = p._offline ? '<span class="badge badge-gray" style="margin-left:4px;">📱 Offline</span>' : '';
        const riskBadge = `<span class="badge" style="background:${risk.color}20;color:${risk.color};">${risk.label}</span>`;
        const date = p.createdAt ? formatDate(p.createdAt) : 'Offline';

        return `<tr data-token="${p.token}">
      <td><input type="checkbox" class="row-checkbox" value="${p.token}" ${p._offline ? 'disabled title="Cannot delete offline records"' : ''}></td>
      <td><code style="font-size:0.78rem;background:var(--primary-light);color:var(--primary-dark);padding:2px 8px;border-radius:6px;">${p.token}</code>${offlineBadge}</td>
      <td><strong>${p.name}</strong></td>
      <td>${p.age}y / ${p.gender}</td>
      <td>📍 ${p.village}</td>
      <td style="max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${p.symptoms}">${p.symptoms}</td>
      <td>${riskBadge}</td>
      <td>${statusBadge}</td>
      <td style="white-space:nowrap;font-size:0.8rem;">${date}</td>
      <td>
        <div style="display:flex;gap:0.4rem;">
          <button class="btn btn-ghost btn-sm" onclick="viewPatient('${p.token}')" title="View details">👁️</button>
          <button class="btn btn-outline btn-sm" onclick="editPatient('${p.token}')" title="Edit">✏️</button>
          ${p.status !== 'treated' ? `<button class="btn btn-sm" style="background:var(--secondary-light);color:var(--secondary-dark);" onclick="markTreated('${p.token}')" title="Mark as treated">✅</button>` : ''}
        </div>
      </td>
    </tr>`;
    }).join('');

    // Setup selection logic after render
    setupCheckboxSelection();
}

// ── Referrals Grid ─────────────────────────────────────────
function renderReferralsGrid(patients) {
    const grid = document.getElementById('referralsGrid');
    if (!grid) return;

    if (!patients.length) {
        grid.innerHTML = '<div class="card" style="text-align:center;grid-column:1/-1;padding:3rem;"><div style="font-size:3rem;margin-bottom:1rem;">📋</div><p>No referrals yet.</p></div>';
        return;
    }

    grid.innerHTML = patients.map(p => {
        const risk = getRiskLevel(p.riskScore || 0);
        const urgentBanner = p.isEmergency ? '<div class="emergency-badge" style="width:fit-content;margin-bottom:0.75rem;">🚨 EMERGENCY</div>' : '';
        return `
    <div class="card" style="border-top:4px solid ${risk.color};">
      ${urgentBanner}
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.75rem;">
        <code style="font-size:0.85rem;font-weight:700;color:var(--primary-dark);background:var(--primary-light);padding:3px 10px;border-radius:6px;">${p.token}</code>
        ${p.status === 'treated' ? '<span class="badge badge-green">✅ Treated</span>' : '<span class="badge badge-amber">⏳ Pending</span>'}
      </div>
      <h4 style="margin-bottom:0.25rem;">${p.name}</h4>
      <p style="font-size:0.82rem;margin-bottom:0.75rem;">📍 ${p.village} · ${p.age}y ${p.gender}</p>
      <p style="font-size:0.82rem;margin-bottom:0.75rem;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${p.symptoms}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:0.75rem;border-top:1px solid var(--border);">
        <span style="font-size:0.8rem;color:${risk.color};font-weight:700;">Risk: ${p.riskScore || 0}/100</span>
        <div style="display:flex;gap:0.5rem;">
          <button class="btn btn-ghost btn-sm" onclick="viewPatient('${p.token}')">View</button>
        </div>
      </div>
    </div>`;
    }).join('');
}

// ── Search & Filter ────────────────────────────────────────
function setupSearch() {
    const searchInput = document.getElementById('searchInput');
    const statusFilter = document.getElementById('statusFilter');

    const filter = () => {
        const q = (searchInput?.value || '').toLowerCase();
        const s = statusFilter?.value || '';
        const filtered = allPatients.filter(p => {
            const matchText = !q || p.name.toLowerCase().includes(q) || p.token.toLowerCase().includes(q) || p.village.toLowerCase().includes(q);
            const matchStatus = !s || p.status === s;
            return matchText && matchStatus;
        });
        renderHistoryTable(filtered);
    };

    searchInput?.addEventListener('input', filter);
    statusFilter?.addEventListener('change', filter);
}

// ── Quick Stats ────────────────────────────────────────────
function updateQuickStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayDocs = allPatients.filter(d => {
        if (!d.createdAt) return false;
        const dt = new Date(d.createdAt);
        return dt >= today;
    });
    document.getElementById('todayCount').textContent = todayDocs.length;
    document.getElementById('pendingCount').textContent = allPatients.filter(d => d.status === 'pending').length;
    document.getElementById('emergencyCount').textContent = allPatients.filter(d => d.isEmergency).length;
    document.getElementById('offlineQueueCount').textContent = typeof OfflineQueue !== 'undefined' ? OfflineQueue.count() : 0;
}

function updateOfflineQueueUI() {
    const count = OfflineQueue.count();
    const badge = document.getElementById('offlineCount');
    if (badge) {
        badge.style.display = count > 0 ? 'inline-block' : 'none';
        badge.textContent = `${count} queued`;
    }
    const el = document.getElementById('offlineQueueCount');
    if (el) el.textContent = count;
}

// ── Outbreak Detection ─────────────────────────────────────
function checkOutbreaks() {
    const docs = allPatients.filter(d => d.status === 'pending');
    const outbreaks = detectOutbreaks(docs);
    renderOutbreakAlerts(outbreaks);
}

function detectOutbreaks(patients) {
    const villageSymptoms = {};
    patients.forEach(p => {
        const key = p.village?.toLowerCase();
        if (!key) return;
        if (!villageSymptoms[key]) villageSymptoms[key] = [];
        villageSymptoms[key].push(p.symptoms?.toLowerCase() || '');
    });

    const commonKeywords = ['fever', 'vomiting', 'diarrhoea', 'diarrhea', 'cough', 'rash', 'malaria', 'dengue', 'cholera', 'typhoid', 'jaundice'];
    const outbreaks = [];

    Object.entries(villageSymptoms).forEach(([village, symptomsList]) => {
        if (symptomsList.length < 3) return; // Need at least 3 patients
        commonKeywords.forEach(kw => {
            const matches = symptomsList.filter(s => s.includes(kw)).length;
            if (matches >= 3) {
                // Check if already added for this village+keyword
                if (!outbreaks.find(o => o.village === village && o.symptom === kw)) {
                    outbreaks.push({ village: village.charAt(0).toUpperCase() + village.slice(1), symptom: kw, count: matches });
                }
            }
        });
    });

    return outbreaks;
}

function renderOutbreakAlerts(outbreaks) {
    const container = document.getElementById('outbreakContainer');
    if (!container) return;
    container.innerHTML = outbreaks.map(o => `
    <div class="outbreak-alert" style="margin-bottom:1rem;">
      <div class="outbreak-icon">⚠️</div>
      <div>
        <div class="outbreak-title">Disease Outbreak Alert — ${o.village}</div>
        <div class="outbreak-body">
          <strong>${o.count} patients</strong> from <strong>${o.village}</strong> reported <strong>${o.symptom}</strong> symptoms.
          This may indicate a local outbreak. Alert district health authorities immediately.
          <div style="margin-top:0.75rem;">
            <button class="btn btn-sm btn-emergency" onclick="alertVillageOfficer('${o.village}', '${o.symptom}', this, ${o.count})">📱 Save & Alert Officer</button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

// ── View Patient ───────────────────────────────────────────
function viewPatient(token) {
    const p = allPatients.find(x => x.token === token);
    if (!p) return;
    const risk = getRiskLevel(p.riskScore || 0);
    document.getElementById('viewModalTitle').textContent = `🧑‍⚕️ ${p.name}`;
    document.getElementById('viewModalBody').innerHTML = `
    <div style="display:grid;gap:1rem;">
      <div style="display:flex;gap:1rem;flex-wrap:wrap;align-items:center;padding:1rem;background:var(--bg-2);border-radius:var(--radius);">
        <div style="flex:1;">
          <code style="font-size:1rem;font-weight:700;color:var(--primary-dark);">${p.token}</code>
          ${p.isEmergency ? '<span class="emergency-badge" style="margin-left:0.5rem;">🚨 EMERGENCY</span>' : ''}
          <p style="margin-top:0.35rem;font-size:0.85rem;">Registered: ${p.createdAt ? formatDate(p.createdAt) : 'Offline'}</p>
        </div>
        <div style="text-align:right;">
          ${p.status === 'treated' ? '<span class="badge badge-green" style="font-size:0.9rem;padding:0.3rem 0.8rem;">✅ Treated</span>' : '<span class="badge badge-amber" style="font-size:0.9rem;padding:0.3rem 0.8rem;">⏳ Pending</span>'}
        </div>
      </div>

      <div class="form-row">
        <div><strong>Name:</strong> ${p.name}</div>
        <div><strong>Age/Gender:</strong> ${p.age}y / ${p.gender}</div>
      </div>
      <div class="form-row">
        <div><strong>Village:</strong> 📍 ${p.village}</div>
        <div><strong>Phone:</strong> ${p.phone || '—'}</div>
      </div>

      <div style="padding:1rem;background:var(--bg-2);border-radius:var(--radius);">
        <strong style="display:block;margin-bottom:0.5rem;">❤️ Vitals</strong>
        <div class="form-row-3" style="font-size:0.875rem;">
          <div>🌡️ Temp: <strong>${p.temperature || '—'}°F</strong></div>
          <div>💉 BP: <strong>${p.bloodPressure || '—'}</strong></div>
          <div>❤️ Pulse: <strong>${p.pulse || '—'} bpm</strong></div>
        </div>
      </div>

      <div style="padding:1rem;background:var(--bg-2);border-radius:var(--radius);">
        <strong style="display:block;margin-bottom:0.5rem;">🩺 Symptoms</strong>
        <p style="font-size:0.875rem;">${p.symptoms}</p>
      </div>

      ${p.medicines ? `<div style="padding:1rem;background:var(--secondary-light);border-radius:var(--radius);">
        <strong style="display:block;margin-bottom:0.5rem;">💊 Medicines Prescribed</strong>
        <p style="font-size:0.875rem;">${p.medicines}</p>
      </div>` : ''}

      ${p.diagnosis ? `<div style="padding:1rem;background:var(--primary-light);border-radius:var(--radius);">
        <strong style="display:block;margin-bottom:0.5rem;">🏥 Hospital Diagnosis</strong>
        <p style="font-size:0.875rem;">${p.diagnosis}</p>
        ${p.treatment ? `<strong style="display:block;margin-top:0.5rem;">Treatment:</strong><p style="font-size:0.875rem;">${p.treatment}</p>` : ''}
      </div>` : ''}

      <div style="display:flex;align-items:center;gap:1rem;padding:1rem;border-radius:var(--radius);background:${risk.color}15;border:1px solid ${risk.color}40;">
        <div style="text-align:center;">
          <div style="font-size:2rem;font-weight:800;color:${risk.color};">${p.riskScore || 0}</div>
          <div style="font-size:0.7rem;color:var(--text-3);">Risk Score</div>
        </div>
        <div>
          <span class="badge" style="background:${risk.color}20;color:${risk.color};font-size:0.85rem;">${risk.label} RISK</span>
        </div>
      </div>
    </div>
  `;
    document.getElementById('viewModal').classList.add('open');
}

// ── Edit Patient ───────────────────────────────────────────
function editPatient(token) {
    const p = allPatients.find(x => x.token === token);
    if (!p) return;
    document.getElementById('editToken').value = p.token;
    document.getElementById('editName').value = p.name || '';
    document.getElementById('editAge').value = p.age || '';
    document.getElementById('editGender').value = p.gender || 'Male';
    document.getElementById('editVillage').value = p.village || '';
    document.getElementById('editSymptoms').value = p.symptoms || '';
    document.getElementById('editTemp').value = p.temperature || '';
    document.getElementById('editBP').value = p.bloodPressure || '';
    document.getElementById('editPulse').value = p.pulse || '';
    document.getElementById('editMedicines').value = p.medicines || '';
    document.getElementById('editModal').classList.add('open');
}

// ── Mark Treated ───────────────────────────────────────────
async function markTreated(token) {
    if (!confirm('Mark this patient as treated?')) return;
    try {
        await db.ref('patients/' + token).update({ status: 'treated', updatedAt: firebase.database.ServerValue.TIMESTAMP });
        showToast('Patient marked as treated ✅', 'success');
        loadPatients();
    } catch (e) {
        showToast('Failed to update: ' + e.message, 'error');
    }
}

// ── Modals ─────────────────────────────────────────────────
function setupModals() {
    // Close buttons
    document.getElementById('closeEditModal')?.addEventListener('click', () => document.getElementById('editModal').classList.remove('open'));
    document.getElementById('cancelEdit')?.addEventListener('click', () => document.getElementById('editModal').classList.remove('open'));
    document.getElementById('closeViewModal')?.addEventListener('click', () => document.getElementById('viewModal').classList.remove('open'));

    // Overlay click to close
    ['editModal', 'viewModal'].forEach(id => {
        document.getElementById(id)?.addEventListener('click', e => {
            if (e.target.id === id) e.target.classList.remove('open');
        });
    });

    // Edit form submit
    document.getElementById('editForm')?.addEventListener('submit', async e => {
        e.preventDefault();
        const token = document.getElementById('editToken').value;
        const updates = {
            name: document.getElementById('editName').value,
            age: parseInt(document.getElementById('editAge').value),
            gender: document.getElementById('editGender').value,
            village: document.getElementById('editVillage').value,
            symptoms: document.getElementById('editSymptoms').value,
            temperature: document.getElementById('editTemp').value,
            bloodPressure: document.getElementById('editBP').value,
            pulse: document.getElementById('editPulse').value,
            medicines: document.getElementById('editMedicines').value,
            updatedAt: firebase.database.ServerValue.TIMESTAMP
        };
        updates.riskScore = calculateRiskScore(updates);
        updates.riskLevel = getRiskLevel(updates.riskScore).label;
        try {
            await db.ref('patients/' + token).update(updates);
            showToast('Patient record updated ✅', 'success');
            document.getElementById('editModal').classList.remove('open');
            loadPatients();
        } catch (err) {
            showToast('Error updating: ' + err.message, 'error');
        }
    });
}

// ── Reset Form ─────────────────────────────────────────────
function resetForm() {
    document.getElementById('patientForm').reset();
    document.getElementById('tokenCard').style.display = 'none';
    document.getElementById('riskCard').style.display = 'none';
    isEmergency = false;
    const emBtn = document.getElementById('emergencyBtn');
    if (emBtn) { emBtn.textContent = '🚨 Emergency Referral'; emBtn.style.background = ''; }
}

// ── Add Symptom Chip ───────────────────────────────────────
window.addSymptom = function (sym) {
    const el = document.getElementById('symptoms');
    if (!el) return;
    if (el.value.trim() === '') {
        el.value = sym;
    } else if (!el.value.toLowerCase().includes(sym.toLowerCase())) {
        el.value += ', ' + sym;
    }
    el.dispatchEvent(new Event('input')); // Trigger live risk score
    el.focus();
};

// ── Delete All Patients ────────────────────────────────────
function setupDeleteAll() {
    const btn = document.getElementById('deleteAllBtn');
    if (!btn) return;

    btn.addEventListener('click', async () => {
        if (!navigator.onLine) {
            showToast("Cannot delete records while offline.", "error");
            return;
        }

        const confirmMsg = "⚠️ WARNING: This will permanently delete ALL patient records and referrals from the database.\n\nAre you absolutely sure you want to proceed?";
        if (confirm(confirmMsg)) {
            // Further confirmation just in case
            if (prompt("Type 'DELETE' to confirm:") === 'DELETE') {
                try {
                    btn.disabled = true;
                    btn.innerHTML = '⏳ Deleting...';

                    await db.ref('patients').remove();

                    // Clear local array and re-render
                    allPatients = [];
                    renderHistoryTable(allPatients);
                    renderMyReferralsTable(allPatients);
                    updateQuickStats();

                    showToast("✅ All patient records have been deleted.", "success", 5000);
                } catch (e) {
                    console.error("Delete all error:", e);
                    showToast("Failed to delete records.", "error");
                } finally {
                    btn.disabled = false;
                    btn.innerHTML = '🗑️ Delete All Records';
                }
            } else {
                showToast("Deletion cancelled.", "info");
            }
        }
    });
}

// ── Checkbox Selection ─────────────────────────────────────
function setupCheckboxSelection() {
    const selectAll = document.getElementById('selectAllCheckbox');
    const deleteBtn = document.getElementById('deleteSelectedBtn');
    const tableBody = document.getElementById('historyTableBody');

    if (!selectAll || !deleteBtn || !tableBody) return;

    // We will attach listeners once to stable elements, and infer state dynamically.

    // Reset Master State on re-setup
    selectAll.checked = false;
    deleteBtn.style.display = 'none';

    // Helper to evaluate dynamic state
    const updateSelectionState = () => {
        const checkBoxes = Array.from(document.querySelectorAll('.row-checkbox:not([disabled])'));
        const checkedBoxes = checkBoxes.filter(cb => cb.checked);

        deleteBtn.style.display = checkedBoxes.length > 0 ? 'block' : 'none';
        deleteBtn.innerHTML = `🗑️ Delete Selected (${checkedBoxes.length})`;

        const deleteAllBtn = document.getElementById('deleteAllBtn');
        if (deleteAllBtn) deleteAllBtn.style.display = checkedBoxes.length > 0 ? 'none' : 'block';

        // Update select-all only if there are checkboxes
        if (checkBoxes.length > 0) {
            selectAll.checked = checkedBoxes.length === checkBoxes.length;
        } else {
            selectAll.checked = false;
        }
    };

    // Attach master toggle just once (ensure we don't multiply attach using a flag)
    if (!selectAll.dataset.listenerAttached) {
        selectAll.addEventListener('change', (e) => {
            const rowCheckboxes = document.querySelectorAll('.row-checkbox:not([disabled])');
            rowCheckboxes.forEach(cb => cb.checked = e.target.checked);
            updateSelectionState();
        });
        selectAll.dataset.listenerAttached = 'true';
    }

    // Attach delegate listener to table body for dynamic inner checkboxes
    if (!tableBody.dataset.listenerAttached) {
        tableBody.addEventListener('change', (e) => {
            if (e.target.classList.contains('row-checkbox')) {
                updateSelectionState();
            }
        });
        tableBody.dataset.listenerAttached = 'true';
    }

    // Attach delete button listener just once
    if (!deleteBtn.dataset.listenerAttached) {
        deleteBtn.addEventListener('click', async () => {
            if (!navigator.onLine) {
                showToast("Cannot delete records while offline.", "error");
                return;
            }

            const checkedBoxes = Array.from(document.querySelectorAll('.row-checkbox:checked'));
            if (checkedBoxes.length === 0) return;

            if (confirm(`Are you sure you want to permanently delete ${checkedBoxes.length} patient record(s)?`)) {
                try {
                    deleteBtn.disabled = true;
                    deleteBtn.innerHTML = '⏳ Deleting...';

                    // Construct multi-path update to delete in one network request
                    const updates = {};
                    checkedBoxes.forEach(cb => {
                        updates[cb.value] = null;
                    });

                    await db.ref('patients').update(updates);

                    // Re-render implicitly un-checks everything because DOM is rebuilt, but explicitly update UI:
                    selectAll.checked = false;
                    deleteBtn.style.display = 'none';
                    const deleteAllBtn = document.getElementById('deleteAllBtn');
                    if (deleteAllBtn) deleteAllBtn.style.display = 'block';

                    await loadPatients();

                    showToast(`✅ Successfully deleted ${checkedBoxes.length} record(s).`, "success");
                } catch (e) {
                    console.error("Delete selected error:", e);
                    showToast("Failed to delete selected records.", "error");
                } finally {
                    deleteBtn.disabled = false;
                    deleteBtn.innerHTML = '🗑️ Delete Selected';
                }
            }
        });
        deleteBtn.dataset.listenerAttached = 'true';
    }
}
