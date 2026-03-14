// =====================================================
// SWASTHYA SETU - Referral Page Logic
// js/referral.js — Realtime Database version
// =====================================================

'use strict';

let quickEmergency = false;

document.addEventListener('DOMContentLoaded', () => {
    setupHamburger();
    setupSearch();
    setupQuickGenerate();
    loadRecentTokens();
    checkURLToken();

    // Responsive
    const grid = document.getElementById('referralGrid');
    if (window.innerWidth <= 768 && grid) grid.style.gridTemplateColumns = '1fr';

    // Auto-uppercase token input
    document.getElementById('tokenInput')?.addEventListener('input', function () {
        this.value = this.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    });
});

function setupHamburger() {
    document.getElementById('hamburger')?.addEventListener('click', function () {
        const nav = document.getElementById('navLinks');
        nav.classList.toggle('open');
    });
    window.addEventListener('offline', () => document.getElementById('offlineBanner')?.classList.add('show'));
    window.addEventListener('online', () => document.getElementById('offlineBanner')?.classList.remove('show'));
    if (!navigator.onLine) document.getElementById('offlineBanner')?.classList.add('show');
}

// ── Check URL for token param ──────────────────────────────
function checkURLToken() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
        document.getElementById('tokenInput').value = token.toUpperCase();
        doSearch();
    }
}

// ── Search ─────────────────────────────────────────────────
function setupSearch() {
    document.getElementById('searchBtn')?.addEventListener('click', doSearch);
    document.getElementById('tokenInput')?.addEventListener('keyup', e => {
        if (e.key === 'Enter') doSearch();
    });
}

async function doSearch() {
    const token = document.getElementById('tokenInput').value.trim().toUpperCase();
    if (!token) { showToast('Please enter a referral token', 'warning'); return; }

    const btnText = document.getElementById('searchBtnText');
    const loader = document.getElementById('searchLoader');
    const btn = document.getElementById('searchBtn');
    btnText.style.display = 'none'; loader.style.display = 'inline-block'; btn.disabled = true;

    const resultPanel = document.getElementById('lookupResultPanel');
    const empty = document.getElementById('emptyState');
    const generated = document.getElementById('generatedCard');
    resultPanel.style.display = 'none';
    generated.style.display = 'none';
    empty.style.display = 'none';
    resultPanel.innerHTML = '<div style="text-align:center;padding:2rem;"><div class="loader" style="width:32px;height:32px;border-color:var(--primary);border-top-color:transparent;margin:0 auto;"></div><p style="margin-top:1rem;">Loading patient record…</p></div>';
    resultPanel.style.display = 'block';

    try {
        const snap = await db.ref('patients/' + token).once('value');
        if (!snap.exists()) {
            resultPanel.innerHTML = `<div class="alert alert-danger"><span class="alert-icon">❌</span><span>No patient found with token <strong>${token}</strong>. Check the token and try again.</span></div>`;
            btnText.style.display = 'inline'; loader.style.display = 'none'; btn.disabled = false;
            return;
        }
        const data = { id: snap.key, ...snap.val() };
        saveRecentToken(token, data.name);
        renderResult(data);
    } catch (e) {
        resultPanel.innerHTML = `<div class="alert alert-warning"><span class="alert-icon">⚠️</span><span>Could not fetch online record. Check Firebase config or your internet connection.<br><small>${e.message}</small></span></div>`;
    } finally {
        btnText.style.display = 'inline'; loader.style.display = 'none'; btn.disabled = false;
    }
}

