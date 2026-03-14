// =====================================================
// SWASTHYA SETU - Hospital Dashboard Logic
// js/hospital.js — Realtime Database version
// =====================================================

'use strict';

let currentUser = null;
let allReferrals = [];
let diagnosisMarkComplete = false;

// ── Auth State ─────────────────────────────────────────────
auth.onAuthStateChanged(user => {
    if (user) {
        currentUser = user;
        showDashboard(user);
    } else {
        showLogin();
    }
});

// ── Login ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    setupLoginForm();
    setupSidebar();
    setupTabs();
    setupLookup();
    setupDiagnosisModal();
});

function showLogin() {
    document.getElementById('loginPage').style.display = 'flex';
    document.getElementById('dashboardPage').style.display = 'none';
}

function showDashboard(user) {
    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('dashboardPage').style.display = 'block';
    const name = user.displayName || user.email?.split('@')[0] || 'Doctor';
    document.getElementById('doctorNameTop').textContent = name;
    document.getElementById('doctorNameSidebar').textContent = name;
    loadAllReferrals();
}

function setupLoginForm() {
    const form = document.getElementById('loginForm');
    const togglePwd = document.getElementById('togglePassword');

    togglePwd?.addEventListener('click', () => {
        const inp = document.getElementById('loginPassword');
        inp.type = inp.type === 'password' ? 'text' : 'password';
        togglePwd.textContent = inp.type === 'password' ? '👁️' : '🙈';
    });

    form?.addEventListener('submit', async e => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        await doLogin(email, password);
    });

    document.getElementById('logoutBtn')?.addEventListener('click', async () => {
        await auth.signOut();
        showLogin();
        showToast('Logged out successfully', 'info');
    });
}

async function doLogin(email, password) {
    const btn = document.getElementById('loginBtn');
    const btnText = document.getElementById('loginBtnText');
    const loader = document.getElementById('loginLoader');
    const errBox = document.getElementById('loginError');
    const errMsg = document.getElementById('loginErrorMsg');

    btnText.style.display = 'none';
    loader.style.display = 'inline-block';
    btn.disabled = true;
    errBox.style.display = 'none';

    try {
        await auth.signInWithEmailAndPassword(email, password);
    } catch (err) {
        errBox.style.display = 'flex';
        const msgs = {
            'auth/user-not-found': 'No account found with this email.',
            'auth/wrong-password': 'Incorrect password.',
            'auth/invalid-email': 'Invalid email format.',
            'auth/too-many-requests': 'Too many attempts. Try again later.',
            'auth/network-request-failed': 'Network error. Check your connection.',
        };
        errMsg.textContent = msgs[err.code] || err.message || 'Login failed.';
    } finally {
        btnText.style.display = 'inline';
        loader.style.display = 'none';
        btn.disabled = false;
    }
}

// ── Sidebar & Tabs ─────────────────────────────────────────
function setupSidebar() {
    const toggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    if (toggle) {
        toggle.style.display = window.innerWidth <= 768 ? 'flex' : 'none';
        toggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    }
    window.addEventListener('resize', () => {
        if (toggle) toggle.style.display = window.innerWidth <= 768 ? 'flex' : 'none';
    });
}

function setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.target;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(target)?.classList.add('active');
            if (target === 'panelAnalytics') renderMiniCharts();
            if (target === 'panelQueue') renderQueueGrid(allReferrals);
        });
    });

    document.getElementById('refreshBtn')?.addEventListener('click', loadAllReferrals);
    document.getElementById('queueFilter')?.addEventListener('change', function () {
        const val = this.value;
        let filtered = allReferrals;
        if (val === 'emergency') filtered = allReferrals.filter(r => r.isEmergency);
        else if (val) filtered = allReferrals.filter(r => r.status === val);
        renderQueueGrid(filtered);
    });
}

// ── Load Referrals ─────────────────────────────────────────
async function loadAllReferrals() {
    try {
        const snap = await db.ref('patients').once('value');
        const data = snap.val() || {};
        allReferrals = Object.values(data).sort((a, b) => {
            const ta = a.createdAt || 0;
            const tb = b.createdAt || 0;
            return tb - ta; // desc
        });
        updateStats();
        renderRecentTable();
        renderQueueGrid(allReferrals);
        checkOutbreaksHospital();
    } catch (e) {
        console.error('Load error:', e);
        showToast('Error loading referrals. Check Firebase config.', 'error');
        // Show demo data for presentation
        allReferrals = getDemoData();
        updateStats();
        renderRecentTable();
        renderQueueGrid(allReferrals);
    }
}

