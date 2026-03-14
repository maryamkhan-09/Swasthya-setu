// =====================================================
// SWASTHYA SETU - Analytics Dashboard Logic
// js/analytics.js
// =====================================================

'use strict';

let analyticsData = [];
let charts = {};

document.addEventListener('DOMContentLoaded', () => {
    setupHamburger();
    loadAnalyticsData();
    loadSavedAlerts();
    document.getElementById('refreshAll')?.addEventListener('click', loadAnalyticsData);
    document.getElementById('villageSearch')?.addEventListener('input', filterVillageTable);
});

function setupHamburger() {
    document.getElementById('hamburger')?.addEventListener('click', function () {
        document.getElementById('navLinks')?.classList.toggle('open');
    });
}

// ── Load Data ──────────────────────────────────────────────
async function loadAnalyticsData() {
    try {
        const snap = await db.ref('patients').once('value');
        analyticsData = Object.values(snap.val() || {});
    } catch (e) {
        console.warn('Firebase unavailable, attempting to load offline data');
        analyticsData = [];
    }

    if (analyticsData.length < 10) {
        // If Firebase is empty/offline, use demo data as a base
        const demoData = getDemoAnalyticsData();
        // Keep existing actual data (like those already fetched or locally queued ones if we already added them)
        analyticsData = [...analyticsData, ...demoData];
    }

    // Now merge in any Offline Queue items that aren't already in the list
    if (typeof OfflineQueue !== 'undefined') {
        const queued = OfflineQueue.getAll();
        console.log("Analytics loading OFFLINE QUEUE:", queued);
        queued.forEach(q => {
            if (!analyticsData.find(p => p.token === q.token)) {
                analyticsData.push(q);
                console.log(`Merged offline patient: ${q.token}, isEmergency: ${q.isEmergency}`);
            }
        });
    }

    renderHeaderStats();
    renderStatCards();
    renderOutbreaks();
    renderTrendChart();
    renderStatusChart();
    renderVillageChart();
    renderSymptomChart();
    renderRiskChart();
    renderDemographicsChart();
    renderVillageTable();
}

function getDemoAnalyticsData() {
    const villages = ['Rampur', 'Singhpur', 'Kotla', 'Bhawanipur', 'Jaspura', 'Dhanpur', 'Lachmanpur', 'Govindpur'];
    const symptomsList = [
        'High fever, headache, body aches',
        'Cough, cold, sore throat',
        'Fever, vomiting, diarrhea',
        'Chest pain, difficulty breathing',
        'Rash, itching, fever',
        'Severe headache, nausea',
        'Malaria, chills, sweating',
        'Dengue, fever, rash, body pain',
        'Typhoid, fever, stomach pain',
        'Jaundice, weakness, yellowing eyes',
        'Fracture, severe pain, swelling',
        'Fever, cough, fatigue',
        'Diabetes, high blood sugar, frequent urination',
        'Anemia, low hemoglobin, weakness',
        'Tuberculosis, chronic cough, weight loss',
        'Asthma, wheezing, shortness of breath',
        'Cholera, severe diarrhea, dehydration'
    ];
    const genders = ['Male', 'Female', 'Other'];
    const statuses = ['pending', 'pending', 'treated', 'treated', 'treated', 'pending'];
    const data = [];
    for (let i = 0; i < 48; i++) {
        const village = villages[Math.floor(Math.random() * villages.length)];
        const symptoms = symptomsList[Math.floor(Math.random() * symptomsList.length)];
        const age = Math.floor(Math.random() * 70) + 5;
        const gender = genders[Math.floor(Math.random() * (genders.length - 1))];
        const isEmergency = Math.random() < 0.15;
        const temp = (97 + Math.random() * 7).toFixed(1);
        const pulse = Math.floor(60 + Math.random() * 70);
        const sys = Math.floor(100 + Math.random() * 80);
        const dia = Math.floor(60 + Math.random() * 50);
        const riskScore = calculateRiskScore({ temperature: temp, pulse: String(pulse), bloodPressure: `${sys}/${dia}`, symptoms, isEmergency });

        const daysAgo = Math.floor(Math.random() * 14);
        const d = new Date();
        d.setDate(d.getDate() - daysAgo);

        data.push({
            token: `SWAS-2026-${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${Math.floor(Math.random() * 9)}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${Math.floor(Math.random() * 9)}`,
            name: `Patient ${i + 1}`,
            age,
            gender,
            village,
            symptoms,
            temperature: temp,
            pulse: String(pulse),
            bloodPressure: `${sys}/${dia}`,
            riskScore,
            riskLevel: getRiskLevel(riskScore).label,
            isEmergency,
            status: statuses[Math.floor(Math.random() * statuses.length)],
            createdAt: { toDate: () => d },
        });
    }
    return data;
}

