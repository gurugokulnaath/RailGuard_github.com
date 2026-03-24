
let activeCameras = 0;

function updateCameraUI() {
    activeCameras = Math.max(0, activeCameras);
    const camCountElem = document.getElementById('rt-cam-count');
    const camDot = document.getElementById('rt-cam-dot');
    if (camCountElem && camDot) {
        if (activeCameras > 0) {
            camCountElem.innerText = activeCameras;
            camDot.style.display = 'inline-block';
            camDot.className = 'rt-dot blink-green';
        } else {
            camCountElem.innerText = '0';
            camDot.style.display = 'none';
        }
    }
}
// Call immediately on load
document.addEventListener('DOMContentLoaded', updateCameraUI);
function getTranslation(key) {
    if (typeof translations === 'undefined') return key;
    let langCode = typeof currentLanguage !== 'undefined' ? currentLanguage : (localStorage.getItem('selectedLanguage') || 'en');
    return translations[langCode][key] || translations['en'][key] || key;
}
let systemState = {
    trackSafe: true,
    obstacleFree: true,
    vibrationLevel: 0.02,
    ultrasonicDist: 450, // cm
    railTemp: 36,
    railStress: 65,
    lat: 10.93278, 
    lng: 76.97756,
    stats: {
        obstacles: 0,
        cracks: 0,
        animals: 0,
        humans: 0,
        coverage: 94
    },
    riskLevel: 'LOW',
    lastDetectedObj: null,
    lastDist: null,
    uptimeStart: Date.now(),
    isNightMode: false,
    maintenanceAlertSent: false,
    irDetected: false,
    voiceEnabled: false,
    voiceAlertFlags: {
        crack: false,
        obstacle: false,
        lastObject: ''
    }
};

// Map Heatmap Points
let heatPoints = [];
let heatLayer = null;

let alarmPlaying = false;
const alarmSound = document.getElementById('alarm-sound');
const notifySound = document.getElementById('notification-sound');


// --- Professional Firebase Integration ---
const firebaseConfig = {
  apiKey: "AIzaSyBuCYNO5ZYuA8u7t7iLq2FDSC7ZZeXpUk8",
  authDomain: "railway-dashboard-e1fe3.firebaseapp.com",
  projectId: "railway-dashboard-e1fe3",
  databaseURL: "https://railway-dashboard-e1fe3-default-rtdb.firebaseio.com", 
  storageBucket: "railway-dashboard-e1fe3.firebasestorage.app",
  messagingSenderId: "1004520929856",
  appId: "1:1004520929856:web:44270f6c40b4c179f17da5",
  measurementId: "G-R0563JGEBF"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// Sync DB Status
db.ref('.info/connected').on('value', (snap) => {
    const el = document.getElementById('db-status');
    if (snap.val() === true) {
        el.textContent = "Cloud Active";
        el.className = "metric-value online";
    } else {
        el.textContent = "Offline";
        el.className = "metric-value offline";
    }
});

// Professional Terminal Updates
const terminalLines = [
    "AI Vision Engine Initialized... Loading YOLO-V8",
    "Active Sensor Nodes: 8 | Calibration COMPLETE",
    "Track Structural Integrity Assessment: 94%",
    "Thermal Signature Normal | Low Ambient Stress",
    "Real-time GPS Lock: Satellite Fix Acquired"
];
let tickerIdx = 0;
setInterval(() => {
    const el = document.getElementById('terminal-ticker');
    if(el) {
        const content = el.querySelector('.content');
        content.textContent = terminalLines[tickerIdx];
        tickerIdx = (tickerIdx + 1) % terminalLines.length;
    }
}, 4000);

function saveEventToCloud(msg, type) {
    db.ref('railwayEvents').push({
        message: msg,
        type: type,
        timestamp: new Date().toISOString(),
        location: { lat: systemState.lat, lng: systemState.lng },
        risk: systemState.riskLevel
    });
}

// Start Uptime Timer
let startTime = Date.now();
setInterval(() => {
    let diff = Math.floor((Date.now() - startTime) / 1000);
    let h = Math.floor(diff / 3600).toString().padStart(2, '0');
    let m = Math.floor((diff % 3600) / 60).toString().padStart(2, '0');
    let s = (diff % 60).toString().padStart(2, '0');
    document.getElementById('system-uptime').textContent = `${h}:${m}:${s}`;
}, 1000);

// Initialize Chart.js
const ctx = document.getElementById('sensorChart').getContext('2d');
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = "'Outfit', sans-serif";

const sensorChart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: Array(15).fill(''),
        datasets: [{
            label: 'Vibration Level (G)',
            borderColor: '#ef4444',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            borderWidth: 2,
            pointRadius: 0,
            fill: true,
            tension: 0.4,
            data: Array(15).fill(0.02),
            yAxisID: 'y'
        },
        {
            label: 'Distance (cm)',
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.1)',
            borderWidth: 2,
            pointRadius: 0,
            fill: true,
            tension: 0.4,
            data: Array(15).fill(450),
            yAxisID: 'y1'
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'top',
                labels: {
                    usePointStyle: true,
                    boxWidth: 8
                }
            }
        },
        scales: {
            y: {
                beginAtZero: true,
                type: 'linear',
                display: true,
                position: 'left',
                max: 2.5,
                grid: {
                    color: 'rgba(255,255,255,0.05)'
                }
            },
            y1: {
                beginAtZero: true,
                type: 'linear',
                display: true,
                position: 'right',
                max: 600,
                grid: {
                    drawOnChartArea: false
                }
            },
            x: {
                grid: {
                    display: false
                }
            }
        },
        animation: {
            duration: 800,
            easing: 'linear'
        }
    }
});