function getDemoData() {
    return [
        { token: 'SWAS-2026-A1B2', name: 'Ramesh Kumar', age: 45, gender: 'Male', village: 'Rampur', symptoms: 'High fever since 3 days, severe headache, body aches', temperature: '103.5', bloodPressure: '130/90', pulse: '110', medicines: 'Paracetamol 500mg', riskScore: 58, riskLevel: 'MEDIUM', isEmergency: false, status: 'pending', createdAt: null },
        { token: 'SWAS-2026-C3D4', name: 'Priya Devi', age: 28, gender: 'Female', village: 'Singhpur', symptoms: 'Difficulty breathing, chest pain, high fever', temperature: '104.2', bloodPressure: '150/100', pulse: '125', medicines: 'Amoxicillin', riskScore: 82, riskLevel: 'CRITICAL', isEmergency: true, status: 'pending', createdAt: null },
        { token: 'SWAS-2026-E5F6', name: 'Arjun Singh', age: 12, gender: 'Male', village: 'Rampur', symptoms: 'Fever, vomiting, diarrhea for 2 days', temperature: '101', bloodPressure: '100/70', pulse: '95', medicines: 'ORS, Zinc', riskScore: 35, riskLevel: 'LOW', isEmergency: false, status: 'treated', createdAt: null },
        { token: 'SWAS-2026-G7H8', name: 'Sunita Bai', age: 60, gender: 'Female', village: 'Kotla', symptoms: 'Severe chest pain, shortness of breath', temperature: '99', bloodPressure: '180/110', pulse: '130', medicines: 'Aspirin, SOS', riskScore: 90, riskLevel: 'CRITICAL', isEmergency: true, status: 'pending', createdAt: null },
    ];
}

function updateStats() {
    const total = allReferrals.length;
    const pending = allReferrals.filter(r => r.status === 'pending').length;
    const treated = allReferrals.filter(r => r.status === 'treated').length;
    const emergency = allReferrals.filter(r => r.isEmergency).length;
    document.getElementById('statTotal').textContent = total;
    document.getElementById('statPending').textContent = pending;
    document.getElementById('statTreated').textContent = treated;
    document.getElementById('statEmergency').textContent = emergency;
}

// ── Recent Table ───────────────────────────────────────────
function renderRecentTable() {
    const tbody = document.getElementById('recentTableBody');
    const rows = allReferrals.slice(0, 10); // show latest 10
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="table-empty">No referrals yet.</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map(r => {
        const risk = getRiskLevel(r.riskScore || 0);
        const statusBadge = r.status === 'treated'
            ? '<span class="badge badge-green">✅ Treated</span>'
            : r.isEmergency
                ? '<span class="badge badge-red">🚨 Emergency</span>'
                : '<span class="badge badge-amber">⏳ Pending</span>';
        return `<tr>
      <td><code style="font-size:0.78rem;background:var(--primary-light);color:var(--primary-dark);padding:2px 8px;border-radius:6px;">${r.token}</code></td>
      <td><strong>${r.name}</strong><br><span style="font-size:0.78rem;color:var(--text-3);">${r.age}y / ${r.gender}</span></td>
      <td>📍 ${r.village}</td>
      <td style="max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.symptoms}</td>
      <td><span style="color:${risk.color};font-weight:700;">${r.riskScore || 0}</span>&nbsp;<span class="badge" style="background:${risk.color}20;color:${risk.color};">${risk.label}</span></td>
      <td>${statusBadge}</td>
      <td>
        <div style="display:flex;gap:0.4rem;">
          <button class="btn btn-ghost btn-sm" onclick="showPatientLookup('${r.token}')">👁️ View</button>
          ${r.status !== 'treated' ? `<button class="btn btn-sm" style="background:var(--primary-light);color:var(--primary-dark);" onclick="openDiagnosis('${r.token}')">🩺 Diagnose</button>` : ''}
        </div>
      </td>
    </tr>`;
    }).join('');
}