// ── Header Stats ───────────────────────────────────────────
function renderHeaderStats() {
    const total = analyticsData.length;
    const villagesSet = new Set(analyticsData.map(d => d.village));
    const outbreaks = detectOutbreaksList(analyticsData).length;
    animateNum('headerTotal', total);
    animateNum('headerVillages', villagesSet.size);
    animateNum('headerOutbreaks', outbreaks);
}

function renderStatCards() {
    const total = analyticsData.length;
    const pending = analyticsData.filter(d => d.status === 'pending').length;
    const treated = analyticsData.filter(d => d.status === 'treated').length;
    const emergency = analyticsData.filter(d => d.isEmergency).length;
    animateNum('sTotal', total);
    animateNum('sPending', pending);
    animateNum('sTreated', treated);
    animateNum('sEmergency', emergency);
}

function animateNum(id, target) {
    const el = document.getElementById(id);
    if (!el) return;
    let cur = 0;
    const step = Math.max(1, Math.ceil(target / 40));
    const timer = setInterval(() => {
        cur = Math.min(cur + step, target);
        el.textContent = cur;
        if (cur >= target) clearInterval(timer);
    }, 25);
}

// ── Outbreaks ──────────────────────────────────────────────
function renderOutbreaks() {
    const outbreaks = detectOutbreaksList(analyticsData);
    const section = document.getElementById('outbreakSection');
    if (!section) return;
    if (!outbreaks.length) {
        section.innerHTML = '<div class="alert alert-success" style="margin-bottom:0;"><span class="alert-icon">✅</span><span>No disease outbreaks detected — all villages look healthy.</span></div>';
        return;
    }
    section.innerHTML = outbreaks.map(o => `
    <div class="outbreak-alert" style="margin-bottom:1rem;">
      <div class="outbreak-icon">🚨</div>
      <div>
        <div class="outbreak-title">Disease Outbreak Alert — ${o.village}</div>
        <div class="outbreak-body">
          <strong>${o.count} patients</strong> from <strong>${o.village}</strong> reported <strong>${o.symptom}</strong> symptoms.
          This indicates a potential disease cluster. Alert the District Health Officer immediately.
          <div style="margin-top:0.75rem;">
            <button class="btn btn-sm btn-emergency" onclick="alertVillageOfficer('${o.village}', '${o.symptom}', this, ${o.count})">📱 Save & Alert Officer</button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

function detectOutbreaksList(patients) {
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
            const count = list.filter(s => s.includes(kw)).length;
            if (count >= 3 && !outbreaks.find(o => o.village === village && o.symptom === kw)) {
                outbreaks.push({ village: village.charAt(0).toUpperCase() + village.slice(1), symptom: kw, count });
            }
        });
    });
    return outbreaks;
}

// ── Chart: Weekly Trend ────────────────────────────────────
function renderTrendChart() {
    const today = new Date();
    const days = [];
    const pendingByDay = [];
    const treatedByDay = [];

    for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        days.push(label);

        const dayStr = d.toDateString();
        const dayPatients = analyticsData.filter(p => {
            if (!p.createdAt) return false;
            const pDate = p.createdAt.toDate ? p.createdAt.toDate() : new Date(p.createdAt);
            return pDate.toDateString() === dayStr;
        });
        pendingByDay.push(dayPatients.filter(p => p.status === 'pending').length);
        treatedByDay.push(dayPatients.filter(p => p.status === 'treated').length);
    }

    createChart('trendChart', 'line', {
        labels: days,
        datasets: [
            {
                label: 'Pending',
                data: pendingByDay,
                borderColor: '#f59e0b',
                backgroundColor: 'rgba(245,158,11,0.1)',
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#f59e0b',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5,
            },
            {
                label: 'Treated',
                data: treatedByDay,
                borderColor: '#10b981',
                backgroundColor: 'rgba(16,185,129,0.1)',
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#10b981',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5,
            },
        ],
    }, {
        plugins: { legend: { position: 'top', labels: { font: { size: 12 }, usePointStyle: true } } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
    });
}

// ── Chart: Status Doughnut ─────────────────────────────────
function renderStatusChart() {
    const pending = analyticsData.filter(d => d.status === 'pending').length;
    const treated = analyticsData.filter(d => d.status === 'treated').length;
    const emergency = analyticsData.filter(d => d.isEmergency && d.status === 'pending').length;
    const regularPending = pending - emergency;

    createChart('statusChart', 'doughnut', {
        labels: ['Regular Pending', 'Emergency', 'Treated'],
        datasets: [{
            data: [regularPending, emergency, treated],
            backgroundColor: ['#f59e0b', '#ef4444', '#10b981'],
            borderWidth: 3,
            borderColor: '#fff',
        }],
    }, {
        cutout: '65%',
        plugins: { legend: { display: false } },
    });

    const total = analyticsData.length;
    const legendEl = document.getElementById('statusLegend');
    if (legendEl) {
        legendEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:0.75rem;">
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <div style="width:12px;height:12px;border-radius:50%;background:#f59e0b;flex-shrink:0;"></div>
          <div><strong>${regularPending}</strong> <span style="color:var(--text-3);font-size:0.85rem;">Pending (${total ? Math.round(regularPending / total * 100) : 0}%)</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <div style="width:12px;height:12px;border-radius:50%;background:#ef4444;flex-shrink:0;"></div>
          <div><strong>${emergency}</strong> <span style="color:var(--text-3);font-size:0.85rem;">Emergency (${total ? Math.round(emergency / total * 100) : 0}%)</span></div>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <div style="width:12px;height:12px;border-radius:50%;background:#10b981;flex-shrink:0;"></div>
          <div><strong>${treated}</strong> <span style="color:var(--text-3);font-size:0.85rem;">Treated (${total ? Math.round(treated / total * 100) : 0}%)</span></div>
        </div>
      </div>`;
    }
}