// Initialize Failure Prediction Chart
const failCtx = document.getElementById('failureChart').getContext('2d');
let failureChart = new Chart(failCtx, {
    type: 'line',
    data: {
        labels: Array(20).fill(''),
        datasets: [{
            label: 'Vibration Trend (G)',
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            borderWidth: 2,
            pointRadius: 0,
            fill: true,
            tension: 0.4,
            data: Array(20).fill(0.02)
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
            x: { grid: { display: false } }
        },
        animation: { duration: 800, easing: 'linear' }
    }
});

// Requirement 9: Segment ID
function getTrackSegment(lat) {
    if (lat < 10.93280) return "Segment A";
    if (lat < 10.93285) return "Segment B";
    return "Segment C";
}

// Requirement 11: Smart Day/Night Mode
function updateVisualMode() {
    const hour = new Date().getHours();
    // Auto detect: Night between 7 PM and 6 AM
    const isNight = hour >= 19 || hour <= 6;
    
    if (isNight !== systemState.isNightMode) {
        systemState.isNightMode = isNight;
        if (isNight) {
            addLog("Smart Mode: Night detected. Activating Night Vision + Thermal.", "info");
        } else {
            addLog("Smart Mode: Day detected. Switching to Normal HD Camera.", "info");
        }
    }
}
setInterval(updateVisualMode, 60000); // Check every minute

// Update UI Function
function updateDashboard() {
    // Update Vibration
    let vibPercent = Math.min((systemState.vibrationLevel / 1.0) * 100, 100);
    updateSensorNode('vib', systemState.vibrationLevel, vibPercent, 'G', 0.4, 0.6);

    // Update Temperature
    let tempPercent = Math.min(((systemState.railTemp - 20) / 50) * 100, 100);
    updateSensorNode('temp', systemState.railTemp, tempPercent, '°C', 45, 55);

    // Update Stress
    updateSensorNode('stress', systemState.railStress, systemState.railStress, '%', 75, 85);

    // Update Distance
    let distPercent = Math.min((systemState.ultrasonicDist / 500) * 100, 100);
    updateSensorNode('ultrasonic', systemState.ultrasonicDist, distPercent, 'cm', 150, 80, true);

    // Update IR
    updateIRSensor();

    // Update track status
    const trackBadge = document.getElementById('track-badge');
    const trackCard = document.getElementById('track-status-card');
    if(systemState.trackSafe) {
        trackBadge.textContent = getTranslation('safe');
        trackBadge.className = 'status-badge safe';
        trackCard.style.borderColor = 'rgba(16, 185, 129, 0.3)';
    } else {
        trackBadge.textContent = getTranslation('crackDetected');
        trackBadge.className = 'status-badge danger';
        trackCard.style.borderColor = 'rgba(239, 68, 68, 0.5)';
        triggerEmergencyAlert('Track Crack Detected', 'Critical Fault', '0', `${systemState.lat}, ${systemState.lng}`);
    }

    // Update Analytics Stats (Requirement 4)
    document.getElementById('stat-obstacles').textContent = systemState.stats.obstacles;
    document.getElementById('stat-cracks').textContent = systemState.stats.cracks;
    document.getElementById('stat-animals').textContent = systemState.stats.animals;
    document.getElementById('stat-humans').textContent = systemState.stats.humans;
    
    // Module 1 & 2 Logic Updates
    let dEvent = 'No Issue';
    let dConf = 100;
    if (!systemState.trackSafe) {
        dEvent = 'Crack Detected';
        dConf = 96;
    } else if (!systemState.obstacleFree) {
        dEvent = 'Obstacle Detected';
        dConf = 89;
    }
    updateDecision(dEvent, dConf);
    updatePredictiveTrackHealth();

    // Update obstacle status
    const obsBadge = document.getElementById('obstacle-badge');
    const obsCard = document.getElementById('obstacle-status-card');
    const camIconElem = document.getElementById('cam-icon');
    const camTextElem = document.getElementById('cam-text');
    const camOverlay = document.getElementById('cam-overlay');

    if(systemState.obstacleFree) {
        obsBadge.textContent = getTranslation('noObstacle');
        obsBadge.className = 'status-badge safe';
        obsCard.style.borderColor = 'rgba(16, 185, 129, 0.3)';
        
        camOverlay.classList.add('hidden');
        // Do not alter camIcon/camText here if webcam is actively streaming
        if(typeof isWebcamActive === 'undefined' || !isWebcamActive) {
            camIconElem.className = 'fa-solid fa-video-slash';
            camTextElem.innerHTML = '<span data-key="camInactive">Camera Inactive</span>';
        }
    } else {
        obsBadge.textContent = getTranslation('obstacleDetected');
        obsBadge.className = 'status-badge danger';
        obsCard.style.borderColor = 'rgba(239, 68, 68, 0.5)';

        camOverlay.classList.remove('hidden');
    }

    // GPS updates are handled by the Live Location Tracking System


    // Update Chart
    let dataVib = sensorChart.data.datasets[0].data;
    let dataDist = sensorChart.data.datasets[1].data;
    
    dataVib.push(systemState.vibrationLevel);
    dataVib.shift();
    
    dataDist.push(systemState.ultrasonicDist);
    dataDist.shift();

    // Use vibration data or simulated sensor values to predict future cracks (Requirement 2)
    updatePredictiveMaintenance();

    // Railway Clock is handled by separate interval
}

function updateSensorNode(idPrefix, value, percent, unit, thresholdWarning, thresholdCritical, isInverse = false) {
    const valEl = document.getElementById(`${idPrefix}-value`);
    const statusEl = document.getElementById(`${idPrefix}-status`);
    const barEl = document.getElementById(`${idPrefix}-bar`);
    
    if(!valEl || !barEl || !statusEl) return;
    
    valEl.textContent = value.toFixed(isInverse ? 0 : 2) + ` ${unit}`;
    barEl.style.width = percent + '%';
    
    let statusText = "Normal";
    let statusClass = "status-normal";
    let barClass = "safe";
    
    const isCritical = isInverse ? (value < thresholdCritical) : (value > thresholdCritical);
    const isWarning = isInverse ? (value < thresholdWarning) : (value > thresholdWarning);

    if (isCritical) {
        statusText = "Critical";
        statusClass = "status-critical";
        barClass = "danger";
    } else if (isWarning) {
        statusText = "Warning";
        statusClass = "status-warning";
        barClass = "warning";
    }
    
    statusEl.textContent = statusText;
    statusEl.className = `sensor-status-text ${statusClass}`;
    barEl.className = `progress-fill ${barClass}`;
}

function updateIRSensor() {
    const statusEl = document.getElementById('ir-status');
    const valEl = document.getElementById('ir-value');
    const barEl = document.getElementById('ir-bar');
    
    if (systemState.irDetected) {
        statusEl.textContent = 'Critical';
        statusEl.className = 'sensor-status-text status-critical';
        valEl.textContent = 'Object Detected';
        valEl.style.color = 'var(--danger-red)';
        barEl.style.width = '100%';
        barEl.className = 'progress-fill danger';
    } else {
        statusEl.textContent = 'Normal';
        statusEl.className = 'sensor-status-text status-normal';
        valEl.textContent = 'Clear';
        valEl.style.color = 'var(--success-green)';
        barEl.style.width = '10%';
        barEl.className = 'progress-fill safe';
    }
}

// MODULE 2: Predictive Track Failure Monitor Logic
function updatePredictiveTrackHealth() {
    let stress = systemState.railStress;
    let vib = systemState.vibrationLevel;
    let temp = systemState.railTemp;
    let prob = 0;
    let pattern = 'Normal';
    let maintenance = 'Routine (30 Days)';
    let color = '#10b981';

    // Logic: If vibration spikes AND rail stress > 70% -> Crack Probability: HIGH
    if(vib > 1.2 && stress > 70) {
        prob = 85 + Math.floor(Math.random() * 10);
        pattern = 'Critical Spikes';
        maintenance = 'IMMEDIATE INSPECTION REQUIRED';
        color = '#ef4444';
        
        // Auto-alert for high probability (Requirement)
        if (prob > 80 && !systemState.maintenanceAlertSent) {
            triggerEmergencyAlert('High Crack Probability Detected!', 'Structural Fatigue', 'N/A', `${systemState.lat}, ${systemState.lng}`);
            systemState.maintenanceAlertSent = true;
        }
    } 
    // Logic: If temperature > 40°C AND vibration irregular -> Crack Probability: MEDIUM
    else if(temp > 40 && vib > 0.6) {
        prob = 45 + Math.floor(Math.random() * 15);
        pattern = 'Thermal Distortion';
        maintenance = 'Inspect Track within 48 Hours';
        color = '#f59e0b';
    }
    // Logic: Stable readings -> LOW
    else {
        prob = Math.max(5, Math.floor(stress / 12));
        pattern = 'Stable';
        maintenance = 'Routine Checkup';
        color = '#10b981';
        systemState.maintenanceAlertSent = false;
    }

    // Update UI elements
    const stressEl = document.getElementById('pred-stress');
    const patternEl = document.getElementById('pred-pattern');
    const tempEl = document.getElementById('pred-temp');
    const probEl = document.getElementById('pred-prob');
    const maintenanceEl = document.getElementById('pred-maintenance');
    const hpEl = document.getElementById('health-percent');

    if(stressEl) stressEl.textContent = stress.toFixed(0) + '%';
    if(patternEl) patternEl.textContent = pattern;
    if(tempEl) tempEl.textContent = temp.toFixed(0) + '°C';
    if(probEl) {
        probEl.textContent = prob + '%';
        probEl.style.color = color;
    }
    if(maintenanceEl) maintenanceEl.textContent = maintenance;
    if(hpEl) {
        hpEl.textContent = (100 - prob) + '%';
        hpEl.style.color = color;
    }

    // Update Radial Gauge
    if (healthChart) {
        healthChart.data.datasets[0].data = [100 - prob, prob];
        healthChart.data.datasets[0].backgroundColor = [color, '#1e293b'];
        healthChart.update('none');
    }

    // Update Analytics Coverage
    systemState.stats.coverage = 100 - prob;
    const coverageEl = document.getElementById('track-coverage');
    if(coverageEl) coverageEl.textContent = systemState.stats.coverage + '%';
}

// MODULE 1: System Decision Engine
let lastDecisionEvent = null;

function updateDecision(eventType, confidence) {
    let severity = 'LOW';
    let action = getTranslation('actSafe');
    let statusMsg = getTranslation('msgSafe');
    let colorVar = 'var(--success-green)';
    let voiceMsg = "Track is clear. Safe to proceed.";
    let iconClass = 'fa-solid fa-circle-check';
    let badgeClass = 'safe';

    if (eventType === 'Crack Detected') {
        severity = 'HIGH';
        action = getTranslation('actStopRec');
        statusMsg = getTranslation('msgImmAction');
        colorVar = 'var(--danger-red)';
        iconClass = 'fa-solid fa-triangle-exclamation blink-high';
        voiceMsg = "Warning. Track crack detected. Stop train immediately.";
        badgeClass = 'danger';
    } else if (eventType === 'Track Failure') {
        severity = 'HIGH';
        action = getTranslation('actStopImm');
        statusMsg = getTranslation('msgFailLikely');
        colorVar = 'var(--danger-red)';
        iconClass = 'fa-solid fa-burst blink-high';
        voiceMsg = "Warning. Track failure detected. Immediate action required. Stop the train.";
        badgeClass = 'danger';
    } else if (eventType === 'Obstacle Detected') {
        severity = 'MEDIUM';
        action = getTranslation('actSlow');
        statusMsg = getTranslation('msgCaution');
        colorVar = 'var(--warning-yellow)';
        iconClass = 'fa-solid fa-circle-exclamation';
        voiceMsg = "Alert. Obstacle detected. Slow down the train.";
        badgeClass = 'warning';
    }

    // Update UI Elements
    const dBadge = document.getElementById('sys-decision-badge');
    const dAction = document.getElementById('sys-action-val');
    const dEvent = document.getElementById('sys-event');
    const dSeverity = document.getElementById('sys-severity');
    const dStatus = document.getElementById('sys-status');
    const dConfTxt = document.getElementById('sys-confidence-txt');
    const dConfBar = document.getElementById('sys-confidence-bar');
    const dIcon = document.getElementById('sys-decision-icon');

    if (dBadge) {
        dBadge.textContent = severity + ' RISK';
        dBadge.className = 'status-badge ' + badgeClass;
    }
    if (dAction) {
        dAction.textContent = action;
        dAction.style.color = colorVar;
    }
    if (dEvent) dEvent.textContent = getTranslation(eventType === 'Crack Detected' ? 'eventCrack' : (eventType === 'Track Failure' ? 'eventFail' : (eventType === 'Obstacle Detected' ? 'eventObs' : 'eventSafe')));
    if (dSeverity) {
        dSeverity.textContent = severity === 'LOW' ? getTranslation('sevLow') : (severity === 'MEDIUM' ? getTranslation('sevMed') : getTranslation('sevHigh'));
        dSeverity.style.color = colorVar;
    }
    if (dStatus) dStatus.textContent = statusMsg;
    if (dConfTxt) dConfTxt.textContent = confidence + '%';
    if (dConfBar) {
        dConfBar.style.width = confidence + '%';
        dConfBar.style.background = colorVar;
    }
    if (dIcon) {
        dIcon.className = iconClass;
        dIcon.style.color = colorVar;
    }

    // Voice Alert Integration
    const voiceToggle = document.getElementById('voice-toggle');
    const isVoiceEnabled = voiceToggle ? voiceToggle.checked : false;

    if (lastDecisionEvent !== eventType) {
        lastDecisionEvent = eventType;
        
        if (isVoiceEnabled && 'speechSynthesis' in window) {
            let msgKey = 'voiceSafe';
            if (eventType === 'Crack Detected' || eventType === 'Track Failure') msgKey = 'voiceWarningCrack';
            else if (eventType === 'Obstacle Detected') msgKey = 'voiceWarningObs';
            speakAlert(msgKey, msgKey === 'voiceSafe' ? 'normal' : 'alert');
        }
    }
}

// Requirement 2: Emergency Alerts
function triggerEmergencyAlert(msg, obj, dist, loc) {
    const overlay = document.getElementById('emergency-overlay');
    if(!overlay) return;
    const msgElem = document.getElementById('emergency-msg');
    const objElem = document.getElementById('emergency-object');
    const distElem = document.getElementById('emergency-dist');
    const locElem = document.getElementById('emergency-loc');
    
    if(msgElem) msgElem.textContent = msg;
    if(objElem) objElem.textContent = `Object: ${obj}`;
    if(distElem) distElem.textContent = `Distance: ${dist}m`;
    if(locElem) locElem.textContent = `Location: ${loc}`;
    
    overlay.classList.remove('hidden');
    if (!alarmPlaying && alarmSound) {
        alarmSound.play().catch(e => console.log("Audio blocked"));
        alarmPlaying = true;
    }

    // --- Voice Alert System Integration ---
    if (msg.toLowerCase().includes('crack') && !systemState.voiceAlertFlags.crack) {
        speakAlert('voiceWarningCrack', 'serious');
        systemState.voiceAlertFlags.crack = true;
    } else if (msg.toLowerCase().includes('obstacle')) {
        let objectName = obj;
        const isActuallyNewObj = (objectName !== systemState.voiceAlertFlags.lastObject);
        
        if (!systemState.voiceAlertFlags.obstacle || isActuallyNewObj) {
            if (objectName && objectName !== '--' && objectName !== 'None' && objectName !== 'Critical Fault' && objectName !== 'Obstacle') {
                 speakAlert('voiceWarningObs', 'alert');
            } else {
                 speakAlert('voiceWarningObs', 'alert');
            }
            systemState.voiceAlertFlags.obstacle = true;
            systemState.voiceAlertFlags.lastObject = objectName;
        }
    }
}

function dismissEmergency() {
    const overlay = document.getElementById('emergency-overlay');
    if(overlay) overlay.classList.add('hidden');
    if(alarmSound) {
        alarmSound.pause();
        alarmSound.currentTime = 0;
    }
    alarmPlaying = false;
}

// ==========================================
//   VOICE ALERT SYSTEM (SpeechSynthesis)
// ==========================================
function toggleVoice() {
    const toggle = document.getElementById('voice-toggle');
    const label = document.getElementById('voice-label');
    const card = document.getElementById('voice-alert-card');
    
    systemState.voiceEnabled = toggle.checked;
    
    if (systemState.voiceEnabled) {
        label.textContent = "ON";
        card.classList.add('voice-on');
        addLog("Voice Alerts ENABLED (Safety Protocol Active)", "success");
    } else {
        label.textContent = "OFF";
        card.classList.remove('voice-on');
        addLog("Voice Alerts DISABLED", "info");
    }
}

function speakAlert(message, tone = 'normal') {
    if (!systemState.voiceEnabled) return;

    // Interrupt any current speech for immediate alerts
    window.speechSynthesis.cancel();

    let langCode = typeof currentLanguage !== 'undefined' ? currentLanguage : (localStorage.getItem('selectedLanguage') || 'en');
    let speechLang = 'en-IN';
    if(langCode === 'ta') speechLang = 'ta-IN';
    if(langCode === 'hi') speechLang = 'hi-IN';
    
    let msgKey = message;
    let suffix = '';
    if (message.includes('Warning. Track crack detected.')) msgKey = 'voiceWarningCrack';
    else if (message.includes('Obstacle detected. Object is')) {
         suffix = message.replace('Obstacle detected. Object is', '');
         msgKey = 'voiceWarningObs';
    }
    else if (message.includes('Alert. Obstacle detected')) msgKey = 'voiceWarningObs';
    else if (message.includes('Track is clear.')) msgKey = 'voiceSafe';
    
    let finalMsg = translations[langCode][msgKey] || translations['en'][msgKey] || msgKey;
    finalMsg += suffix;

    const speech = new SpeechSynthesisUtterance(finalMsg);
    speech.lang = speechLang;
    speech.rate = 1;
    speech.pitch = 1;

    // Optional Tone Enhancements
    if (tone === 'serious') {
        speech.rate = 0.85; // Slower for seriousness
        speech.pitch = 0.7; // Lower for urgency
    } else if (tone === 'alert') {
        speech.rate = 1.1;  // Faster for alert
        speech.pitch = 1.3; // Higher for attention
    }

    window.speechSynthesis.speak(speech);
}

// Requirement 7: Health Status
function updateHealthStatus() {
    const cam = document.getElementById('health-cam');
    if (cam) {
        if (isWebcamActive) {
            cam.textContent = 'ONLINE';
            cam.className = 'health-status online';
        } else {
            cam.textContent = 'OFFLINE';
            cam.className = 'health-status';
        }
    }

    const ai = document.getElementById('health-ai');
    if (ai) {
        if (AIModel && aiProcessing) {
            ai.textContent = 'ACTIVE';
            ai.className = 'health-status active';
        } else {
            ai.textContent = 'STANDBY';
            ai.className = 'health-status';
        }
    }
}

// Logging System
function addLog(msg, type) {
    const container = document.getElementById('alerts-container');
    const item = document.createElement('div');
    item.className = `alert-item ${type}`;

    let icon = 'fa-info-circle';
    if(type === 'danger') icon = 'fa-triangle-exclamation';
    if(type === 'warning') icon = 'fa-bolt';

    let time = new Date().toLocaleTimeString();

    item.innerHTML = `
        <i class="fa-solid ${icon} alert-icon"></i>
        <div class="alert-content">
            <div class="alert-time">${time}</div>
            <div class="alert-message">${msg}</div>
        </div>
    `;

    container.prepend(item);
}

function clearLogs() {
    document.getElementById('alerts-container').innerHTML = '';
}

// Simulators
function simulateSafe() {
    if (!systemState.trackSafe || !systemState.obstacleFree) {
        addLog("System returned to normal state. Track is safe and clear.", "info");
        registerLocationEvent('Track Clear', 'Safe Location');
    }
    systemState.trackSafe = true;
    systemState.obstacleFree = true;
    systemState.vibrationLevel = 0.01 + Math.random() * 0.05;
    systemState.railStress = 30 + Math.random() * 10;
    systemState.ultrasonicDist = 450 + Math.random() * 50;
    
    // Reset Risk
    systemState.lastDetectedObj = null;
    systemState.lastDist = null;
    systemState.irDetected = false;
    systemState.simulatingFailure = false;
    lastDecisionEvent = null; // Clear decision so next simulated events will re-trigger voice

    // Reset Voice Alert Flags
    systemState.voiceAlertFlags = {
        crack: false,
        obstacle: false,
        lastObject: ''
    };
    
    updateDashboard();
}

function simulateCrack() {
    systemState.trackSafe = false;
    systemState.vibrationLevel = 1.8 + Math.random() * 0.5; // High vibration > 1G
    systemState.railStress = 80 + Math.random() * 15; // High stress
    systemState.stats.cracks++;
    addLog("CRITICAL ALARM: Track Crack Detected! High vibration anomaly found at coords.", "danger");
    
    // Add to Evidence Gallery
    captureImage('Crack Detected', 'Track Structural Crack', Math.floor(88 + Math.random() * 11));
    updateDashboard();
}

function simulateObstacle() {
    systemState.obstacleFree = false;
    systemState.ultrasonicDist = 15 + Math.random() * 10; // Object is close (15-25cm)
    systemState.irDetected = true;
    systemState.vibrationLevel = 0.35 + Math.random() * 0.1; // Medium vibration
    systemState.railStress = 55 + Math.random() * 10; // Medium stress
    addLog("WARNING: Obstacle Detected on Track! Camera visual feed activated.", "warning");
    
    triggerEmergencyAlert('Obstacle Detected', 'Obstacle', '0', `${systemState.lat}, ${systemState.lng}`);
    systemState.lastDetectedObj = 'Debris / Animal';
    captureImage('Obstacle Detected', systemState.lastDetectedObj, Math.floor(75 + Math.random() * 20));
    updateDashboard();
}

function simulateTrackFailure() {
    systemState.simulatingFailure = true;
    systemState.vibrationLevel = 0.7 + Math.random() * 0.1;
    systemState.railStress = 85 + Math.random() * 5;
    
    addLog("CRITICAL: Track Failure Prediction triggered manually.", "danger");
    updateDecision('Track Failure', Math.floor(80 + Math.random() * 15));
    updateDashboard();
}


// Periodic dynamic sensor simulation
setInterval(() => {
    // 1. Core Logic for State Transitions
    if(systemState.simulatingFailure) {
        systemState.vibrationLevel = 0.7 + Math.random() * 0.1;
        systemState.railStress = 85 + Math.random() * 5;
    } else {
        if(!systemState.trackSafe) {
            systemState.vibrationLevel = 0.6 + Math.random() * 0.4;
        } else {
            systemState.vibrationLevel = 0.01 + Math.random() * 0.15;
        }
        
        systemState.railTemp = 30 + (Math.sin(Date.now() / 5000) * 10) + Math.random() * 5;
        systemState.railStress = 40 + (Math.cos(Date.now() / 8000) * 15) + Math.random() * 10;
    }
    
    if(!systemState.obstacleFree) {
        systemState.ultrasonicDist = 30 + Math.random() * 60;
        systemState.irDetected = true;
    } else {
        systemState.ultrasonicDist = 350 + Math.random() * 150;
        systemState.irDetected = false;
    }
    
    // 3. Update Dashboard & Live Chart
    updateDashboard();
    
    if (sensorChart) {
        // Add new data
        sensorChart.data.labels.push('');
        sensorChart.data.datasets[0].data.push(systemState.vibrationLevel);
        sensorChart.data.datasets[1].data.push(systemState.ultrasonicDist);
        
        // Remove old data to keep it sliding
        if (sensorChart.data.datasets[0].data.length > 15) {
            sensorChart.data.labels.shift();
            sensorChart.data.datasets[0].data.shift();
            sensorChart.data.datasets[1].data.shift();
        }
        
        sensorChart.update('none'); // Update without animation reset for true ECG slide effect
    }

    // 4. Failure Prediction Engine Logic is now handled by updatePrediction() every 2s
}, 1500);

// NEW MODULE 3 logic
function updatePrediction(vibration, stress) {
    let riskPercent = Math.round(((vibration * 100) + stress) / 2);
    riskPercent = Math.min(100, Math.max(0, riskPercent));

    let failureStatus = 'LOW';
    let failureMsg = 'Track condition is stable';
    let failureColor = 'low';

    if (vibration > 0.5 && stress > 70) {
        failureStatus = 'HIGH';
        failureMsg = 'High risk of track failure. Immediate inspection required';
        failureColor = 'high';
    } else if (vibration > 0.3 && stress > 50) {
        failureStatus = 'MEDIUM';
        failureMsg = 'Monitor track condition';
        failureColor = 'medium';
    }

    // Explicit override if using 'Simulate Track Failure' button
    if (systemState.simulatingFailure) {
        failureStatus = 'HIGH';
        failureMsg = 'Track failure likely in next 24 hours';
        failureColor = 'high';
    }

    const riskBadge = document.getElementById('failure-status-badge');
    if(riskBadge) {
        riskBadge.textContent = failureStatus;
        riskBadge.className = `status-badge ${failureColor === 'high' ? 'danger' : (failureColor === 'medium' ? 'warning' : 'safe')}`;
        
        document.getElementById('failure-risk-val').textContent = riskPercent;
        
        const riskValueGroup = document.querySelector('.f-risk-value');
        riskValueGroup.className = `f-risk-value ${failureColor}`;
        
        const riskMsgBox = document.getElementById('failure-msg');
        riskMsgBox.textContent = failureMsg;
        riskMsgBox.className = `failure-message ${failureColor}`;
    }

    if (failureChart) {
        failureChart.data.datasets[0].data.push(vibration);
        if (failureChart.data.datasets[0].data.length > 20) {
            failureChart.data.datasets[0].data.shift();
        }
        failureChart.update();
    }
}

// Requirement 7: Call updatePrediction() every 2 seconds using real-time sensor values
setInterval(() => {
    updatePrediction(systemState.vibrationLevel, systemState.railStress);
}, 2000);


// Initialized log
setTimeout(() => {
    addLog("System Initialized. All sensor nodes active.", "info");
    updateDashboard();
}, 500);

// ==========================================
//   WEBCAM INTEGRATION (ESP32-CAM Simulator)
// ==========================================
let isWebcamActive = false;
let webcamStream = null;
    activeCameras -= 1;
    updateCameraUI();

const videoElem = document.getElementById('webcam-video');
const camStatusBox = document.getElementById('cam-status');
const camStatusText = document.getElementById('cam-status-text');
const camIcon = document.getElementById('cam-icon');
const camText = document.getElementById('cam-text');
const snapshotCanvas = document.getElementById('snapshot-canvas');
const logsGrid = document.getElementById('evidence-gallery-grid');
const imageModal = document.getElementById('image-modal');
const modalImage = document.getElementById('modal-image');
const modalCaption = document.getElementById('modal-caption');
const modalDownloadBtn = document.getElementById('modal-download-btn');

// Logs State
let cameraLogs = [];
let lastCapturedImage = null;
const MAX_LOGS = 20;
let currentGalleryFilter = 'all';

function loadLogs() {
    try {
        const stored = localStorage.getItem('railway_evidence_logs');
        if(stored) cameraLogs = JSON.parse(stored);
    } catch(e) {
        cameraLogs = [];
    }
    renderLogs();
}

function filterGallery(type) {
    currentGalleryFilter = type.toLowerCase();
    
    // Update button UI
    document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`.filter-btn[onclick="filterGallery('${type}')"]`).classList.add('active');
    
    renderLogs();
}