// ── Queue Grid ─────────────────────────────────────────────
function renderQueueGrid(referrals) {
    const grid = document.getElementById('queueGrid');
    if (!grid) return;
    if (!referrals.length) {
        grid.innerHTML = '<div style="text-align:center;grid-column:1/-1;padding:3rem;color:var(--text-3);">No referrals match the filter.</div>';
        return;
    }
    grid.innerHTML = referrals.map(r => {
        const risk = getRiskLevel(r.riskScore || 0);
        const urgentBanner = r.isEmergency ? '<div class="emergency-badge" style="width:fit-content;margin-bottom:0.75rem;font-size:0.7rem;">🚨 EMERGENCY</div>' : '';
        return `
    <div class="card" style="border-top:4px solid ${risk.color};position:relative;">
      ${urgentBanner}
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:0.75rem;">
        <code style="font-size:0.8rem;font-weight:700;color:var(--primary-dark);background:var(--primary-light);padding:2px 8px;border-radius:6px;">${r.token}</code>
        ${r.status === 'treated' ? '<span class="badge badge-green">✅ Treated</span>' : '<span class="badge badge-amber">⏳ Pending</span>'}
      </div>
      <h4 style="margin-bottom:0.2rem;">${r.name}</h4>
      <p style="font-size:0.82rem;color:var(--text-3);margin-bottom:0.6rem;">📍 ${r.village} · ${r.age}y ${r.gender}</p>
      <p style="font-size:0.82rem;margin-bottom:0.75rem;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${r.symptoms}</p>
      <div style="display:flex;gap:0.5rem;justify-content:space-between;align-items:center;padding-top:0.75rem;border-top:1px solid var(--border);">
        <span style="font-size:0.78rem;font-weight:700;color:${risk.color};">Risk: ${r.riskScore || 0}/100 · ${risk.label}</span>
        <div style="display:flex;gap:0.4rem;">
          <button class="btn btn-ghost btn-sm" onclick="showPatientLookup('${r.token}')">👁️</button>
          ${r.status !== 'treated' ? `<button class="btn btn-primary btn-sm" onclick="openDiagnosis('${r.token}')">🩺 Diagnose</button>` : ''}
        </div>
      </div>
    </div>`;
    }).join('');
}

// ── Patient Lookup ─────────────────────────────────────────
function setupLookup() {
    document.getElementById('searchTokenBtn')?.addEventListener('click', doLookup);
    document.getElementById('tokenSearchInput')?.addEventListener('keyup', e => {
        if (e.key === 'Enter') doLookup();
    });
    document.getElementById('tokenSearchInput')?.addEventListener('input', function () {
        this.value = this.value.toUpperCase();
    });
    document.getElementById('clearLookupBtn')?.addEventListener('click', () => {
        document.getElementById('tokenSearchInput').value = '';
        document.getElementById('lookupResult').style.display = 'none';
        document.getElementById('lookupEmpty').style.display = 'block';
    });
}

async function doLookup() {
    const token = document.getElementById('tokenSearchInput').value.trim().toUpperCase();
    if (!token) { showToast('Please enter a referral token', 'warning'); return; }

    const resultEl = document.getElementById('lookupResult');
    const emptyEl = document.getElementById('lookupEmpty');
    resultEl.innerHTML = '<div style="text-align:center;padding:2rem;"><div class="loader" style="border-color:var(--primary);border-top-color:transparent;width:32px;height:32px;margin:0 auto;"></div><p style="margin-top:1rem;">Fetching patient record…</p></div>';
    resultEl.style.display = 'block';
    emptyEl.style.display = 'none';

    try {
        const snap = await db.ref('patients/' + token).once('value');
        if (!snap.exists()) {
            // Try local demo data
            const demo = getDemoData().find(d => d.token === token);
            if (demo) { renderLookupResult(demo); return; }
            resultEl.innerHTML = `<div class="alert alert-danger"><span class="alert-icon">❌</span><span>No patient found with token <strong>${token}</strong>. Verify the token and try again.</span></div>`;
            return;
        }
        const data = { id: snap.key, ...snap.val() };
        renderLookupResult(data);
    } catch (e) {
        // Try local cache
        const local = allReferrals.find(r => r.token === token);
        if (local) { renderLookupResult(local); return; }
        resultEl.innerHTML = `<div class="alert alert-danger"><span class="alert-icon">❌</span><span>Error fetching record: ${e.message}</span></div>`;
    }
}