// ── Chart: Village Bar ─────────────────────────────────────
function renderVillageChart() {
    const count = {};
    analyticsData.forEach(d => { count[d.village] = (count[d.village] || 0) + 1; });
    const sorted = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 5);

    const colors = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899', '#06b6d4', '#84cc16'];

    createChart('villageChart', 'bar', {
        labels: sorted.map(s => s[0]),
        datasets: [{
            label: 'Patients',
            data: sorted.map(s => s[1]),
            backgroundColor: colors.slice(0, sorted.length),
            borderRadius: 8,
            borderSkipped: false,
        }],
    }, {
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } }, x: { grid: { display: false } } },
    });
}

// ── Chart: Symptom Horizontal Bar ──────────────────────────
function renderSymptomChart() {
    const keywords = ['fever', 'cough', 'vomiting', 'headache', 'pain', 'diarrhea', 'rash', 'malaria', 'dengue', 'typhoid', 'jaundice', 'fracture', 'diabetes', 'anemia', 'asthma'];
    const count = {};
    keywords.forEach(kw => {
        count[kw] = analyticsData.filter(d => (d.symptoms || '').toLowerCase().includes(kw)).length;
    });
    const sorted = Object.entries(count).filter(s => s[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);

    const colors = ['#ef4444', '#f59e0b', '#8b5cf6', '#0ea5e9', '#10b981', '#ec4899', '#06b6d4', '#84cc16'];

    createChart('symptomChart', 'bar', {
        labels: sorted.map(s => s[0].charAt(0).toUpperCase() + s[0].slice(1)),
        datasets: [{
            label: 'Cases',
            data: sorted.map(s => s[1]),
            backgroundColor: colors.slice(0, sorted.length),
            borderRadius: 8,
            borderSkipped: false,
        }],
    }, {
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } }, y: { grid: { display: false } } },
    });
}

// ── Chart: Risk Distribution ───────────────────────────────
function renderRiskChart() {
    const low = analyticsData.filter(d => (d.riskScore || 0) < 40).length;
    const medium = analyticsData.filter(d => (d.riskScore || 0) >= 40 && d.riskScore < 70).length;
    const critical = analyticsData.filter(d => (d.riskScore || 0) >= 70).length;

    createChart('riskChart', 'doughnut', {
        labels: ['Low Risk (0-39)', 'Medium Risk (40-69)', 'Critical (70-100)'],
        datasets: [{
            data: [low, medium, critical],
            backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
            borderWidth: 3,
            borderColor: '#fff',
        }],
    }, {
        cutout: '55%',
        plugins: { legend: { position: 'bottom', labels: { font: { size: 11 }, usePointStyle: true, padding: 16 } } },
    });
}

// ── Chart: Demographics ────────────────────────────────────
function renderDemographicsChart() {
    const ageGroups = { '0-14': 0, '15-29': 0, '30-44': 0, '45-59': 0, '60+': 0 };
    const maleAges = { ...ageGroups };
    const femaleAges = { ...ageGroups };

    analyticsData.forEach(d => {
        const age = d.age || 0;
        let bucket;
        if (age < 15) bucket = '0-14';
        else if (age < 30) bucket = '15-29';
        else if (age < 45) bucket = '30-44';
        else if (age < 60) bucket = '45-59';
        else bucket = '60+';

        if (d.gender === 'Male') maleAges[bucket]++;
        else femaleAges[bucket]++;
    });

    createChart('demographicsChart', 'bar', {
        labels: Object.keys(ageGroups),
        datasets: [
            {
                label: 'Male',
                data: Object.values(maleAges),
                backgroundColor: '#0ea5e9',
                borderRadius: 6,
                borderSkipped: false,
            },
            {
                label: 'Female',
                data: Object.values(femaleAges),
                backgroundColor: '#ec4899',
                borderRadius: 6,
                borderSkipped: false,
            },
        ],
    }, {
        plugins: { legend: { position: 'top', labels: { font: { size: 11 }, usePointStyle: true } } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } }, x: { grid: { display: false } } },
    });
}