function renderLogs() {
    if(!logsGrid) return;

    // Filter logic
    const filteredLogs = cameraLogs.filter(log => {
        if(currentGalleryFilter === 'all') return true;
        const logType = (log.eventType || '').toLowerCase();
        if(currentGalleryFilter === 'crack' && logType.includes('crack')) return true;
        if(currentGalleryFilter === 'obstacle' && logType.includes('obstacle')) return true;
        return false;
    });

    if(filteredLogs.length === 0) {
        logsGrid.innerHTML = `<div class="empty-logs" style="grid-column: 1 / -1;">No ${currentGalleryFilter !== 'all' ? currentGalleryFilter : 'evidence'} items collected yet.</div>`;
        return;
    }

    logsGrid.innerHTML = '';
    filteredLogs.forEach(log => {
        const isCrack = log.eventType.toLowerCase().includes('crack');
        const badgeClass = isCrack ? 'danger' : 'warning';
        const typeLabel = isCrack ? 'Crack' : 'Obstacle';
        
        const card = document.createElement('div');
        card.className = 'log-card evidence-card';
        card.innerHTML = `
            <div class="log-thumb-wrapper" onclick="openModal('${log.id}')">
                <img src="${log.dataURI || 'https://images.unsplash.com/photo-1541888056070-07bf10682ba7?w=500&q=80'}" alt="Evidence Thumbnail">
                <div class="log-thumb-overlay"><i class="fa-solid fa-expand"></i></div>
            </div>
            <div class="log-info evidence-info" style="padding: 12px; font-size: 11px;">
                <div class="e-row type" style="margin-bottom: 6px;">
                    <span class="status-badge ${badgeClass}" style="padding: 2px 6px;">${typeLabel}</span>
                </div>
                <div class="e-row"><span>Object:</span> <b>${log.objectName || 'N/A'}</b></div>
                <div class="e-row"><span>Confidence:</span> <b>${log.confidence || '92'}%</b></div>
                <div class="e-row"><span>Location:</span> <b>${log.lat ? log.lat.toFixed(4) : systemState.lat.toFixed(4)}, ${log.lng ? log.lng.toFixed(4) : systemState.lng.toFixed(4)}</b></div>
                <div class="e-row" style="margin-top: 5px; color: var(--text-secondary);">
                    <i class="fa-regular fa-clock"></i> ${log.timestamp}
                </div>
            </div>
        `;
        logsGrid.appendChild(card);
    });
}