function renderLookupResult(p) {
    const risk = getRiskLevel(p.riskScore || 0);
    document.getElementById('lookupResult').innerHTML = `
    <div class="card" style="border-top:4px solid ${risk.color};">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:1rem;margin-bottom:1.25rem;">
        <div>
          <code style="font-size:1.1rem;font-weight:700;color:var(--primary-dark);">${p.token}</code>
          ${p.isEmergency ? '<span class="emergency-badge" style="margin-left:0.5rem;">🚨 EMERGENCY</span>' : ''}
        </div>
        ${p.status === 'treated' ? '<span class="badge badge-green" style="font-size:0.9rem;padding:0.35rem 0.9rem;">✅ Treated</span>' : '<span class="badge badge-amber" style="font-size:0.9rem;padding:0.35rem 0.9rem;">⏳ Pending</span>'}
      </div>

      <div class="grid grid-2" style="gap:1rem;margin-bottom:1rem;">
        <div style="padding:1rem;background:var(--bg-2);border-radius:var(--radius);">
          <div style="font-size:0.75rem;color:var(--text-3);font-weight:600;text-transform:uppercase;margin-bottom:0.75rem;">Patient Info</div>
          <p><strong>Name:</strong> ${p.name}</p>
          <p><strong>Age:</strong> ${p.age}y | <strong>Gender:</strong> ${p.gender}</p>
          <p><strong>Village:</strong> 📍 ${p.village}</p>
          <p><strong>Phone:</strong> ${p.phone || '—'}</p>
          <p><strong>Registered:</strong> ${p.createdAt ? formatDate(p.createdAt) : 'Offline'}</p>
        </div>
        <div style="padding:1rem;background:var(--bg-2);border-radius:var(--radius);">
          <div style="font-size:0.75rem;color:var(--text-3);font-weight:600;text-transform:uppercase;margin-bottom:0.75rem;">Vitals</div>
          <p>🌡️ <strong>Temp:</strong> ${p.temperature || '—'}°F</p>
          <p>💉 <strong>BP:</strong> ${p.bloodPressure || '—'}</p>
          <p>❤️ <strong>Pulse:</strong> ${p.pulse || '—'} bpm</p>
          <div style="margin-top:1rem;padding:0.75rem;background:${risk.color}15;border-radius:var(--radius-sm);border:1px solid ${risk.color}30;">
            <div style="font-size:1.5rem;font-weight:800;color:${risk.color};">${p.riskScore || 0}/100</div>
            <div style="font-size:0.75rem;color:${risk.color};font-weight:700;">${risk.label} RISK</div>
          </div>
        </div>
      </div>

      <div style="padding:1rem;background:var(--bg-2);border-radius:var(--radius);margin-bottom:1rem;">
        <div style="font-size:0.75rem;color:var(--text-3);font-weight:600;text-transform:uppercase;margin-bottom:0.5rem;">Symptoms</div>
        <p>${p.symptoms}</p>
      </div>

      ${p.medicines ? `<div style="padding:1rem;background:var(--secondary-light);border-radius:var(--radius);margin-bottom:1rem;">
        <div style="font-size:0.75rem;color:var(--secondary-dark);font-weight:600;text-transform:uppercase;margin-bottom:0.5rem;">Medicines (PHC)</div>
        <p>${p.medicines}</p>
      </div>` : ''}

      ${p.diagnosis ? `<div style="padding:1rem;background:var(--primary-light);border-radius:var(--radius);margin-bottom:1rem;">
        <div style="font-size:0.75rem;color:var(--primary-dark);font-weight:600;text-transform:uppercase;margin-bottom:0.5rem;">Hospital Diagnosis</div>
        <p>${p.diagnosis}</p>
        ${p.treatment ? `<div style="margin-top:0.5rem;"><strong>Treatment:</strong> ${p.treatment}</div>` : ''}
        ${p.doctorNotes ? `<div style="margin-top:0.5rem;"><strong>Notes:</strong> ${p.doctorNotes}</div>` : ''}
        ${p.followUpDate ? `<div style="margin-top:0.5rem;"><strong>Follow-up:</strong> ${p.followUpDate}</div>` : ''}
      </div>` : ''}

      ${p.status !== 'treated' ? `
      <div style="display:flex;gap:0.75rem;margin-top:0.5rem;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="openDiagnosis('${p.token}')">🩺 Add Diagnosis</button>
        <button class="btn btn-secondary" onclick="quickMarkTreated('${p.token}')">✅ Mark Treated</button>
      </div>` : ''}
    </div>`;
}

function showPatientLookup(token) {
    // Switch to lookup tab
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelector('[data-target="panelLookup"]')?.classList.add('active');
    document.getElementById('panelLookup')?.classList.add('active');
    document.getElementById('tokenSearchInput').value = token;
    doLookup();
}