function renderResult(p) {
    const risk = getRiskLevel(p.riskScore || 0);
    const panel = document.getElementById('lookupResultPanel');
    panel.innerHTML = `
    <div class="card" style="border-top:4px solid ${risk.color};">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:1.25rem;flex-wrap:wrap;gap:0.75rem;">
        <div>
          <code style="font-size:1.1rem;font-weight:700;color:var(--primary-dark);">${p.token}</code>
          ${p.isEmergency ? '<span class="emergency-badge" style="margin-left:0.5rem;">🚨 EMERGENCY</span>' : ''}
          <p style="font-size:0.8rem;color:var(--text-3);margin-top:0.25rem;">${p.createdAt ? formatDate(p.createdAt) : 'Offline record'}</p>
        </div>
        ${p.status === 'treated' ? '<span class="badge badge-green" style="font-size:0.9rem;">✅ Treated</span>' : '<span class="badge badge-amber" style="font-size:0.9rem;">⏳ Pending</span>'}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1rem;" class="grid grid-2">
        <div style="padding:0.75rem;background:var(--bg-2);border-radius:var(--radius);">
          <div style="font-size:0.72rem;color:var(--text-3);font-weight:700;text-transform:uppercase;margin-bottom:0.5rem;">Patient Info</div>
          <p style="font-size:0.875rem;"><strong>${p.name}</strong></p>
          <p style="font-size:0.85rem;">${p.age}y / ${p.gender}</p>
          <p style="font-size:0.85rem;">📍 ${p.village}</p>
        </div>
        <div style="padding:0.75rem;background:var(--bg-2);border-radius:var(--radius);">
          <div style="font-size:0.72rem;color:var(--text-3);font-weight:700;text-transform:uppercase;margin-bottom:0.5rem;">Vitals</div>
          <p style="font-size:0.85rem;">🌡️ ${p.temperature || '—'}°F</p>
          <p style="font-size:0.85rem;">💉 ${p.bloodPressure || '—'}</p>
          <p style="font-size:0.85rem;">❤️ ${p.pulse || '—'} bpm</p>
          <p style="font-size:0.85rem;font-weight:700;margin-top:0.5rem;color:${risk.color};">Risk: ${p.riskScore || 0}/100 (${risk.label})</p>
        </div>
      </div>

      <div style="padding:0.75rem;background:var(--bg-2);border-radius:var(--radius);margin-bottom:1rem;">
        <div style="font-size:0.72rem;color:var(--text-3);font-weight:700;text-transform:uppercase;margin-bottom:0.5rem;">Symptoms</div>
        <p style="font-size:0.875rem;">${p.symptoms}</p>
      </div>

      ${p.medicines ? `<div style="padding:0.75rem;background:var(--secondary-light);border-radius:var(--radius);margin-bottom:1rem;">
        <div style="font-size:0.72rem;color:var(--secondary-dark);font-weight:700;text-transform:uppercase;margin-bottom:0.5rem;">PHC Medicines</div>
        <p style="font-size:0.875rem;">${p.medicines}</p>
      </div>` : ''}

      ${p.diagnosis ? `<div style="padding:0.75rem;background:var(--primary-light);border-radius:var(--radius);margin-bottom:1rem;">
        <div style="font-size:0.72rem;color:var(--primary-dark);font-weight:700;text-transform:uppercase;margin-bottom:0.5rem;">Hospital Diagnosis</div>
        <p style="font-size:0.875rem;">${p.diagnosis}</p>
        ${p.treatment ? `<p style="font-size:0.875rem;margin-top:0.5rem;"><strong>Treatment:</strong> ${p.treatment}</p>` : ''}
      </div>` : ''}

      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.5rem;">
        <a href="hospital-dashboard.html" class="btn btn-primary btn-sm">🏥 Open in Hospital Dashboard</a>
        <button class="btn btn-outline btn-sm" onclick="window.print()">🖨️ Print</button>
      </div>
    </div>`;
    panel.style.display = 'block';
}

// ── Quick Generate ─────────────────────────────────────────
function setupQuickGenerate() {
    document.getElementById('quickEmergencyBtn')?.addEventListener('click', () => {
        quickEmergency = !quickEmergency;
        const btn = document.getElementById('quickEmergencyBtn');
        btn.textContent = quickEmergency ? '✅ Emergency ON' : '🚨 Emergency';
        btn.style.background = quickEmergency ? '#b91c1c' : '';
    });

    document.getElementById('quickGenerateBtn')?.addEventListener('click', async () => {
        const name = document.getElementById('quickName').value.trim();
        const age = document.getElementById('quickAge').value;
        const village = document.getElementById('quickVillage').value.trim();
        const symptoms = document.getElementById('quickSymptoms').value.trim();

        if (!name) { showToast('Patient name is required', 'error'); return; }

        const token = generateToken();
        const riskScore = calculateRiskScore({ symptoms, isEmergency: quickEmergency });
        const riskLevel = getRiskLevel(riskScore);

        const data = {
            token, name, age: parseInt(age) || 0,
            gender: 'Unknown', village: village || 'Unknown',
            symptoms: symptoms || 'Not specified',
            riskScore, riskLevel: riskLevel.label,
            isEmergency: quickEmergency, status: 'pending',
            createdAt: navigator.onLine ? firebase.database.ServerValue.TIMESTAMP : Date.now()
        };

        try {
            if (navigator.onLine) {
                await db.ref('patients/' + token).set(data);
                showToast(`✅ Referral generated: ${token}`, 'success');
            } else {
                OfflineQueue.add(data);
                showToast(`📱 Offline — saved locally: ${token}`, 'warning');
            }
        } catch (e) {
            OfflineQueue.add(data);
            showToast(`📱 Saved locally: ${token}`, 'warning');
        }

        showGeneratedToken(token, name, quickEmergency);
        saveRecentToken(token, name);

        // Reset
        document.getElementById('quickName').value = '';
        document.getElementById('quickAge').value = '';
        document.getElementById('quickVillage').value = '';
        document.getElementById('quickSymptoms').value = '';
        if (quickEmergency) {
            quickEmergency = false;
            document.getElementById('quickEmergencyBtn').textContent = '🚨 Emergency';
            document.getElementById('quickEmergencyBtn').style.background = '';
        }
    });

    document.getElementById('copyGenToken')?.addEventListener('click', () => {
        const t = document.getElementById('generatedToken').textContent;
        navigator.clipboard.writeText(t).then(() => showToast('Token copied!', 'success'));
    });
}