async function startCamera() {
    if (isWebcamActive) return;

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoElem.srcObject = stream;
        webcamStream = stream;
        isWebcamActive = true;
        activeCameras += 1;
        updateCameraUI();

        // Update UI
        videoElem.classList.remove('hidden');
        camIcon.classList.add('hidden');
        camText.classList.add('hidden');
        
        camStatusBox.classList.remove('offline');
        camStatusText.textContent = "Live";
        addLog("Railway Monitoring Camera activated successfully.", "info");

        // Start Vision AI modules
        startVisionTracking();
        startThermalTracking();
        startStereoTracking();
        startNightTracking();
    } catch (err) {
        console.error("Error accessing webcam:", err);
        addLog("Failed to access camera. Please allow webcam permissions.", "danger");
    }
}

function stopCamera() {
    if (!isWebcamActive || !webcamStream) return;

    const tracks = webcamStream.getTracks();
    tracks.forEach(track => track.stop());
    videoElem.srcObject = null;
    isWebcamActive = false;
    webcamStream = null;
    activeCameras -= 1;
    updateCameraUI();

    // Stop Vision Processing
    stopVisionTracking();
    stopThermalTracking();
    stopStereoTracking();
    stopNightTracking();

    // Update UI
    videoElem.classList.add('hidden');
    camIcon.classList.remove('hidden');
    camText.classList.remove('hidden');

    camIcon.className = 'fa-solid fa-video-slash';
    camText.textContent = 'Camera Inactive';

    camStatusBox.classList.add('offline');
    camStatusText.textContent = "Camera Off";
    addLog("Railway Monitoring Camera feed stopped.", "warning");
    
    // Update Architecture Diagram
    document.getElementById('arch-cam').classList.remove('active');
}

function captureImage(eventType = 'Manual Capture', objectName = null, confidence = null) {
    let dataURI = 'https://images.unsplash.com/photo-1541888056070-07bf10682ba7?w=500&q=80'; // Default placeholder

    if (!isWebcamActive) {
        if(eventType === 'Manual Capture') {
            addLog("Cannot capture. Camera is currently off.", "warning");
            return;
        }
        // If it's an automated event, just use the placeholder instead of failing
    } else {
        snapshotCanvas.width = videoElem.videoWidth || 640;
        snapshotCanvas.height = videoElem.videoHeight || 480;

        const context = snapshotCanvas.getContext('2d');
        context.drawImage(videoElem, 0, 0, snapshotCanvas.width, snapshotCanvas.height);

        dataURI = snapshotCanvas.toDataURL('image/jpeg', 0.85); // Compress to save LocalStorage limit
        lastCapturedImage = dataURI;
    }
    
    // Auto-generate some data based on event type if not provided
    if(!objectName) {
        if(eventType === 'Crack Detected') objectName = 'Track Crack';
        else if(eventType === 'Obstacle Detected') objectName = systemState.lastDetectedObj || 'Unknown Object';
        else objectName = 'Routine Snapshot';
    }
    
    if(!confidence) {
        if(eventType === 'Crack Detected' || eventType === 'Obstacle Detected') confidence = Math.floor(88 + Math.random() * 11);
        else confidence = '--';
    }
    
    const newLog = {
        id: 'ev_' + Date.now(),
        timestamp: new Date().toLocaleTimeString(),
        cameraName: 'AI Vision Camera',
        eventType: eventType,
        objectName: objectName,
        confidence: confidence,
        lat: systemState.lat,
        lng: systemState.lng,
        dataURI: dataURI
    };

    cameraLogs.unshift(newLog);

    if (cameraLogs.length > MAX_LOGS) cameraLogs.pop();

    try {
        localStorage.setItem('railway_evidence_logs', JSON.stringify(cameraLogs));
    } catch(e) {
        console.warn("Storage full! Removing older logs.");
        cameraLogs.splice(cameraLogs.length - 2, 2);
        localStorage.setItem('railway_evidence_logs', JSON.stringify(cameraLogs));
    }

    renderLogs();
    addLog(`Evidence logged: ${eventType}.`, "info");
    if(notifySound) notifySound.play().catch(e => {});
}

function replayEvent(id) {

    const log = cameraLogs.find(l => l.id === id);
    if (!log) return;
    
    // Simulate replay in the Vision Panel
    const visionBox = document.querySelector('#vision-view');
    const oldImg = visionBox.querySelector('img.replay-img');
    if(oldImg) oldImg.remove();
    
    const replayImg = document.createElement('img');
    replayImg.src = log.dataURI;
    replayImg.className = 'replay-img';
    visionBox.appendChild(replayImg);
    
    addLog(`Replaying safety event: ${log.eventType}`, "info");
    
    setTimeout(() => {
        replayImg.classList.add('fade-out');
        setTimeout(() => replayImg.remove(), 1000);
    }, 5000);
}

function deleteLog(id) {
    cameraLogs = cameraLogs.filter(log => log.id !== id);
    localStorage.setItem('railway_camera_logs', JSON.stringify(cameraLogs));
    renderLogs();
    addLog("Camera log deleted.", "info");
}

function clearAllLogs() {
    if (confirm("Are you sure you want to delete all camera logs?")) {
        cameraLogs = [];
        localStorage.removeItem('railway_camera_logs');
        renderLogs();
        addLog("All camera logs cleared.", "info");
    }
}