// ── Outbreak Alerts ────────────────────────────────────────
function checkOutbreaksHospital() {
    const outbreaks = detectOutbreaksFromList(allReferrals);
    const container = document.getElementById('outbreakBannerContainer');
    const indicator = document.getElementById('outbreakIndicator');
    if (indicator) indicator.style.display = outbreaks.length ? 'block' : 'none';
    if (!container) return;
    container.innerHTML = outbreaks.map(o => `
    <div class="outbreak-alert" style="margin-bottom:1rem;">
      <div class="outbreak-icon">⚠️</div>
      <div>
        <div class="outbreak-title">🚨 Disease Outbreak Alert — ${o.village}</div>
        <div class="outbreak-body"><strong>${o.count} patients</strong> from <strong>${o.village}</strong> report <strong>${o.symptom}</strong> symptoms. Notify District Health Officer.</div>
      </div>
    </div>
  `).join('');
}

function detectOutbreaksFromList(patients) {
    const villageSymptoms = {};
    patients.forEach(p => {
        const key = (p.village || '').toLowerCase();
        if (!key) return;
        if (!villageSymptoms[key]) villageSymptoms[key] = [];
        villageSymptoms[key].push((p.symptoms || '').toLowerCase());
    });
    const keywords = ['fever', 'vomiting', 'diarrhoea', 'diarrhea', 'cough', 'rash', 'malaria', 'dengue', 'cholera', 'typhoid', 'jaundice', 'tuberculosis', 'covid'];
    const outbreaks = [];
    Object.entries(villageSymptoms).forEach(([village, list]) => {
        if (list.length < 3) return;
        keywords.forEach(kw => {
            const matches = list.filter(s => s.includes(kw)).length;
            if (matches >= 3 && !outbreaks.find(o => o.village === village && o.symptom === kw)) {
                outbreaks.push({ village: village.charAt(0).toUpperCase() + village.slice(1), symptom: kw, count: matches });
            }
        });
    });
    return outbreaks;
}

// ── Diagnosis Modal ────────────────────────────────────────
function setupDiagnosisModal() {
    document.getElementById('closeDiagnosisModal')?.addEventListener('click', () => {
        document.getElementById('diagnosisModal').classList.remove('open');
    });
    document.getElementById('cancelDiagnosis')?.addEventListener('click', () => {
        document.getElementById('diagnosisModal').classList.remove('open');
    });
    document.getElementById('diagnosisModal')?.addEventListener('click', e => {
        if (e.target.id === 'diagnosisModal') e.target.classList.remove('open');
    });
    document.getElementById('markCompletedBtn')?.addEventListener('click', () => {
        diagnosisMarkComplete = true;
        document.getElementById('diagnosisForm').requestSubmit();
    });
    document.getElementById('diagnosisForm')?.addEventListener('submit', handleDiagnosisSubmit);
}

function openDiagnosis(token) {
    const p = allReferrals.find(r => r.token === token) || getDemoData().find(d => d.token === token);
    if (!p) return;
    diagnosisMarkComplete = false;
    document.getElementById('diagnosisToken').value = token;
    document.getElementById('diagnosisModalTitle').textContent = `🩺 Diagnose — ${p.name}`;
    document.getElementById('diagnosisPatientInfo').innerHTML = `
    <div style="display:flex;gap:1.5rem;flex-wrap:wrap;">
      <div><strong>Patient:</strong> ${p.name} (${p.age}y / ${p.gender})</div>
      <div><strong>Village:</strong> 📍 ${p.village}</div>
      <div><strong>Token:</strong> <code>${p.token}</code></div>
      <div style="flex-basis:100%;">
        <strong>Symptoms:</strong> ${p.symptoms}
      </div>
      <div>🌡️ Temp: <strong>${p.temperature || '—'}°F</strong></div>
      <div>💉 BP: <strong>${p.bloodPressure || '—'}</strong></div>
      <div>❤️ Pulse: <strong>${p.pulse || '—'} bpm</strong></div>
    </div>
  `;
    document.getElementById('diagnosisText').value = p.diagnosis || '';
    document.getElementById('treatmentText').value = p.treatment || '';
    document.getElementById('doctorNotes').value = p.doctorNotes || '';
    document.getElementById('followUpDate').value = p.followUpDate || '';
    document.getElementById('diagnosisModal').classList.add('open');
}

