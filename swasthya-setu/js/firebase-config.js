// =====================================================
// SWASTHYA SETU - Firebase Configuration
// =====================================================
// Uses Firebase Realtime Database (free on Spark plan)
// =====================================================

const firebaseConfig = {
    apiKey: "AIzaSyCFNQ0oyEuU4ltvVYIQpL4DTjCZaksK7Dc",
    authDomain: "fullstack-f7848.firebaseapp.com",
    databaseURL: "https://fullstack-f7848-default-rtdb.firebaseio.com",
    projectId: "fullstack-f7848",
    storageBucket: "fullstack-f7848.firebasestorage.app",
    messagingSenderId: "479309993876",
    appId: "1:479309993876:web:9f6dc2a889ec33adf56181",
    measurementId: "G-6PLR4CN23D"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Realtime Database & Auth references
const db = firebase.database();
const auth = firebase.auth();

// =====================================================
// GLOBAL UTILITIES
// =====================================================

/** Generate unique referral token SWAS-YYYY-XXXX */
function generateToken() {
    const year = new Date().getFullYear();
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `SWAS-${year}-${rand}`;
}

/** Calculate Health Risk Score (0–100) based on vitals & symptoms */
function calculateRiskScore(data) {
    let score = 0;

    // Vitals scoring
    const temp = parseFloat(data.temperature) || 0;
    if (temp >= 104) score += 25;
    else if (temp >= 102) score += 15;
    else if (temp >= 100) score += 8;

    const pulseStr = (data.pulse || '').toString();
    const pulse = parseInt(pulseStr);
    if (pulse > 120 || pulse < 50) score += 20;
    else if (pulse > 100 || pulse < 60) score += 10;

    const bpStr = (data.bloodPressure || '').toString();
    const bpParts = bpStr.split('/');
    if (bpParts.length === 2) {
        const sys = parseInt(bpParts[0]);
        const dia = parseInt(bpParts[1]);
        if (sys >= 180 || sys <= 80) score += 25;
        else if (sys >= 140 || sys <= 100) score += 12;
        if (dia >= 110 || dia <= 50) score += 15;
        else if (dia >= 90 || dia <= 60) score += 8;
    }

    // Symptom scoring
    const criticalSymptoms = ['chest pain', 'difficulty breathing', 'seizure', 'unconscious', 'paralysis', 'stroke', 'heart'];
    const highSymptoms = ['high fever', 'vomiting blood', 'trauma', 'fracture', 'severe pain', 'dengue', 'malaria', 'typhoid', 'jaundice', 'severe bleeding'];
    const medSymptoms = ['fever', 'vomiting', 'diarrhea', 'headache', 'pain', 'cough', 'diabetes', 'high sugar', 'low hemoglobin', 'anemia', 'weakness', 'rash'];
    const symptoms = (data.symptoms || '').toLowerCase();

    criticalSymptoms.forEach(s => { if (symptoms.includes(s)) score += 20; });
    highSymptoms.forEach(s => { if (symptoms.includes(s)) score += 12; });
    medSymptoms.forEach(s => { if (symptoms.includes(s)) score += 5; });

    // Emergency flag
    if (data.isEmergency) score += 30;

    return Math.min(score, 100);
}

/** Get risk level label + color class */
function getRiskLevel(score) {
    if (score >= 70) return { label: 'CRITICAL', cls: 'risk-high', color: '#ef4444' };
    if (score >= 40) return { label: 'MEDIUM', cls: 'risk-medium', color: '#f59e0b' };
    return { label: 'LOW', cls: 'risk-low', color: '#10b981' };
}

/** Toast notification helper */
function showToast(message, type = 'info', duration = 4000) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

/** Alert Village Officer Helper */
async function alertVillageOfficer(village, symptom, btn, count) {
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '⏳ Saving...';
    }

    const alertId = 'ALERT-' + Date.now();
    const alertData = {
        id: alertId,
        village,
        symptom,
        count: count || 0,
        createdAt: firebase.database.ServerValue.TIMESTAMP
    };

    try {
        if (navigator.onLine) {
            await db.ref('alerts/' + alertId).set(alertData);
            if (btn) {
                btn.innerHTML = '✅ Alert Saved';
                btn.classList.replace('btn-emergency', 'btn-secondary');
            }
            showToast(`🚨 Alert saved to database for ${village} (${symptom}).`, 'success', 5000);
        } else {
            if (btn) btn.innerHTML = '📱 Alert Village Officer';
            if (btn) btn.disabled = false;
            showToast(`Cannot save alert while offline.`, 'error', 3000);
        }
    } catch (e) {
        console.error("Save alert error:", e);
        if (btn) btn.innerHTML = '📱 Alert Village Officer';
        if (btn) btn.disabled = false;
        showToast("Error saving alert to database.", "error");
    }
}

/** Delete Alert Helper */
async function deleteAlert(alertId) {
    if (!navigator.onLine) {
        showToast("Cannot delete while offline.", "error");
        return;
    }
    if (confirm("Are you sure you want to delete this alert record?")) {
        try {
            await db.ref('alerts/' + alertId).remove();
            showToast("✅ Alert deleted.", "success");
        } catch (e) {
            showToast("Error deleting alert.", "error");
        }
    }
}

/** Offline storage helpers */
const OfflineQueue = {
    KEY: 'swas_offline_queue',
    add(data) {
        const q = this.getAll();
        q.push({ ...data, _queuedAt: Date.now() });
        localStorage.setItem(this.KEY, JSON.stringify(q));
    },
    getAll() {
        try { return JSON.parse(localStorage.getItem(this.KEY) || '[]'); } catch { return []; }
    },
    clear() { localStorage.setItem(this.KEY, '[]'); },
    count() { return this.getAll().length; }
};

/** Online/Offline state manager */
function setupConnectivityListeners() {
    const updateStatus = () => {
        const isOnline = navigator.onLine;
        document.querySelectorAll('.offline-banner').forEach(el => {
            el.classList.toggle('show', !isOnline);
        });
        if (isOnline) syncOfflineQueue();
    };
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    updateStatus();
}

/** Sync offline queue to Realtime Database */
async function syncOfflineQueue() {
    const queue = OfflineQueue.getAll();
    if (!queue.length) return;
    let synced = 0;
    for (const item of queue) {
        try {
            const { _queuedAt, ...data } = item;
            await db.ref('patients/' + data.token).set(data);
            synced++;
        } catch (e) {
            console.error('Sync error:', e);
        }
    }
    if (synced > 0) {
        OfflineQueue.clear();
        showToast(`✅ Synced ${synced} offline record(s) to Firebase`, 'success');
    }
}

// Format date
function formatDate(ts) {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Initialize connectivity on load
document.addEventListener('DOMContentLoaded', setupConnectivityListeners);