function showGeneratedToken(token, name, emergency) {
    document.getElementById('emptyState').style.display = 'none';
    document.getElementById('lookupResultPanel').style.display = 'none';

    const card = document.getElementById('generatedCard');
    const badge = document.getElementById('emergencyGeneratedBadge');
    const qrEl = document.getElementById('generatedQR');

    document.getElementById('generatedToken').textContent = token;
    document.getElementById('generatedPatientName').textContent = name;
    badge.style.display = emergency ? 'block' : 'none';
    qrEl.innerHTML = '';

    if (typeof QRCode !== 'undefined') {
        new QRCode(qrEl, {
            text: `https://fullstack-f7848.web.app/referral.html?token=${token}`,
            width: 160, height: 160,
            colorDark: '#0f172a', colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.H
        });
    }
    card.style.display = 'block';
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ── Recent Tokens ──────────────────────────────────────────
function saveRecentToken(token, name) {
    const key = 'swas_recent_tokens';
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = stored.filter(t => t.token !== token);
    filtered.unshift({ token, name, at: Date.now() });
    localStorage.setItem(key, JSON.stringify(filtered.slice(0, 5)));
    loadRecentTokens();
}

function loadRecentTokens() {
    const key = 'swas_recent_tokens';
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    const container = document.getElementById('recentTokens');
    if (!container) return;
    container.innerHTML = stored.map(t =>
        `<button class="badge badge-blue" style="cursor:pointer;padding:0.35rem 0.75rem;font-size:0.8rem;" onclick="quickLookup('${t.token}')" title="${t.name}">${t.token}</button>`
    ).join('') || '<span style="font-size:0.8rem;color:var(--text-3);">No recent lookups</span>';
}

function quickLookup(token) {
    document.getElementById('tokenInput').value = token;
    doSearch();
}

// ── Helpers (Missing from referral.js) ─────────────────────
function generateToken() {
    const year = new Date().getFullYear();
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let rand = '';
    for (let i = 0; i < 4; i++) rand += chars.charAt(Math.floor(Math.random() * chars.length));
    return `SWAS-${year}-${rand}`;
}

function calculateRiskScore(data) {
    let score = 0;
    const s = (data.symptoms || '').toLowerCase();

    if (s.includes('fever') && s.includes('chills')) score += 30;
    else if (s.includes('fever')) score += 15;

    if (s.includes('cough') && s.includes('breath')) score += 40;
    else if (s.includes('cough')) score += 10;

    if (s.includes('chest pain')) score += 50;
    if (s.includes('bleeding')) score += 40;
    if (s.includes('unconscious') || s.includes('faint')) score += 60;

    if (data.isEmergency) score += 50;

    return Math.min(100, score);
}

function getRiskLevel(score) {
    if (score >= 70) return { label: 'CRITICAL', color: '#dc2626' };
    if (score >= 40) return { label: 'HIGH', color: '#ea580c' };
    if (score >= 20) return { label: 'MODERATE', color: '#ca8a04' };
    return { label: 'LOW', color: '#16a34a' };
}

function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(100%)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function formatDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString('en-IN') + ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}