async function handleDiagnosisSubmit(e) {
    e.preventDefault();
    const token = document.getElementById('diagnosisToken').value;
    const updates = {
        diagnosis: document.getElementById('diagnosisText').value,
        treatment: document.getElementById('treatmentText').value,
        doctorNotes: document.getElementById('doctorNotes').value,
        followUpDate: document.getElementById('followUpDate').value,
        treatedBy: currentUser?.email || 'Doctor',
        updatedAt: firebase.database.ServerValue.TIMESTAMP
    };
    if (diagnosisMarkComplete) updates.status = 'treated';

    try {
        await db.ref('patients/' + token).update(updates);
        showToast(diagnosisMarkComplete ? '✅ Patient marked as treated with diagnosis saved!' : '💾 Diagnosis saved!', 'success');
        document.getElementById('diagnosisModal').classList.remove('open');
        diagnosisMarkComplete = false;
        loadAllReferrals();
    } catch (err) {
        showToast('Error saving: ' + err.message, 'error');
    }
}

async function quickMarkTreated(token) {
    if (!confirm('Mark this patient as treated without adding diagnosis?')) return;
    try {
        await db.ref('patients/' + token).update({ status: 'treated', updatedAt: firebase.database.ServerValue.TIMESTAMP });
        showToast('✅ Patient marked as treated', 'success');
        loadAllReferrals();
        const resultEl = document.getElementById('lookupResult');
        if (resultEl && resultEl.style.display !== 'none') {
            const token2 = document.getElementById('tokenSearchInput').value;
            if (token2) doLookup();
        }
    } catch (e) {
        showToast('Error: ' + e.message, 'error');
    }
}

// ── Mini Charts ────────────────────────────────────────────
let miniCharts = {};
function renderMiniCharts() {
    if (!allReferrals.length) return;
    const refs = allReferrals.length ? allReferrals : getDemoData();

    // Status chart
    const pending = refs.filter(r => r.status === 'pending').length;
    const treated = refs.filter(r => r.status === 'treated').length;
    renderOrUpdateChart('statusChart', 'doughnut', {
        labels: ['Pending', 'Treated'],
        datasets: [{ data: [pending, treated], backgroundColor: ['#f59e0b', '#10b981'], borderWidth: 0 }]
    });

    // Village chart
    const villageCount = {};
    refs.forEach(r => { villageCount[r.village] = (villageCount[r.village] || 0) + 1; });
    const sortedVillages = Object.entries(villageCount).sort((a, b) => b[1] - a[1]).slice(0, 6);
    renderOrUpdateChart('villageChart', 'bar', {
        labels: sortedVillages.map(v => v[0]),
        datasets: [{ label: 'Patients', data: sortedVillages.map(v => v[1]), backgroundColor: '#0ea5e9', borderRadius: 6 }]
    }, { plugins: { legend: { display: false } } });

    // Symptom chart
    const keywords = ['fever', 'cough', 'vomiting', 'pain', 'diarrhea', 'headache', 'rash', 'diabetes', 'anemia', 'malaria', 'dengue', 'typhoid', 'asthma'];
    const symptomCount = {};
    keywords.forEach(k => { symptomCount[k] = refs.filter(r => (r.symptoms || '').toLowerCase().includes(k)).length; });
    const sortedSymptoms = Object.entries(symptomCount).filter(s => s[1] > 0).sort((a, b) => b[1] - a[1]);
    renderOrUpdateChart('symptomChart', 'bar', {
        labels: sortedSymptoms.map(s => s[0].charAt(0).toUpperCase() + s[0].slice(1)),
        datasets: [{ label: 'Cases', data: sortedSymptoms.map(s => s[1]), backgroundColor: '#8b5cf6', borderRadius: 6 }]
    }, { plugins: { legend: { display: false } }, indexAxis: 'y' });

    // Risk chart
    const low = refs.filter(r => (r.riskScore || 0) < 40).length;
    const med = refs.filter(r => (r.riskScore || 0) >= 40 && r.riskScore < 70).length;
    const crit = refs.filter(r => (r.riskScore || 0) >= 70).length;
    renderOrUpdateChart('riskChart', 'doughnut', {
        labels: ['Low', 'Medium', 'Critical'],
        datasets: [{ data: [low, med, crit], backgroundColor: ['#10b981', '#f59e0b', '#ef4444'], borderWidth: 0 }]
    });
}

function renderOrUpdateChart(id, type, data, extraOptions = {}) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (miniCharts[id]) miniCharts[id].destroy();
    miniCharts[id] = new Chart(canvas, {
        type,
        data,
        options: {
            responsive: true,
            plugins: { legend: { position: 'bottom', labels: { font: { size: 11 } } } },
            ...extraOptions
        }
    });
}