// ── Village Health Table ───────────────────────────────────
let villageTableData = [];

function renderVillageTable() {
    const villageMap = {};
    analyticsData.forEach(d => {
        const v = d.village || 'Unknown';
        if (!villageMap[v]) villageMap[v] = [];
        villageMap[v].push(d);
    });

    const outbreaks = detectOutbreaksList(analyticsData);

    villageTableData = Object.entries(villageMap).map(([village, patients]) => {
        const total = patients.length;
        const pending = patients.filter(p => p.status === 'pending').length;
        const treated = patients.filter(p => p.status === 'treated').length;
        const emergency = patients.filter(p => p.isEmergency).length;
        const avgRisk = Math.round(patients.reduce((sum, p) => sum + (p.riskScore || 0), 0) / total);

        // Find most common symptom keyword
        const kwCount = {};
        const keywords = ['fever', 'cough', 'vomiting', 'headache', 'pain', 'diarrhea', 'rash', 'malaria', 'dengue', 'typhoid', 'diabetes', 'anemia'];
        patients.forEach(p => {
            const s = (p.symptoms || '').toLowerCase();
            keywords.forEach(kw => { if (s.includes(kw)) kwCount[kw] = (kwCount[kw] || 0) + 1; });
        });
        const topSymptom = Object.entries(kwCount).sort((a, b) => b[1] - a[1])[0];

        const hasOutbreak = outbreaks.some(o => o.village.toLowerCase() === village.toLowerCase());

        return { village, total, pending, treated, emergency, avgRisk, topSymptom: topSymptom ? topSymptom[0] : '—', hasOutbreak };
    }).sort((a, b) => b.total - a.total);

    renderVillageRows(villageTableData);
}

function renderVillageRows(rows) {
    const tbody = document.getElementById('villageTableBody');
    if (!tbody) return;
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="table-empty">No village data available.</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map(r => {
        const riskLevel = getRiskLevel(r.avgRisk);
        return `<tr>
      <td><strong>📍 ${r.village}</strong></td>
      <td>${r.total}</td>
      <td><span class="badge badge-amber">${r.pending}</span></td>
      <td><span class="badge badge-green">${r.treated}</span></td>
      <td>${r.emergency > 0 ? `<span class="badge badge-red">${r.emergency}</span>` : '0'}</td>
      <td><span style="color:${riskLevel.color};font-weight:700;">${r.avgRisk}</span> <span class="badge" style="background:${riskLevel.color}20;color:${riskLevel.color};">${riskLevel.label}</span></td>
      <td>${r.topSymptom.charAt(0).toUpperCase() + r.topSymptom.slice(1)}</td>
      <td>${r.hasOutbreak ? '<span class="badge badge-red" style="animation:pulse-danger 1.5s infinite;">⚠️ ALERT</span>' : '<span class="badge badge-green">✅ OK</span>'}</td>
    </tr>`;
    }).join('');
}

function filterVillageTable() {
    const q = (document.getElementById('villageSearch')?.value || '').toLowerCase();
    if (!q) { renderVillageRows(villageTableData); return; }
    const filtered = villageTableData.filter(r => r.village.toLowerCase().includes(q));
    renderVillageRows(filtered);
}

// ── Saved Alerts Helper ────────────────────────────────────
function loadSavedAlerts() {
    db.ref('alerts').on('value', (snap) => {
        const alertsObj = snap.val() || {};
        const alerts = Object.values(alertsObj).sort((a, b) => b.createdAt - a.createdAt);
        renderSavedAlerts(alerts);
    });
}

function renderSavedAlerts(alerts) {
    const card = document.getElementById('savedAlertsCard');
    const tbody = document.getElementById('savedAlertsBody');
    if (!card || !tbody) return;

    if (alerts.length === 0) {
        card.style.display = 'none';
        return;
    }

    card.style.display = 'block';
    tbody.innerHTML = alerts.map(a => `
        <tr>
            <td>${a.createdAt ? new Date(a.createdAt).toLocaleString() : 'Just now'}</td>
            <td><strong>📍 ${a.village}</strong></td>
            <td>${a.symptom}</td>
            <td><span class="badge badge-red">${a.count} patients</span></td>
            <td>
                <button class="btn btn-sm btn-outline" onclick="deleteAlert('${a.id}')">🗑️ Delete</button>
            </td>
        </tr>
    `).join('');
}

// ── Chart Helper ───────────────────────────────────────────
function createChart(id, type, data, options = {}) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(canvas, {
        type,
        data,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 400, easing: 'easeOutQuart' },
            ...options,
        },
    });
}