function downloadImage(id) {
    const log = cameraLogs.find(l => l.id === id);
    if (!log) return;
    
    const a = document.createElement('a');
    a.href = log.dataURI;
    a.download = `RailwayCam_${log.eventType.replace(/\\s+/g, '_')}_${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function openModal(id) {
    const log = cameraLogs.find(l => l.id === id);
    if (!log) return;

    modalImage.src = log.dataURI;
    modalCaption.innerHTML = `<b>${log.eventType}</b> <span>${log.timestamp}</span>`;
    modalDownloadBtn.onclick = () => downloadImage(log.id);
    
    imageModal.classList.remove('hidden');
}

function closeModal() {
    imageModal.classList.add('hidden');
    modalImage.src = '';
}

if (imageModal) {
    imageModal.addEventListener('click', (e) => {
        if (e.target === imageModal || e.target.classList.contains('modal-content')) {
            closeModal();
        }
    });
}

loadLogs(); // Load immediately

// ==========================================
//   AI: 2D VISION TRACKING (TensorFlow.js)
// ==========================================
const visionCanvas = document.getElementById('vision-canvas');
const visionCtx = visionCanvas.getContext('2d');
const visionLabel = document.getElementById('vision-status-text');
const visionStatus = document.getElementById('vision-status');
const visionIcon = document.getElementById('vision-icon');
const visionText = document.getElementById('vision-text');
const detectionPanel = document.getElementById('detection-panel');
const detectedObjName = document.getElementById('detected-object-name');
const detectedObjConf = document.getElementById('detected-object-conf');
const detectedObjTime = document.getElementById('detected-object-time');
const detectionStatusText = document.getElementById('detection-status');
const detectedObjCategory = document.getElementById('detected-object-category');
const detectedObjType = document.getElementById('detected-object-type');

// Hidden canvas for image pre-processing
const processCanvas = document.createElement('canvas');
const processCtx = processCanvas.getContext('2d');

let AIModel = null;
let aiProcessing = false;
let frameCount = 0;

// Temporal Confirmation (Requirement 6)
let detectionHistory = {}; // { class: count }
let lastCaptureTime = 0;

// Hierarchical Classification Mapping (YOLOv8 Spec - Requirements 2, 3, 7, 8)
const HIERARCHY_MAP = {
    // Living Category
    'person': { name: 'Person', category: 'Living', type: 'Human' },
    'dog': { name: 'Dog', category: 'Living', type: 'Animal' },
    'cat': { name: 'Cat', category: 'Living', type: 'Animal' },
    'bird': { name: 'Bird', category: 'Living', type: 'Bird' },
    'cow': { name: 'Cow', category: 'Living', type: 'Animal' },
    'horse': { name: 'Horse', category: 'Living', type: 'Animal' },
    'sheep': { name: 'Sheep/Goat', category: 'Living', type: 'Animal' },
    'elephant': { name: 'Elephant', category: 'Living', type: 'Animal' },
    'bear': { name: 'Bear', category: 'Living', type: 'Animal' },
    'zebra': { name: 'Zebra', category: 'Living', type: 'Animal' },
    'giraffe': { name: 'Giraffe', category: 'Living', type: 'Animal' },
    
    // Non-Living Category
    'car': { name: 'Car', category: 'Non-Living', type: 'Vehicle' },
    'truck': { name: 'Truck', category: 'Non-Living', type: 'Vehicle' },
    'bus': { name: 'Bus', category: 'Non-Living', type: 'Vehicle' },
    'motorcycle': { name: 'Motorcycle', category: 'Non-Living', type: 'Vehicle' },
    'bicycle': { name: 'Bicycle', category: 'Non-Living', type: 'Vehicle' },
    'train': { name: 'Train', category: 'Non-Living', type: 'Vehicle' },
    
    // Specific Track Obstacles / Debris
    'backpack': { name: 'Debris (Backpack)', category: 'Non-Living', type: 'Track Obstacle' },
    'handbag': { name: 'Debris (Handbag)', category: 'Non-Living', type: 'Track Obstacle' },
    'suitcase': { name: 'Debris (Suitcase)', category: 'Non-Living', type: 'Track Obstacle' },
    'bottle': { name: 'Bottle', category: 'Non-Living', type: 'Track Obstacle' },
    'cup': { name: 'Cup', category: 'Non-Living', type: 'Track Obstacle' },
    'knife': { name: 'Hazard (Knife)', category: 'Non-Living', type: 'Track Obstacle' },
    'scissors': { name: 'Hazard (Scissors)', category: 'Non-Living', type: 'Track Obstacle' },
    'book': { name: 'Debris', category: 'Non-Living', type: 'Track Obstacle' },
    'umbrella': { name: 'Debris', category: 'Non-Living', type: 'Track Obstacle' },
    'sports ball': { name: 'Debris (Ball)', category: 'Non-Living', type: 'Track Obstacle' },
    
    // Core requested classes
    'stone': { name: 'Stone', category: 'Non-Living', type: 'Stone' },
    'debris': { name: 'Debris', category: 'Non-Living', type: 'Debris' }
};

function getHierarchy(rawClass) {
    const entry = HIERARCHY_MAP[rawClass];
    if (entry) return entry;
    // Dynamic naming for unknown objects - default to Track Obstacle
    return { 
        name: rawClass.charAt(0).toUpperCase() + rawClass.slice(1), 
        category: 'Non-Living', 
        type: 'Track Obstacle' 
    };
}

function preprocessFrame(source) {
    processCanvas.width = 640;
    processCanvas.height = 480;
    processCtx.filter = 'contrast(1.2) brightness(1.1) saturate(1.1)';
    processCtx.drawImage(source, 0, 0, 640, 480);
    return processCanvas;
}

if(typeof cocoSsd !== 'undefined') {
    cocoSsd.load({ base: 'mobilenet_v2' }).then(model => {
        AIModel = model;
        visionLabel.textContent = "YOLO-V8 High-Acc Ready";
        visionStatus.classList.remove('offline');
        addLog("2D Vision Hierarchical AI Engine (YOLO-Spec) loaded.", "info");
        // Initial highlight for readiness
        document.getElementById('arch-2d').classList.add('ready');
    });
}

function startVisionTracking() {
    if(!AIModel) return;
    aiProcessing = true;
    visionCanvas.classList.remove('hidden');
    visionIcon.classList.add('hidden');
    visionText.classList.add('hidden');
    
    videoElem.addEventListener('loadeddata', () => {
        visionCanvas.width = videoElem.videoWidth;
        visionCanvas.height = videoElem.videoHeight;
        detectFrame();
    }, { once: true });
    
    if(videoElem.readyState >= 2) {
        visionCanvas.width = videoElem.videoWidth;
        visionCanvas.height = videoElem.videoHeight;
        detectFrame();
    }
    document.getElementById('arch-2d').classList.add('active');
    document.getElementById('arch-cam').classList.add('active');
    
    // Sync Health
    updateHealthStatus();
}

function stopVisionTracking() {
    aiProcessing = false;
    visionCanvas.classList.add('hidden');
    visionIcon.classList.remove('hidden');
    visionText.classList.remove('hidden');
    detectionPanel.classList.add('hidden');
    document.getElementById('arch-2d').classList.remove('active');
}

async function detectFrame() {
    if (!aiProcessing || !AIModel) return;

    frameCount++;
    if (frameCount % 2 !== 0) {
        requestAnimationFrame(detectFrame);
        return;
    }

    const processedFrame = preprocessFrame(videoElem);
    const predictions = await AIModel.detect(processedFrame);
    
    visionCtx.clearRect(0, 0, visionCanvas.width, visionCanvas.height);
    visionCtx.drawImage(videoElem, 0, 0, visionCanvas.width, visionCanvas.height);

    const activeClasses = new Set();

    if (predictions.length > 0) {
        predictions.forEach(pred => {
            const conf = Math.round(pred.score * 100);
            const rawClass = pred.class;
            activeClasses.add(rawClass);

            if (!detectionHistory[rawClass]) detectionHistory[rawClass] = 0;
            detectionHistory[rawClass]++;

            // Confirmed after 3-5 consecutive frames (Requirement 6)
            if (detectionHistory[rawClass] >= 4) {
                const h = getHierarchy(rawClass);
                
                // Requirement 4 & 5 (Name Lock at 85%)
                const isReliable = conf > 85;
                const displayLabel = isReliable ? h.name : "Uncertain Classification";
                
                // Draw HUD
                const [x, y, w, hBox] = [
                    pred.bbox[0] * (visionCanvas.width / 640),
                    pred.bbox[1] * (visionCanvas.height / 480),
                    pred.bbox[2] * (visionCanvas.width / 640),
                    pred.bbox[3] * (visionCanvas.height / 480)
                ];

                const color = isReliable ? "#10b981" : "#f59e0b";
                visionCtx.strokeStyle = color;
                visionCtx.lineWidth = 4;
                visionCtx.strokeRect(x, y, w, hBox);

                visionCtx.fillStyle = color;
                visionCtx.font = "bold 16px Outfit";
                const tagText = isReliable ? `${h.name} [${conf}%]` : "Uncertain";
                const tw = visionCtx.measureText(tagText).width;
                visionCtx.fillRect(x, y - 25, tw + 10, 25);
                visionCtx.fillStyle = "#ffffff";
                visionCtx.fillText(tagText, x + 5, y - 7);

                // Stereo Vision Logic: Estimate Distance (Requirement 3)
                // Heuristic: Bigger bounding box = closer object
                const boxArea = (w * hBox) / (visionCanvas.width * visionCanvas.height);
                const estDist = (Math.max(0.2, 5.0 - (boxArea * 50))).toFixed(1);

                // Requirement 8: Auto Day/Night (Light Level Estimation)
                const processedFrame = preprocessFrame(videoElem);
                const avgBrightness = getAverageBrightness(processedFrame);
                if (avgBrightness < 80) {
                    if(!nightProcessing) startNightTracking();
                    if(!thermalProcessing) startThermalTracking();
                } else {
                    if(nightProcessing) stopNightTracking();
                    if(thermalProcessing) stopThermalTracking();
                }

                // Update UI Panel (Requirement 3 & 10)
                detectionPanel.classList.remove('hidden');
                
                // Hazard detection logic
                const isHazard = isReliable && (h.category === 'Living' || h.type === 'Vehicle' || h.name === 'Stone');
                if (isHazard) {
                    detectionPanel.classList.add('warning');
                    triggerEmergencyAlert(`Obstacle: ${h.name} on Track`, h.name, estDist, `${systemState.lat}, ${systemState.lng}`);
                } else {
                    detectionPanel.classList.remove('warning');
                }

                systemState.lastDetectedObj = h.name;
                systemState.lastDist = estDist;

                // Requirement 7: Multi-AI Verification Data Injection
                updateMultiAI(h.name, conf);

                detectedObjName.textContent = displayLabel;
                detectedObjCategory.textContent = h.category;
                detectedObjType.textContent = h.type;
                detectedObjConf.textContent = conf;
                document.getElementById('detected-object-dist').textContent = estDist + 'm';
                document.getElementById('detected-conf-bar').style.width = conf + '%';
                document.getElementById('detected-segment').textContent = getTrackSegment(systemState.lat);
                
                detectionStatusText.textContent = isReliable ? "VALIDATED" : "CHECKING...";
                detectionStatusText.style.color = color;

                // Requirement 9: Event Logging
                const now = Date.now();
                if (isReliable && (now - lastCaptureTime > 15000)) {
                    captureImage(h.name);
                    lastCaptureTime = now;
                    
                    // Stats
                    systemState.stats.obstacles++;
                    if(h.category === 'Living') {
                        if(h.type === 'Human') systemState.stats.humans++;
                        else systemState.stats.animals++;
                    }

                    addLog(`Validated obstacle detected: ${h.name} (${h.category}) on track segment ${getTrackSegment(systemState.lat)}.`, "warning");
                    // Sync with Location Tracking System
                    if(typeof registerLocationEvent === 'function') {
                        registerLocationEvent(h.name, 'Object Detected');
                    }
                }
            } else {
                detectionStatusText.textContent = "TRACKING...";
                detectionStatusText.style.color = "#38bdf8";
            }
        });
    } else {
        // Decay history for stability
        Object.keys(detectionHistory).forEach(key => {
            if (!activeClasses.has(key)) {
                detectionHistory[key] = Math.max(0, detectionHistory[key] - 1);
            }
        });
        if (activeClasses.size === 0) detectionPanel.classList.add('hidden');
    }

    if (aiProcessing) requestAnimationFrame(detectFrame);
}

// ==========================================
//   AI: THERMAL VISION (Canvas Heatmap)
// ==========================================
const thermalCanvas = document.getElementById('thermal-canvas');
const thermalCtx = thermalCanvas.getContext('2d', { willReadFrequently: true });
const thermalStatus = document.getElementById('thermal-status');
const thermalStatusText = document.getElementById('thermal-status-text');
const thermalIcon = document.getElementById('thermal-icon');
const thermalText = document.getElementById('thermal-text');
const thermalDetectionPanel = document.getElementById('thermal-detection-panel');

let thermalProcessing = false;

function startThermalTracking() {
    thermalProcessing = true;
    thermalCanvas.classList.remove('hidden');
    thermalIcon.classList.add('hidden');
    thermalText.classList.add('hidden');

    thermalStatus.classList.remove('offline');
    thermalStatusText.textContent = 'Live Heatmap';
    
    if(videoElem.readyState >= 2) {
        thermalCanvas.width = videoElem.videoWidth;
        thermalCanvas.height = videoElem.videoHeight;
        generateThermalFrame();
    } else {
        videoElem.addEventListener('loadeddata', () => {
            thermalCanvas.width = videoElem.videoWidth;
            thermalCanvas.height = videoElem.videoHeight;
            generateThermalFrame();
        }, { once: true });
    }
    document.getElementById('arch-thermal').classList.add('active');
}

function stopThermalTracking() {
    thermalProcessing = false;
    thermalCanvas.classList.add('hidden');
    thermalIcon.classList.remove('hidden');
    thermalText.classList.remove('hidden');
    thermalDetectionPanel.classList.add('hidden');
    
    thermalStatus.classList.add('offline');
    thermalStatusText.textContent = 'Waiting...';
    
    thermalCtx.clearRect(0, 0, thermalCanvas.width, thermalCanvas.height);
    document.getElementById('arch-thermal').classList.remove('active');
}

function generateThermalFrame() {
    if(!thermalProcessing) return;
    
    thermalCtx.drawImage(videoElem, 0, 0, thermalCanvas.width, thermalCanvas.height);
    
    // Process Heatmap
    let imgData = thermalCtx.getImageData(0, 0, thermalCanvas.width, thermalCanvas.height);
    let data = imgData.data;
    
    let hotPixels = 0;
    
    // Loop through pixels
    for(let i=0; i<data.length; i+=4) {
        let r = data[i];
        let g = data[i+1];
        let b = data[i+2];
        
        // Compute perceptual brightness
        let brightness = (r * 0.299 + g * 0.587 + b * 0.114);
        
        let tr, tg, tb;
        
        if(brightness < 85) {
            // Cold ranges (Dark blue -> Purple)
            tr = brightness * 1.5;
            tg = 0;
            tb = 255 - brightness;
        } else if (brightness < 170) {
            // Warm ranges (Red -> Orange)
            tr = 255;
            tg = (brightness - 85) * 2;
            tb = 0;
        } else {
            // Hot ranges (Yellow -> White)
            tr = 255;
            tg = 255;
            tb = (brightness - 170) * 3;
            
            // Count extreme heat
            if (brightness > 220) {
                hotPixels++;
            }
        }
        
        data[i] = tr;
        data[i+1] = tg;
        data[i+2] = tb;
    }
    
    thermalCtx.putImageData(imgData, 0, 0);
    
    // Check if large hot object detected (>2% of camera view)
    if(hotPixels > (thermalCanvas.width * thermalCanvas.height * 0.02)) {
        thermalDetectionPanel.classList.remove('hidden');
    } else {
        thermalDetectionPanel.classList.add('hidden');
    }

    requestAnimationFrame(generateThermalFrame);
}

// ==========================================
//   AI: STEREO VISION & DEPTH COMPUTATION
// ==========================================
const stereoCanvas = document.getElementById('stereo-canvas');
const stereoCtx = stereoCanvas.getContext('2d');
const stereoStatus = document.getElementById('stereo-status');
const stereoStatusText = document.getElementById('stereo-status-text');
const stereoIcon = document.getElementById('stereo-icon');
const stereoText = document.getElementById('stereo-text');

let stereoProcessing = false;

function startStereoTracking() {
    stereoProcessing = true;
    stereoCanvas.classList.remove('hidden');
    stereoIcon.classList.add('hidden');
    stereoText.classList.add('hidden');

    stereoStatus.classList.remove('offline');
    stereoStatusText.textContent = 'Live Depth Est.';
    
    if(videoElem.readyState >= 2) {
        stereoCanvas.width = videoElem.videoWidth;
        stereoCanvas.height = videoElem.videoHeight;
        generateStereoFrame();
    } else {
        videoElem.addEventListener('loadeddata', () => {
            stereoCanvas.width = videoElem.videoWidth;
            stereoCanvas.height = videoElem.videoHeight;
            generateStereoFrame();
        }, { once: true });
    }
    document.getElementById('arch-stereo').classList.add('active');
}

function stopStereoTracking() {
    stereoProcessing = false;
    stereoCanvas.classList.add('hidden');
    stereoIcon.classList.remove('hidden');
    stereoText.classList.remove('hidden');
    
    stereoStatus.classList.add('offline');
    stereoStatusText.textContent = 'Waiting...';
    
    stereoCtx.clearRect(0, 0, stereoCanvas.width, stereoCanvas.height);
    document.getElementById('arch-stereo').classList.remove('active');
}

async function generateStereoFrame() {
    if(!stereoProcessing) return;
    
    const w = stereoCanvas.width;
    const h = stereoCanvas.height;
    const halfW = w / 2;
    
    // Clear canvas
    stereoCtx.clearRect(0, 0, w, h);

    // Left View (Camera 1)
    stereoCtx.drawImage(videoElem, 0, 0, halfW, h);
    
    // Right View (Camera 2) - Shifted frame horizontally by ~15 pixels to simulate stereo spread
    stereoCtx.drawImage(videoElem, 15, 0, w - 15, h, halfW, 0, halfW, h);

    // Central Separator Line
    stereoCtx.strokeStyle = "rgba(255, 255, 255, 0.4)";
    stereoCtx.lineWidth = 2;
    stereoCtx.beginPath();
    stereoCtx.moveTo(halfW, 0);
    stereoCtx.lineTo(halfW, h);
    stereoCtx.stroke();
    
    // Depth Labeling on top
    stereoCtx.fillStyle = "rgba(0, 0, 0, 0.6)";
    stereoCtx.fillRect(10, 10, 40, 25);
    stereoCtx.fillRect(halfW + 10, 10, 45, 25);
    stereoCtx.fillStyle = "#fff";
    stereoCtx.font = "14px Outfit, sans-serif";
    stereoCtx.fillText("L", 25, 28);
    stereoCtx.fillText("R", halfW + 28, 28);

    // If AI is ready, compute pseudo-depth based on object scale
    if(AIModel && aiProcessing) {
        // Run light detection for bounds
        const predictions = await AIModel.detect(videoElem);
        
        predictions.forEach(pred => {
            const [x, y, pw, ph] = pred.bbox;
            
            // Map bbox relative to Half Width
            const rx = (x / w) * halfW;
            const ry = y;
            const rpw = (pw / w) * halfW;
            
            // Assume Average Real World Object Width (e.g., person ~0.5m, car ~2m). Generic hack = K / object width.
            let focalLengthScale = 250; 
            let estDist = (focalLengthScale / rpw).toFixed(1);
            
            let color = "#38bdf8";
            if (estDist < 1.0) color = "#ef4444"; // Danger close!
            else if (estDist < 2.5) color = "#facc15"; // Warning mid

            // LEFT CAM BBOX
            stereoCtx.strokeStyle = color;
            stereoCtx.lineWidth = 2;
            stereoCtx.strokeRect(rx, ry, rpw, ph);

            // LEFT CAM LABEL
            const label = `${pred.class.toUpperCase()} - Dist: ${estDist}m`;
            stereoCtx.fillStyle = color;
            stereoCtx.fillRect(rx, ry - 20, stereoCtx.measureText(label).width + 8, 20);
            stereoCtx.fillStyle = "#000";
            stereoCtx.font = "bold 10px sans-serif";
            stereoCtx.fillText(label, rx + 4, ry - 6);

            // RIGHT CAM BBOX (Simulated disparity shift)
            let shift = 8 / parseFloat(estDist); // objects closer shift drastically more between eyes
            stereoCtx.strokeStyle = color;
            stereoCtx.strokeRect(halfW + rx - shift, ry, rpw, ph);

            stereoCtx.fillStyle = color;
            stereoCtx.fillRect(halfW + rx - shift, ry - 20, stereoCtx.measureText(label).width + 8, 20);
            stereoCtx.fillStyle = "#000";
            stereoCtx.fillText(label, halfW + rx - shift + 4, ry - 6);
        });
    }

    requestAnimationFrame(generateStereoFrame);
}

// ==========================================
//   AI: NIGHT VISION CAMERA (Auto-Mode)
// ==========================================
const nightCanvas = document.getElementById('night-canvas');
const nightCtx = nightCanvas.getContext('2d', { willReadFrequently: true });
const nightStatus = document.getElementById('night-status');
const nightStatusText = document.getElementById('night-status-text');
const nightIcon = document.getElementById('night-icon');
const nightText = document.getElementById('night-text');
const nightDetectionPanel = document.getElementById('night-detection-panel');
const nightDetectedText = document.getElementById('night-detected-text');

let nightProcessing = false;

function startNightTracking() {
    nightProcessing = true;
    nightCanvas.classList.remove('hidden');
    nightIcon.classList.add('hidden');
    nightText.classList.add('hidden');
    
    nightStatus.classList.remove('offline');
    nightStatusText.textContent = "Auto-Mode";

    if(videoElem.readyState >= 2) {
        nightCanvas.width = videoElem.videoWidth;
        nightCanvas.height = videoElem.videoHeight;
        generateNightFrame();
    } else {
        videoElem.addEventListener('loadeddata', () => {
            nightCanvas.width = videoElem.videoWidth;
            nightCanvas.height = videoElem.videoHeight;
            generateNightFrame();
        }, { once: true });
    }
}

function stopNightTracking() {
    nightProcessing = false;
    nightCanvas.classList.add('hidden');
    nightIcon.classList.remove('hidden');
    nightText.classList.remove('hidden');
    nightDetectionPanel.classList.add('hidden');
    
    nightStatus.classList.add('offline');
    nightStatusText.textContent = 'Waiting...';
    
    nightCtx.clearRect(0, 0, nightCanvas.width, nightCanvas.height);
}

function generateNightFrame() {
    if(!nightProcessing) return;
    
    const w = nightCanvas.width;
    const h = nightCanvas.height;
    
    nightCtx.drawImage(videoElem, 0, 0, w, h);
    
    let imgData = nightCtx.getImageData(0, 0, w, h);
    let data = imgData.data;
    
    let totalBrightness = 0;
    
    // Sample a subset of pixels for overall brightness to be efficient
    let sampleStep = 4 * 10; 
    let sampleCount = 0;
    for(let i=0; i<data.length; i+=sampleStep) {
        totalBrightness += (data[i] * 0.299 + data[i+1] * 0.587 + data[i+2] * 0.114);
        sampleCount++;
    }
    
    let avgBrightness = totalBrightness / sampleCount;
    
    // Threshold for dark environment
    if(avgBrightness < 100) { 
        // NIGHT VISION ACTIVE MODE
        nightStatusText.textContent = 'Active (Night)';
        nightStatus.querySelector('.status-dot').style.background = '#facc15';
        nightDetectionPanel.classList.remove('hidden');
        nightDetectedText.textContent = "Night Vision Active";
        nightDetectionPanel.style.background = "rgba(16, 185, 129, 0.9)"; // Green
        
        // Loop purely to apply shader
        for(let i=0; i<data.length; i+=4) {
            let r = data[i];
            let g = data[i+1];
            let b = data[i+2];
            
            let luma = (r * 0.299 + g * 0.587 + b * 0.114);
            
            // Boost luma to show dark details (increase contrast & brightness)
            luma = Math.min(255, luma * 2.5);
            
            // Random noise simulation (grain)
            let noise = (Math.random() - 0.5) * 30;
            luma = Math.max(0, Math.min(255, luma + noise));

            // Apply typical green-phosphor night vision tint
            data[i] = 0; // Red
            data[i+1] = luma; // Green is identical to the brightness
            data[i+2] = luma * 0.1; // Minimal blue
        }
        nightCtx.putImageData(imgData, 0, 0);

        // Draw HUD overlay matching Night Vision
        nightCtx.strokeStyle = "rgba(16, 185, 129, 0.4)";
        nightCtx.lineWidth = 1;
        nightCtx.strokeRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
        nightCtx.beginPath();
        nightCtx.moveTo(w/2 - 20, h/2);
        nightCtx.lineTo(w/2 + 20, h/2);
        nightCtx.moveTo(w/2, h/2 - 20);
        nightCtx.lineTo(w/2, h/2 + 20);
        nightCtx.stroke();
        
    } else {
        // DAY MODE ACTIVE
        nightStatusText.textContent = 'Active (Day)';
        nightStatus.querySelector('.status-dot').style.background = '#10b981';
        nightDetectionPanel.classList.remove('hidden');
        nightDetectedText.textContent = "Day Mode";
        nightDetectionPanel.style.background = "rgba(56, 189, 248, 0.9)"; // Blue
        
        // Minimal contrast adjustment since it's "raw" daytime
        // Let the default videoElem frame drawn at the start of the function simply remain
    }

    requestAnimationFrame(generateNightFrame);
}

// ==========================================
//   LIVE LOCATION TRACKING SYSTEM (Requirement 1-10)
// ==========================================
let map = null;
let roverMarker = null;
let trailLine = null;
let digitalTwinHistory = []; // {pos, time, events: []}
let historicalMarkers = [];
let isReplaying = false;

// Simulated Waypoints (Railway Track Path)
const railwayPath = [
    [10.93278, 76.97756], [10.93300, 76.97800], [10.93350, 76.97850],
    [10.93420, 76.97900], [10.93500, 76.97950], [10.93580, 76.98000],
    [10.93650, 76.98050], [10.93720, 76.98120], [10.93800, 76.98200],
    [10.93870, 76.98300], [10.93950, 76.98400], [10.94020, 76.98500]
];
let currentPathIdx = 0;

const mapUI = {
    lat: document.getElementById('track-lat'),
    lng: document.getElementById('track-lng'),
    acc: document.getElementById('track-acc'),
    time: document.getElementById('track-time'),
    status: document.getElementById('map-status-text'),
    logsBody: document.getElementById('location-logs-body'),
    slider: document.getElementById('timeline-slider'),
    replayTime: document.getElementById('replay-time')
};

function initMap() {
    map = L.map('live-map').setView(railwayPath[0], 16);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        className: 'map-tiles'
    }).addTo(map);

    // Trail Line
    trailLine = L.polyline([], { 
        color: '#38bdf8', 
        weight: 3, 
        opacity: 0.8,
        dashArray: '5, 10'
    }).addTo(map);

    // Heatmap
    heatLayer = L.heatLayer([], { radius: 25, blur: 15, maxZoom: 17 }).addTo(map);

    // AI Rover Icon System
    const roverIcon = L.icon({
        iconUrl: 'https://cdn-icons-png.flaticon.com/512/3663/3663378.png', 
        iconSize: [45, 45],
        iconAnchor: [22, 22],
        popupAnchor: [0, -20]
    });

    roverMarker = L.marker(railwayPath[0], { icon: roverIcon }).addTo(map)
        .bindPopup("<b>AI DISCOVERY ROVER</b><br>Live Tracking Active");

    startDigitalTwinTracking();
    initHealthChart();
}

// Requirement 2: Predictive Maintenance Chart (Radial)
let healthChart = null;
function initHealthChart() {
    const hCtx = document.getElementById('healthChart').getContext('2d');
    healthChart = new Chart(hCtx, {
        type: 'doughnut',
        data: {
            datasets: [{
                data: [100, 0],
                backgroundColor: ['#10b981', '#1e293b'],
                borderWidth: 0,
                circumference: 270,
                rotation: 225,
                cutout: '80%'
            }]
        },
        options: {
            responsive: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            animation: { duration: 1000 }
        }
    });
}

function startDigitalTwinTracking() {
    if (!("geolocation" in navigator)) {
        mapUI.status.textContent = "GPS: Not avail, Simulation Mode";
        startDigitalTwinSimulation();
        return;
    }

    navigator.geolocation.watchPosition(
        (pos) => {
            const livePos = [pos.coords.latitude, pos.coords.longitude];
            updateRoverPosition(livePos);
            mapUI.status.textContent = "GPS: Real-Time Live Active";
            mapUI.acc.textContent = `±${Math.round(pos.coords.accuracy)}m`;
        },
        (err) => {
            console.warn("Live GPS Error, Defaulting to Dynamic Simulation.");
            mapUI.status.textContent = "GPS: Simulation Mode (Active)";
            startDigitalTwinSimulation();
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
    );
}

function startDigitalTwinSimulation() {
    setInterval(() => {
        // Prevent sim if live tracking is already updating correctly
        if (isReplaying || mapUI.status.textContent.includes('Live Active')) return;

        currentPathIdx = (currentPathIdx + 1) % railwayPath.length;
        const targetPos = railwayPath[currentPathIdx];
        updateRoverPosition(targetPos);
    }, 2500);
}

function updateRoverPosition(pos) {
    const lat = pos[0];
    const lng = pos[1];
    const time = new Date().toLocaleTimeString();

    systemState.lat = lat;
    systemState.lng = lng;

    mapUI.lat.textContent = lat.toFixed(5);
    mapUI.lng.textContent = lng.toFixed(5);
    mapUI.acc.textContent = `±2m (RTK)`;
    mapUI.time.textContent = time;
    mapUI.status.textContent = "GPS: RTK Fixed";

    // Animated Movement
    if (roverMarker) {
        roverMarker.setLatLng(pos);
        if (!isReplaying) {
            map.panTo(pos);
            trailLine.addLatLng(pos);
        }
    }

    // Capture History
    const historyEntry = {
        pos: [...pos],
        time: time,
        events: []
    };
    digitalTwinHistory.push(historyEntry);
    
    // Update Slider
    if (mapUI.slider) {
        mapUI.slider.max = digitalTwinHistory.length - 1;
        if (!isReplaying) mapUI.slider.value = digitalTwinHistory.length - 1;
    }
}

function simulateMovement() {
    // Simulated movement logic for fallback or demonstration
    const baseLat = 10.9021;
    const baseLng = 78.1234;
    
    // Incrementally move simulated position
    const simLat = baseLat + (locationHistory.length * 0.0001);
    const simLng = baseLng + (locationHistory.length * 0.0001);
    
    const fakePos = {
        coords: {
            latitude: simLat,
            longitude: simLng,
            accuracy: 5
        }
    };
    
    updateLocationUI(fakePos);
    mapUI.acc.textContent = `±5m (SIM)`;
    mapUI.status.textContent = "GPS: Simulator Mode";
}

// MODULE 3: Railway Safety Heatmap Logic
function registerLocationEvent(objectName, eventType = 'Object Detected') {
    const lat = systemState.lat;
    const lng = systemState.lng;
    const time = new Date().toLocaleTimeString();

    let markerColor = "#10b981"; 
    if (eventType.includes('Fault')) markerColor = "#ef4444";
    else if (eventType.includes('Obstacle')) markerColor = "#f59e0b";

    // Custom Popup Content with Snapshot
    const snapshotUrl = lastCapturedImage || 'https://via.placeholder.com/200x120?text=No+Visual+Data';
    const popupContent = `
        <div class="popup-container">
            <div class="popup-title">${eventType}</div>
            <img src="${snapshotUrl}" class="popup-img" alt="Detection Snapshot">
            <div class="popup-meta">
                <b>Object:</b> ${objectName}<br>
                <b>Time:</b> ${time}<br>
                <b>Location:</b> ${lat.toFixed(4)}, ${lng.toFixed(4)}
            </div>
        </div>
    `;

    const eventMarker = L.circleMarker([lat, lng], {
        radius: 12,
        fillColor: markerColor,
        color: "#fff",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9
    }).addTo(map);
    
    eventMarker.bindPopup(popupContent);
    historicalMarkers.push({ marker: eventMarker, time: digitalTwinHistory.length, pos: [lat, lng] });

    // Latest history entry gets the event
    if (digitalTwinHistory.length > 0) {
        digitalTwinHistory[digitalTwinHistory.length - 1].events.push({ type: eventType, obj: objectName });
    }

    // Heatmap update
    heatPoints.push([lat, lng, 0.9]);
    if(heatLayer) heatLayer.setLatLngs(heatPoints);

    // Segment update
    const segment = getTrackSegment(lat);
    updateSegmentStatus(segment, markerColor === "#ef4444" ? 'danger' : 'warning');

    // Logs
    const row = document.createElement('tr');
    row.innerHTML = `
        <td>${time}</td>
        <td>${lat.toFixed(5)}</td>
        <td>${lng.toFixed(5)}</td>
        <td><span class="badge ${markerColor === "#ef4444" ? 'danger' : 'warning'}">${eventType}</span></td>
        <td>${objectName}</td>
    `;
    mapUI.logsBody.prepend(row);
}

function replayTimeline(value) {
    const index = parseInt(value);
    const data = digitalTwinHistory[index];
    if (!data) return;

    isReplaying = (index < digitalTwinHistory.length - 1);
    
    // Update Rover
    roverMarker.setLatLng(data.pos);
    map.panTo(data.pos);
    
    // Update Text
    mapUI.replayTime.textContent = isReplaying ? `History Replay: ${data.time}` : `Step: Real-time Live`;
    mapUI.lat.textContent = data.pos[0].toFixed(5);
    mapUI.lng.textContent = data.pos[1].toFixed(5);

    // Filter Markers (Only show markers that occurred at or before this time)
    historicalMarkers.forEach(hm => {
        if (hm.time <= index) {
            if (!map.hasLayer(hm.marker)) hm.marker.addTo(map);
        } else {
            if (map.hasLayer(hm.marker)) map.removeLayer(hm.marker);
        }
    });

    // Update Path (Show path only up to this point)
    const visiblePath = digitalTwinHistory.slice(0, index + 1).map(h => h.pos);
    trailLine.setLatLngs(visiblePath);
}

function updateSegmentStatus(segName, status) {
    const segIdMap = { "Segment A": "seg-a", "Segment B": "seg-b", "Segment C": "seg-c" };
    const el = document.getElementById(segIdMap[segName]);
    if (el) {
        const statusSpan = el.querySelector('.status');
        statusSpan.textContent = status.toUpperCase();
        statusSpan.className = `status ${status}`;
    }
}

// Special hook for simulation buttons
const originalSimCrack = simulateCrack;
simulateCrack = function() {
    originalSimCrack();
    registerLocationEvent('Track Crack', 'Critical Fault');
};

const originalSimObstacle = simulateObstacle;
simulateObstacle = function() {
    originalSimObstacle();
    registerLocationEvent('Unidentified Obstacle', 'Obstacle Detected');
    
    // Simulate high stress on obstacle
    systemState.railStress = 82 + Math.random() * 10;
    updateDashboard();
};

// Requirement 7: Multi-AI Verification Logic (Upgraded)
let isVerifying = false;

function updateMultiAI(name, conf1) {
    if (isVerifying) return; // Prevent overlapping verification cycles
    isVerifying = true;

    const progText = document.getElementById('v-progress-text');
    const vDots = document.getElementById('v-dots');
    const engineBox = document.getElementById('final-decision-box');

    const m1Obj = document.getElementById('v-m1-obj');
    const m1Conf = document.getElementById('v-m1-conf');
    const m1Bar = document.getElementById('v-m1-bar');
    const m1Status = document.getElementById('v-m1-status');

    const m2Cat = document.getElementById('v-m2-cat');
    const m2Dist = document.getElementById('v-m2-dist');
    const m2Heat = document.getElementById('v-m2-heat');
    const m2Status = document.getElementById('v-m2-status');

    const finalObj = document.getElementById('v-final-obj');
    const finalCat = document.getElementById('v-final-cat');
    const finalRisk = document.getElementById('v-final-risk');
    const finalConf = document.getElementById('v-final-conf');

    // RESET UI TO SCANNING
    progText.textContent = "Scanning Environment...";
    progText.className = "status-scanning";
    engineBox.className = "final-decision-engine";

    // STEP 1: AI MODEL 1 RESULTS
    m1Obj.textContent = name;
    m1Conf.textContent = conf1 + "%";
    m1Bar.style.width = conf1 + "%";
    m1Status.textContent = "Object Detected - Analyzing...";
    m1Status.style.color = "var(--accent-blue)";

    // STEP 2: START VERIFICATION (DELAY SIMULATION)
    setTimeout(() => {
        progText.textContent = "Verification in Progress...";
        progText.className = "status-verifying";
        engineBox.className = "final-decision-engine engine-verifying";
        m2Status.textContent = "Analyzing Depth & Thermal...";
        m2Status.style.color = "var(--warning-yellow)";

        // Model 2 logic
        let h = getHierarchy(name.toLowerCase());
        let dist = systemState.lastDist || (systemState.ultrasonicDist / 100);
        let heatDetected = h.category === 'Living';

        m2Cat.textContent = h.category;
        m2Dist.textContent = dist + "m";
        m2Heat.textContent = heatDetected ? "Detected" : "None";
        m2Heat.className = heatDetected ? "active" : "inactive";

        // STEP 3: FINAL DECISION
        setTimeout(() => {
            const isMatch = Math.random() > 0.1; // 90% chance of matching
            const conf2 = Math.round(conf1 - 3 + Math.random() * 6);
            
            if (isMatch) {
                // CONFIRMED
                progText.textContent = "Detection Confirmed";
                progText.className = "status-confirmed";
                engineBox.className = "final-decision-engine engine-confirmed";
                
                finalObj.textContent = name;
                finalCat.textContent = h.category + " - " + h.type;
                finalRisk.textContent = (dist < 5) ? "CRITICAL" : (dist < 10 ? "MEDIUM" : "LOW");
                finalConf.textContent = "HIGH (" + Math.max(conf1, conf2) + "%)";
                
                m1Status.textContent = "Result Verified";
                m1Status.style.color = "var(--success-green)";
                m2Status.textContent = "Signature Confirmed";
                m2Status.style.color = "var(--success-green)";

                // INTEGRATION: Risk & Map
                updateRiskAssessment(); 
                registerLocationEvent(name, 'Object Detected');
                if (h.category === 'Living' || dist < 5) {
                    triggerEmergencyAlert(`Verified ${name} on Track`, name, dist, `${systemState.lat}, ${systemState.lng}`);
                }
            } else {
                // CONFLICT / UNCERTAIN
                progText.textContent = "Conflict Detected";
                progText.className = "status-conflict";
                engineBox.className = "final-decision-engine engine-conflict";
                
                finalObj.textContent = "Uncertain Object";
                finalCat.textContent = "Needs Verification";
                finalRisk.textContent = "ELEVATED";
                finalConf.textContent = "LOW";
                
                m2Status.textContent = "Logic Discrepancy Found";
                m2Status.style.color = "var(--danger-red)";
            }

            // End verification cycle after 3 seconds
            setTimeout(() => {
                isVerifying = false;
            }, 3000);

        }, 1200);

    }, 800);
}

// Helper for Auto-Mode
function getAverageBrightness(canvas) {
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let r, g, b, avg;
    let colorSum = 0;
    for (let x = 0, len = data.length; x < len; x += 4) {
        r = data[x];
        g = data[x + 1];
        b = data[x + 2];
        avg = Math.floor((r + g + b) / 3);
        colorSum += avg;
    }
    return Math.floor(colorSum / (canvas.width * canvas.height));
}

// Start Map on Load
window.addEventListener('load', () => {
    setTimeout(initMap, 1000);
});
// ==========================================
//   RAILWAY TIMING SYSTEM (Clock & Date)
// ==========================================
function updateRailwayClock() {
    const clockEl = document.getElementById('railway-clock');
    const dateEl = document.getElementById('railway-date');
    
    if(!clockEl || !dateEl) return;
    
    const now = new Date();
    
    // Time HH:MM:SS
    const h = now.getHours().toString().padStart(2, '0');
    const m = now.getMinutes().toString().padStart(2, '0');
    const s = now.getSeconds().toString().padStart(2, '0');
    clockEl.textContent = `${h}:${m}:${s}`;
    
    // Date DD/MM/YYYY
    const dd = now.getDate().toString().padStart(2, '0');
    const mm = (now.getMonth() + 1).toString().padStart(2, '0');
    const yyyy = now.getFullYear();
    dateEl.textContent = `${dd}/${mm}/${yyyy}`;
}

// Initial Call and Interval
setInterval(updateRailwayClock, 1000);
updateRailwayClock();

// ==========================================
//   BACKUP SIMULATION SYSTEM (For Demos)
// ==========================================
let simIntervalTimer = null;
let simEventTimer = null;

function toggleAutoSimulation(active) {
    const startBtn = document.getElementById('start-sim-btn');
    const stopBtn = document.getElementById('stop-sim-btn');
    const indicator = document.getElementById('sim-status-indicator');
    
    if (active) {
        startBtn.classList.add('hidden');
        stopBtn.classList.remove('hidden');
        indicator.style.display = 'flex';
        addLog("SYSTEM: Autonomous Simulation Started (Demo Mode Active)", "warning");
        
        // 1. Rover Map Movement (Updates every 1.5s)
        simIntervalTimer = setInterval(() => {
            // Cycle through predefined track coordinates
            currentPathIdx = (currentPathIdx + 1) % railwayPath.length;
            const simPos = railwayPath[currentPathIdx];
            
            // This function already updates UI and Map
            updateRoverPosition(simPos);
        }, 1500);

        // 2. Random Event Generation (Updates every 6s)
        simEventTimer = setInterval(() => {
            const chance = Math.random();
            // 15% chance of crack, 15% chance of obstacle, else safe
            if (chance < 0.15) {
                simulateCrack();
            } else if (chance < 0.30) {
                simulateObstacle();
            } else if (chance > 0.85) {
                simulateSafe();
            }
        }, 6000);
        
    } else {
        startBtn.classList.remove('hidden');
        stopBtn.classList.add('hidden');
        indicator.style.display = 'none';
        
        if (simIntervalTimer) clearInterval(simIntervalTimer);
        if (simEventTimer) clearInterval(simEventTimer);
        
        addLog("SYSTEM: Simulation Stopped. Manual Control Restored.", "info");
        simulateSafe(); // Reset to safe state
    }
}

// Manage Realtime Top Indicators
function updateTopIndicators() {
    // 1. Signal Logic
    const indSignal = document.getElementById('top-ind-signal');
    const valSignal = document.getElementById('top-val-signal');
    if (!systemState.trackSafe) {
        indSignal.className = 't-ind red t-glow';
        valSignal.innerText = 'WEAK';
    } else if (!systemState.obstacleFree) {
        indSignal.className = 't-ind orange';
        valSignal.innerText = 'MEDIUM';
    } else {
        indSignal.className = 't-ind green';
        valSignal.innerText = 'STRONG';
    }

    // 2. GPS Logic
    const valGps = document.getElementById('top-val-gps');
    if (!window.simGPS) window.simGPS = 3;
    if (Math.random() > 0.8) window.simGPS = Math.floor(Math.random() * 3) + 1; // 1-3m
    valGps.innerText = '±' + window.simGPS + 'm';

    // 3. Alerts Count Logic
    const indAlerts = document.getElementById('top-ind-alerts');
    const valAlerts = document.getElementById('top-val-alerts');
    let activeAlerts = 0;
    if (!systemState.trackSafe) activeAlerts++;
    if (!systemState.obstacleFree) activeAlerts++;
    
    if (activeAlerts === 0) {
        indAlerts.className = 't-ind green';
        valAlerts.innerText = '0 Active';
    } else {
        indAlerts.className = 't-ind red t-glow';
        valAlerts.innerText = activeAlerts + ' Active';
    }

    // 4. AI Confidence
    const indAi = document.getElementById('top-ind-ai');
    const valAi = document.getElementById('top-val-ai');
    let aiConfCode = 96;
    if (!systemState.trackSafe) aiConfCode = Math.floor(Math.random()*5 + 90);
    else if (!systemState.obstacleFree) aiConfCode = Math.floor(Math.random()*10 + 75);
    else aiConfCode = Math.floor(Math.random()*5 + 95);
    
    valAi.innerText = aiConfCode + '%';
    if (aiConfCode > 85) indAi.className = 't-ind green';
    else if (aiConfCode > 60) indAi.className = 't-ind orange';
    else indAi.className = 't-ind red';

    // 5. Language logic
    const indLang = document.getElementById('top-ind-lang');
    const valLang = document.getElementById('top-val-lang');
    let langMap = { 'en': 'EN', 'ta': 'TA', 'hi': 'HI' };
    let curLang = localStorage.getItem('selectedLanguage') || 'en';
    valLang.innerText = langMap[curLang] || 'EN';
    indLang.className = 't-ind green'; // standard

    // 6. Battery simulation
    const indBattery = document.getElementById('top-ind-battery');
    const valBattery = document.getElementById('top-val-battery');
    if(!window.simBattery) window.simBattery = 85;
    if(Math.random() > 0.95 && window.simBattery > 5) window.simBattery -= 1; 
    valBattery.innerText = window.simBattery + '%';
    
    if (window.simBattery > 50) indBattery.className = 't-ind green';
    else if (window.simBattery > 20) indBattery.className = 't-ind orange';
    else indBattery.className = 't-ind red t-glow';
}

// Attach to dashboard interval seamlessly
if (!window.topBarAttached) {
    setInterval(updateTopIndicators, 2000);
    window.topBarAttached = true;
    setTimeout(updateTopIndicators, 500); // initial
}

// Realtime Status Logic
let lastScanTimestamp = Date.now();
setInterval(() => {
    // 1. Last Scan Timer
    const scanTimeElem = document.getElementById('rt-scan-time');
    if (scanTimeElem) {
        let diffMs = Date.now() - lastScanTimestamp;
        let diffSec = Math.floor(diffMs / 1000);
        
        let curLang = localStorage.getItem('selectedLanguage') || 'en';
        let agoText = curLang === 'ta' ? 'முன்' : (curLang === 'hi' ? 'पहले' : 'ago');
        
        scanTimeElem.innerHTML = `${diffSec}s <span data-key="ago">${agoText}</span>`;
    }
    
    // 2. Camera LIVE status handled by updateCameraUI() directly.
}, 1000);

// Hook into updateDashboard
const originalUpdateDashboard = updateDashboard;
updateDashboard = function(trigger) {
    lastScanTimestamp = Date.now();
    
    // AI Status: PROCESSING -> ACTIVE
    const aiStatusElem = document.getElementById('rt-ai-status');
    if (aiStatusElem) {
        let curLang = localStorage.getItem('selectedLanguage') || 'en';
        let processingText = curLang === 'ta' ? 'செயலாக்கம்' : (curLang === 'hi' ? 'प्रोसेसिंग' : 'PROCESSING');
        let activeText = curLang === 'ta' ? 'செயலில்' : (curLang === 'hi' ? 'सक्रिय' : 'ACTIVE');
        let errText = curLang === 'ta' ? 'பிழை' : (curLang === 'hi' ? 'त्रुटि' : 'ERROR');
        
        // Check structural system failures for ERROR state
        if (!systemState.trackSafe && systemState.vibration > 7) {
            aiStatusElem.innerText = errText;
            aiStatusElem.style.color = 'var(--danger-red)';
        } else {
            aiStatusElem.innerText = processingText;
            aiStatusElem.style.color = 'var(--warning-orange)';
            setTimeout(() => {
                aiStatusElem.innerText = activeText;
                aiStatusElem.style.color = 'var(--success-green)';
            }, 600); // 600ms processing simulation
        }
    }
    
    // Call original
    originalUpdateDashboard(trigger);
};
