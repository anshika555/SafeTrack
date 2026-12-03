/**
 * SafeVoice Sentinel — Non-Verbal Voice Distress Detection System
 * Problem Statement: PSWB 03
 *
 * Core Technologies:
 * - Web Audio API: FFT 2048, Autocorrelation Pitch (F0), Spectral Centroid, RMS Energy, VAD
 * - Web Speech API: Continuous Speech Recognition, Keyword Spotting, Speech Synthesis
 * - Multi-Signal Fusion Engine: Combines vocal tension, respiratory jitter, silence, and code words
 * - Discreet Dispatch System: Simulated silent SMS/WhatsApp with live GPS tracking
 * - Covert Decoy System: Working background calculator decoy
 */

console.log("SafeVoice Sentinel: Initializing AI Voice Distress Engine...");

/* =========================================================
   APPLICATION STATE & STORAGE
========================================================= */
const DEFAULT_CONTACTS = [
    { id: "c1", name: "Mom", role: "Mom", phone: "+91 8655823151", active: true, channels: ["Silent SMS", "WhatsApp"] },
    { id: "c2", name: "David Chen", role: "Trusted Colleague", phone: "+1 (555) 892-4112", active: true, channels: ["Silent SMS"] },
    { id: "c3", name: "Campus / Private Security", role: "Support Hotline", phone: "+1 (800) 555-0199", active: true, channels: ["Silent SMS", "Dispatch"] }
];

const DEFAULT_CODEWORDS = [
    { id: "w1", phrase: "blue", disguise: "Emergency silent alert trigger", urgency: "CRITICAL" },
    { id: "w2", phrase: "meeting", disguise: "Discreet distress verification", urgency: "HIGH" },
    { id: "w3", phrase: "purple", disguise: "Urgent location dispatch", urgency: "HIGH" },
    { id: "w4", phrase: "package", disguise: "Silent hostage / intimidation code", urgency: "CRITICAL" }
];

const AppState = {
    // Monitoring State
    isMonitoring: false,
    isCalibrating: false,
    calibrationStart: 0,
    calibrationDuration: 5000, // 5s calibration
    calibrationPitches: [],
    calibrationRms: [],
    calibrationCentroids: [],
    
    // Baseline
    baselinePitch: 165, // Hz
    baselineRms: 0.04,
    baselineCentroid: 1200, // Hz
    
    // Live Acoustic Metrics
    currentRms: 0,
    currentPitch: 0,
    currentCentroid: 0,
    isSpeaking: false,
    vadState: "Idle",
    
    // Pause & Cadence Tracking
    lastSpeechTime: 0,
    silenceStartTime: null,
    pauseHistory: [], // durations of pauses in ms
    speechSegmentCount: 0,
    
    // Web Speech API
    recognition: null,
    speechSupported: false,
    liveTranscript: "",
    recentWords: [],
    codeWordDetected: false,
    lastDetectedCodeWord: "",
    safePhrase: "safe sunshine",
    
    // Settings & Weights
    sensitivityThreshold: 0.55,
    silenceFreezeTimeout: 3500, // ms
    weights: {
        stress: 0.35,
        breath: 0.25,
        silence: 0.20,
        codeword: 1.00
    },
    autoAlertEnabled: true,
    hapticFeedbackEnabled: true,
    decoyHotkeyEnabled: true,
    
    // Alerting State
    lastAlertTime: 0,
    alertCooldown: 15000, // 15s between automated dispatches
    alertCount: 0,
    
    // Call Simulator
    simCallActive: false,
    simCallTimer: 0,
    simCallInterval: null,
    
    // Geolocation
    userCoords: { lat: 40.7128, lng: -74.0060, accuracy: "High" },
    
    // Audio Context & Nodes
    audioCtx: null,
    analyserNode: null,
    micStream: null,
    simSourceNode: null,
    simGainNode: null,
    timeData: null,
    freqData: null,
    animFrameId: null,
    analysisIntervalId: null,
    vizMode: "waveform", // waveform | freq | dual
    
    // Persisted Data
    contacts: [],
    codewords: [],
    incidentHistory: []
};

/* =========================================================
   DOM ELEMENTS
========================================================= */
const DOM = {
    // Navigation & Tabs
    navItems: document.querySelectorAll(".nav-item"),
    tabPanes: document.querySelectorAll(".tab-pane"),
    pageHeading: document.getElementById("pageHeading"),
    pageSubheading: document.getElementById("pageSubheading"),
    
    // Monitor Controls
    monitorBtn: document.getElementById("monitorBtn"),
    calibrateBtn: document.getElementById("calibrateBtn"),
    micContainer: document.getElementById("micContainer"),
    pulseRing: document.getElementById("pulseRing"),
    liveDot: document.getElementById("liveDot"),
    monitorStatus: document.getElementById("monitorStatus"),
    monitorDescription: document.getElementById("monitorDescription"),
    monitorPretitle: document.getElementById("monitorPretitle"),
    
    // Dashboard Stats
    safetyStatus: document.getElementById("safetyStatus"),
    safetyStatusDesc: document.getElementById("safetyStatusDesc"),
    safetyPill: document.getElementById("safetyPill"),
    fusedScoreValue: document.getElementById("fusedScoreValue"),
    gaugeBar: document.getElementById("gaugeBar"),
    contactCount: document.getElementById("contactCount"),
    alertCount: document.getElementById("alertCount"),
    alertBadge: document.getElementById("alertBadge"),
    lastAlertTimeText: document.getElementById("lastAlertTimeText"),
    
    // Visualizer Canvas & Overlays
    audioCanvas: document.getElementById("audioCanvas"),
    overlayRms: document.getElementById("overlayRms"),
    overlayPitch: document.getElementById("overlayPitch"),
    overlayCentroid: document.getElementById("overlayCentroid"),
    overlayVad: document.getElementById("overlayVad"),
    btnVizWave: document.getElementById("btnVizWave"),
    btnVizFreq: document.getElementById("btnVizFreq"),
    btnVizBoth: document.getElementById("btnVizBoth"),
    
    // 4 Real-time Progress Bars
    stressValue: document.getElementById("stressValue"),
    stressProgress: document.getElementById("stressProgress"),
    stressDetail: document.getElementById("stressDetail"),
    breathingValue: document.getElementById("breathingValue"),
    breathingProgress: document.getElementById("breathingProgress"),
    breathingDetail: document.getElementById("breathingDetail"),
    silenceValue: document.getElementById("silenceValue"),
    silenceProgress: document.getElementById("silenceProgress"),
    silenceDetail: document.getElementById("silenceDetail"),
    codeValue: document.getElementById("codeValue"),
    codeProgress: document.getElementById("codeProgress"),
    codeDetail: document.getElementById("codeDetail"),
    
    // Transcript Feed & Codeword Chips
    transcriptFeed: document.getElementById("transcriptFeed"),
    speechEngineBadge: document.getElementById("speechEngineBadge"),
    activeTriggersContainer: document.getElementById("activeTriggersContainer"),
    fusionScoreBig: document.getElementById("fusionScoreBig"),
    
    // Alert Toast Banner
    silentAlertToast: document.getElementById("silentAlertToast"),
    toastAlertTitle: document.getElementById("toastAlertTitle"),
    toastAlertBadge: document.getElementById("toastAlertBadge"),
    toastAlertDesc: document.getElementById("toastAlertDesc"),
    viewDispatchDetailsBtn: document.getElementById("viewDispatchDetailsBtn"),
    dismissToastBtn: document.getElementById("dismissToastBtn"),
    
    // Telemetry Deep Tab
    telemetryCurrentPitch: document.getElementById("telemetryCurrentPitch"),
    telemetryBaselinePitch: document.getElementById("telemetryBaselinePitch"),
    telemetryPitchDev: document.getElementById("telemetryPitchDev"),
    telemetryPitchBar: document.getElementById("telemetryPitchBar"),
    telemetryCentroid: document.getElementById("telemetryCentroid"),
    telemetryHfRatio: document.getElementById("telemetryHfRatio"),
    telemetryRms: document.getElementById("telemetryRms"),
    telemetryCentroidBar: document.getElementById("telemetryCentroidBar"),
    telemetryPauseVar: document.getElementById("telemetryPauseVar"),
    telemetrySpeechRatio: document.getElementById("telemetrySpeechRatio"),
    telemetryRespRate: document.getElementById("telemetryRespRate"),
    telemetryBreathingBar: document.getElementById("telemetryBreathingBar"),
    telemetryVadState: document.getElementById("telemetryVadState"),
    telemetrySilenceDuration: document.getElementById("telemetrySilenceDuration"),
    telemetrySilenceThreat: document.getElementById("telemetrySilenceThreat"),
    telemetrySilenceBar: document.getElementById("telemetrySilenceBar"),
    
    // Call Simulator
    phoneCallerName: document.getElementById("phoneCallerName"),
    phoneCallStatus: document.getElementById("phoneCallStatus"),
    phoneTimer: document.getElementById("phoneTimer"),
    phoneHudSentinel: document.getElementById("phoneHudSentinel"),
    phoneHudScore: document.getElementById("phoneHudScore"),
    phoneLiveSub: document.getElementById("phoneLiveSub"),
    phoneEndCallBtn: document.getElementById("phoneEndCallBtn"),
    phoneMuteBtn: document.getElementById("phoneMuteBtn"),
    quickStartCallBtn: document.getElementById("quickStartCallBtn"),
    openCallSimBtn: document.getElementById("openCallSimBtn"),
    
    // Contacts & Codewords Lists
    contactsList: document.getElementById("contactsList"),
    addContactBtn: document.getElementById("addContactBtn"),
    codewordsList: document.getElementById("codewordsList"),
    addCodeBtn: document.getElementById("addCodeBtn"),
    currentSafePhrase: document.getElementById("currentSafePhrase"),
    editSafePhraseBtn: document.getElementById("editSafePhraseBtn"),
    
    // History & Export
    historyTableContainer: document.getElementById("historyTableContainer"),
    exportHistoryBtn: document.getElementById("exportHistoryBtn"),
    clearHistoryBtn: document.getElementById("clearHistoryBtn"),
    
    // Settings
    sensitivitySlider: document.getElementById("sensitivitySlider"),
    thresholdDisplay: document.getElementById("thresholdDisplay"),
    silenceTimeoutSlider: document.getElementById("silenceTimeoutSlider"),
    silenceTimeoutDisplay: document.getElementById("silenceTimeoutDisplay"),
    weightStressSlider: document.getElementById("weightStressSlider"),
    weightStressVal: document.getElementById("weightStressVal"),
    weightBreathSlider: document.getElementById("weightBreathSlider"),
    weightBreathVal: document.getElementById("weightBreathVal"),
    weightSilenceSlider: document.getElementById("weightSilenceSlider"),
    weightSilenceVal: document.getElementById("weightSilenceVal"),
    weightCodeSlider: document.getElementById("weightCodeSlider"),
    weightCodeVal: document.getElementById("weightCodeVal"),
    alertToggle: document.getElementById("alertToggle"),
    codeWordToggle: document.getElementById("codeWordToggle"),
    hapticToggle: document.getElementById("hapticToggle"),
    decoyHotkeyToggle: document.getElementById("decoyHotkeyToggle"),
    resetDefaultsBtn: document.getElementById("resetDefaultsBtn"),
    
    // Modals
    contactModal: document.getElementById("contactModal"),
    closeContactModal: document.getElementById("closeContactModal"),
    cancelContact: document.getElementById("cancelContact"),
    saveContact: document.getElementById("saveContact"),
    contactName: document.getElementById("contactName"),
    contactRole: document.getElementById("contactRole"),
    contactPhone: document.getElementById("contactPhone"),
    chanSms: document.getElementById("chanSms"),
    chanWhatsapp: document.getElementById("chanWhatsapp"),
    chanPolice: document.getElementById("chanPolice"),
    
    codewordModal: document.getElementById("codewordModal"),
    closeCodewordModal: document.getElementById("closeCodewordModal"),
    cancelCodeword: document.getElementById("cancelCodeword"),
    saveCodeword: document.getElementById("saveCodeword"),
    codeWordInput: document.getElementById("codeWordInput"),
    codeLabelInput: document.getElementById("codeLabelInput"),
    codeUrgencySelect: document.getElementById("codeUrgencySelect"),
    
    incidentModal: document.getElementById("incidentModal"),
    closeIncidentModal: document.getElementById("closeIncidentModal"),
    closeIncidentBtn: document.getElementById("closeIncidentBtn"),
    incidentModalBody: document.getElementById("incidentModalBody"),
    
    // Stealth Decoy
    stealthDecoy: document.getElementById("stealthDecoy"),
    activateStealthBtn: document.getElementById("activateStealthBtn"),
    quickExitStealth: document.getElementById("quickExitStealth"),
    exitDecoyTrigger: document.getElementById("exitDecoyTrigger"),
    calcDisplay: document.getElementById("calcDisplay"),
    
    // Presets Dropdown
    presetDropdownBtn: document.getElementById("presetDropdownBtn"),
    presetMenu: document.getElementById("presetMenu"),
    testDispatchBtn: document.getElementById("testDispatchBtn"),
    sidebarStatus: document.getElementById("sidebarStatus"),
    sidebarStatusText: document.getElementById("sidebarStatusText"),
    sidebarStatusSub: document.getElementById("sidebarStatusSub"),
    geoCoords: document.getElementById("geoCoords")
};

/* =========================================================
   INITIALIZATION & PERSISTENCE
========================================================= */
function initSafeVoice() {
    loadSavedData();
    setupNavigation();
    setupVisualizerCanvas();
    setupSpeechRecognitionEngine();
    setupGeolocation();
    setupSettingsEventListeners();
    setupModalListeners();
    setupDecoyCalculator();
    setupDemoPresetEvaluator();
    renderContacts();
    renderCodewords();
    renderIncidentHistory();
    updateThreatUI(0, 0, 0, 0, 0);

    // Check Audio Context & Speech support
    const hasAudio = !!(window.AudioContext || window.webkitAudioContext);
    const hasSpeech = "webkitSpeechRecognition" in window || "SpeechRecognition" in window;
    
    if (DOM.sidebarStatusText) {
        DOM.sidebarStatusText.textContent = hasAudio ? "DSP Engine Ready" : "Audio Not Supported";
        DOM.sidebarStatusSub.textContent = hasSpeech ? "Web Audio & Speech Active" : "Web Audio Ready";
    }

    console.log(`SafeVoice Sentinel Ready. WebAudio=${hasAudio}, WebSpeech=${hasSpeech}`);
}

function loadSavedData() {
    try {
        const savedContacts = localStorage.getItem("safevoice_contacts");
        AppState.contacts = savedContacts ? JSON.parse(savedContacts) : DEFAULT_CONTACTS;
        
        const savedCodewords = localStorage.getItem("safevoice_codewords");
        AppState.codewords = savedCodewords ? JSON.parse(savedCodewords) : DEFAULT_CODEWORDS;
        
        const savedHistory = localStorage.getItem("safevoice_history");
        AppState.incidentHistory = savedHistory ? JSON.parse(savedHistory) : [];
        
        const savedSafePhrase = localStorage.getItem("safevoice_safe_phrase");
        if (savedSafePhrase) {
            AppState.safePhrase = savedSafePhrase;
            if (DOM.currentSafePhrase) DOM.currentSafePhrase.textContent = `"${savedSafePhrase}"`;
        }
    } catch (e) {
        console.warn("Could not load from localStorage, using defaults", e);
        AppState.contacts = DEFAULT_CONTACTS;
        AppState.codewords = DEFAULT_CODEWORDS;
        AppState.incidentHistory = [];
    }
}

function saveContacts() {
    localStorage.setItem("safevoice_contacts", JSON.stringify(AppState.contacts));
    renderContacts();
}

function saveCodewords() {
    localStorage.setItem("safevoice_codewords", JSON.stringify(AppState.codewords));
    renderCodewords();
}

function saveHistory() {
    localStorage.setItem("safevoice_history", JSON.stringify(AppState.incidentHistory));
    renderIncidentHistory();
}

/* =========================================================
   NAVIGATION & TABS
========================================================= */
function setupNavigation() {
    const tabTitles = {
        "dashboard": ["Distress Detection Mission Control", "Real-time voice stress, respiratory jitter & covert phrase monitoring"],
        "telemetry": ["In-Depth Acoustic & Signal Processing Telemetry", "Detailed DSP diagnostic metrics extracted locally via Web Audio API"],
        "call-simulator": ["Simulated Phone Call Cockpit", "Test the problem statement's exact live conversation distress scenario"],
        "contacts": ["Trusted Emergency Contacts", "Pre-authorized recipients configured to receive silent emergency dispatch"],
        "codewords": ["Covert Emergency Code Words & Safe Phrases", "Naturally spoken trigger words that silently signal distress or safe-cancellation"],
        "history": ["Incident & Distress History Audit", "Immutable local record of all detected distress conditions and alerts"],
        "settings": ["Engine Configuration & Privacy Controls", "Tune sensitivity, indicator weights, and privacy guarantees"]
    };

    DOM.navItems.forEach(item => {
        item.addEventListener("click", (e) => {
            e.preventDefault();
            const tabId = item.getAttribute("data-tab");
            switchTab(tabId);
        });
    });

    // Quick links from other tabs
    const linkToContacts = document.getElementById("linkToContacts");
    if (linkToContacts) {
        linkToContacts.addEventListener("click", () => switchTab("contacts"));
    }

    if (DOM.openCallSimBtn) {
        DOM.openCallSimBtn.addEventListener("click", () => switchTab("call-simulator"));
    }
}

function switchTab(tabId) {
    DOM.navItems.forEach(nav => {
        if (nav.getAttribute("data-tab") === tabId) {
            nav.classList.add("active");
        } else {
            nav.classList.remove("active");
        }
    });

    DOM.tabPanes.forEach(pane => {
        if (pane.id === `tab-${tabId}`) {
            pane.classList.add("active");
        } else {
            pane.classList.remove("active");
        }
    });

    const titles = {
        "dashboard": ["Distress Detection Mission Control", "Real-time voice stress, respiratory jitter & covert phrase monitoring"],
        "telemetry": ["In-Depth Acoustic & Signal Processing Telemetry", "Detailed DSP diagnostic metrics extracted locally via Web Audio API"],
        "call-simulator": ["Simulated Phone Call Cockpit", "Test the problem statement's exact live conversation distress scenario"],
        "contacts": ["Trusted Emergency Contacts", "Pre-authorized recipients configured to receive silent emergency dispatch"],
        "codewords": ["Covert Emergency Code Words & Safe Phrases", "Naturally spoken trigger words that silently signal distress or safe-cancellation"],
        "history": ["Incident & Distress History Audit", "Immutable local record of all detected distress conditions and alerts"],
        "settings": ["Engine Configuration & Privacy Controls", "Tune sensitivity, indicator weights, and privacy guarantees"]
    }[tabId] || ["SafeVoice Sentinel", "Acoustic Distress Detection"];

    if (DOM.pageHeading) DOM.pageHeading.textContent = titles[0];
    if (DOM.pageSubheading) DOM.pageSubheading.textContent = titles[1];
}

/* =========================================================
   GEOLOCATION (Discreet Location Tracking)
========================================================= */
function setupGeolocation() {
    if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                AppState.userCoords.lat = parseFloat(pos.coords.latitude.toFixed(4));
                AppState.userCoords.lng = parseFloat(pos.coords.longitude.toFixed(4));
                if (DOM.geoCoords) {
                    DOM.geoCoords.textContent = `GPS: ${AppState.userCoords.lat}° N, ${AppState.userCoords.lng}° W`;
                }
            },
            (err) => {
                console.log("Geolocation fallback used:", err.message);
                if (DOM.geoCoords) DOM.geoCoords.textContent = "GPS Simulated (NYC Secure Node)";
            },
            { timeout: 8000 }
        );
    }
}

/* =========================================================
   WEB AUDIO API: CORE ENGINE & DSP ANALYSIS
========================================================= */
DOM.monitorBtn.addEventListener("click", async () => {
    if (!AppState.isMonitoring) {
        await startAudioMonitoring();
    } else {
        stopAudioMonitoring();
    }
});

DOM.calibrateBtn.addEventListener("click", () => {
    if (!AppState.isMonitoring) {
        startAudioMonitoring().then(ok => {
            if (ok) triggerCalibration();
        });
    } else {
        triggerCalibration();
    }
});

async function startAudioMonitoring() {
    if (location.protocol === "file:") {
        alert("Browser Security Notice:\nWeb Audio & Microphone access requires HTTP/HTTPS (e.g. http://localhost). Please run via local server.");
        DOM.monitorDescription.textContent = "Page loaded via file:// protocol. Serve on http://localhost to enable microphone.";
        return false;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: true,
                noiseSuppression: false, // keep natural vocal dynamics for stress detection
                autoGainControl: false
            }
        });
        AppState.micStream = stream;
    } catch (err) {
        console.error("Microphone access error:", err);
        DOM.monitorDescription.textContent = `Microphone access denied (${err.name}). You can also use the Demo Preset buttons above to evaluate!`;
        return false;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    AppState.audioCtx = new AudioContextClass();
    if (AppState.audioCtx.state === "suspended") {
        await AppState.audioCtx.resume();
    }

    AppState.analyserNode = AppState.audioCtx.createAnalyser();
    AppState.analyserNode.fftSize = 2048;
    AppState.analyserNode.smoothingTimeConstant = 0.82;
    
    AppState.timeData = new Float32Array(AppState.analyserNode.fftSize);
    AppState.freqData = new Uint8Array(AppState.analyserNode.frequencyBinCount);

    const source = AppState.audioCtx.createMediaStreamSource(AppState.micStream);
    source.connect(AppState.analyserNode);

    // Update state
    AppState.isMonitoring = true;
    AppState.silenceStartTime = performance.now();
    AppState.lastSpeechTime = performance.now();
    AppState.pauseHistory = [];
    AppState.codeWordDetected = false;

    // UI Updates
    DOM.monitorBtn.classList.add("monitoring");
    DOM.monitorBtn.innerHTML = `
        <span class="btn-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
        </span>
        <span class="btn-text">Halt Sentinel</span>
    `;
    DOM.micContainer.classList.add("active");
    DOM.pulseRing.classList.add("active");
    DOM.liveDot.classList.add("active");
    DOM.monitorStatus.textContent = "Sentinel Monitoring Active";
    DOM.monitorDescription.textContent = "Listening to vocal cords, respiratory pauses, and covert trigger words...";
    DOM.monitorPretitle.textContent = "ACTIVE LISTENING — LOCAL PRIVACY PROTECTED";

    if (DOM.phoneHudSentinel) {
        DOM.phoneHudSentinel.textContent = "ACTIVE";
        DOM.phoneHudSentinel.className = "text-green";
    }

    // Start Loops
    startSpeechRecognition();
    startAudioVisualizerLoop();
    AppState.analysisIntervalId = setInterval(processAcousticFrame, 200);

    // Initial 5-second calibration
    triggerCalibration();
    return true;
}

function stopAudioMonitoring() {
    AppState.isMonitoring = false;
    AppState.isCalibrating = false;

    if (AppState.analysisIntervalId) {
        clearInterval(AppState.analysisIntervalId);
        AppState.analysisIntervalId = null;
    }

    if (AppState.micStream) {
        AppState.micStream.getTracks().forEach(t => t.stop());
        AppState.micStream = null;
    }

    if (AppState.audioCtx) {
        AppState.audioCtx.close();
        AppState.audioCtx = null;
    }

    stopSpeechRecognition();

    // Reset UI
    DOM.monitorBtn.classList.remove("monitoring");
    DOM.monitorBtn.innerHTML = `
        <span class="btn-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </span>
        <span class="btn-text">Start Voice Sentinel</span>
    `;
    DOM.micContainer.classList.remove("active");
    DOM.pulseRing.classList.remove("active");
    DOM.liveDot.classList.remove("active");
    DOM.monitorStatus.textContent = "Sentinel is Standby";
    DOM.monitorDescription.textContent = "Activate monitoring to continuously analyze voice stress, respiratory patterns, choked silence, and covert code words.";
    DOM.monitorPretitle.textContent = "REAL-TIME SENTINEL ENGINE";

    if (DOM.phoneHudSentinel) {
        DOM.phoneHudSentinel.textContent = "STANDBY";
        DOM.phoneHudSentinel.className = "text-muted";
    }

    updateThreatUI(0, 0, 0, 0, 0);
}

function triggerCalibration() {
    AppState.isCalibrating = true;
    AppState.calibrationStart = performance.now();
    AppState.calibrationPitches = [];
    AppState.calibrationRms = [];
    AppState.calibrationCentroids = [];
    DOM.monitorDescription.textContent = "Calibrating to your unique vocal baseline... please speak naturally for 5 seconds.";
}

/* =========================================================
   DSP FEATURE EXTRACTION & MULTI-SIGNAL FUSION
========================================================= */
function processAcousticFrame() {
    if (!AppState.analyserNode || !AppState.audioCtx) return;

    AppState.analyserNode.getFloatTimeDomainData(AppState.timeData);
    AppState.analyserNode.getByteFrequencyData(AppState.freqData);

    const now = performance.now();
    const rms = calculateRMS(AppState.timeData);
    const pitch = detectAutocorrelationPitch(AppState.timeData, AppState.audioCtx.sampleRate);
    const centroid = calculateSpectralCentroid(AppState.freqData, AppState.audioCtx.sampleRate, AppState.analyserNode.fftSize);

    AppState.currentRms = rms;
    AppState.currentPitch = pitch;
    AppState.currentCentroid = centroid;

    const SILENCE_RMS_GATE = 0.012;
    const isSpeaking = rms > SILENCE_RMS_GATE;
    AppState.isSpeaking = isSpeaking;
    AppState.vadState = isSpeaking ? "Active Speech" : "Silence / Pause";

    // Track Pauses and Silence
    if (isSpeaking) {
        if (AppState.silenceStartTime) {
            const pauseDuration = now - AppState.silenceStartTime;
            if (pauseDuration > 150) { // filter micro glottal stops
                AppState.pauseHistory.push(pauseDuration);
                if (AppState.pauseHistory.length > 14) AppState.pauseHistory.shift();
            }
        }
        AppState.silenceStartTime = null;
        AppState.lastSpeechTime = now;
    } else {
        if (!AppState.silenceStartTime) {
            AppState.silenceStartTime = now;
        }
    }

    // Handle Calibration Window
    if (AppState.isCalibrating) {
        if (pitch > 65 && pitch < 500) AppState.calibrationPitches.push(pitch);
        if (rms > SILENCE_RMS_GATE) AppState.calibrationRms.push(rms);
        if (centroid > 200) AppState.calibrationCentroids.push(centroid);

        const elapsed = now - AppState.calibrationStart;
        const remaining = Math.max(0, Math.ceil((AppState.calibrationDuration - elapsed) / 1000));
        DOM.monitorDescription.textContent = `Calibrating vocal baseline... ${remaining}s remaining. Speak naturally.`;

        if (elapsed >= AppState.calibrationDuration) {
            AppState.isCalibrating = false;
            if (AppState.calibrationPitches.length > 5) {
                AppState.baselinePitch = Math.round(calculateMedian(AppState.calibrationPitches));
            }
            if (AppState.calibrationCentroids.length > 5) {
                AppState.baselineCentroid = Math.round(calculateAverage(AppState.calibrationCentroids));
            }
            DOM.monitorDescription.textContent = `Calibration complete! Normal baseline: ${AppState.baselinePitch}Hz. Sentinel is actively protecting.`;
            if (DOM.telemetryBaselinePitch) DOM.telemetryBaselinePitch.textContent = `${AppState.baselinePitch} Hz`;
        }
        return;
    }

    // 1. Vocal Stress Indicator (Pitch deviation & Spectral Centroid high-frequency surge)
    let pitchStressScore = 0;
    let centroidStressScore = 0;

    if (isSpeaking && pitch > 60 && AppState.baselinePitch > 0) {
        // Human stress causes vocal cord tension, shifting pitch up or causing erratic jitter
        const pitchDeltaRatio = Math.abs(pitch - AppState.baselinePitch) / AppState.baselinePitch;
        pitchStressScore = clamp(pitchDeltaRatio / 0.45, 0, 1);
    }

    if (isSpeaking && centroid > 0 && AppState.baselineCentroid > 0) {
        // Vocal tension shifts energy into higher harmonics (>1500 Hz)
        const centroidRatio = Math.max(0, (centroid - AppState.baselineCentroid) / AppState.baselineCentroid);
        centroidStressScore = clamp(centroidRatio / 0.6, 0, 1);
    }

    const vocalStressScore = isSpeaking ? (0.6 * pitchStressScore + 0.4 * centroidStressScore) : 0;

    // 2. Respiratory & Cadence Jitter Indicator (Standard deviation of pause lengths)
    const breathJitterScore = calculateBreathingJitterScore();

    // 3. Prolonged Choked Silence Indicator
    const silenceElapsedMs = AppState.silenceStartTime ? (now - AppState.silenceStartTime) : 0;
    const silenceTimeout = AppState.silenceFreezeTimeout;
    const silenceScore = clamp(silenceElapsedMs / silenceTimeout, 0, 1);
    const silenceFlag = silenceElapsedMs >= silenceTimeout;

    // 4. Covert Code Word Indicator
    const codeWordScore = AppState.codeWordDetected ? 1.0 : 0.0;

    // MULTI-SIGNAL FUSED DISTRESS SCORE
    const w = AppState.weights;
    let fusedScore = (
        (w.stress * vocalStressScore) +
        (w.breath * breathJitterScore) +
        (w.silence * silenceScore) +
        (w.codeword * codeWordScore)
    );

    fusedScore = clamp(fusedScore, 0, 1.0);

    // Update UI and Telemetry
    updateThreatUI(vocalStressScore, breathJitterScore, silenceScore, codeWordScore, fusedScore, {
        pitch,
        centroid,
        rms,
        silenceElapsedMs,
        silenceFlag
    });

    // Check Trigger
    if (fusedScore >= AppState.sensitivityThreshold) {
        let triggerReason = "Distress Signal Anomaly";
        if (AppState.codeWordDetected) {
            triggerReason = `Covert Phrase "${AppState.lastDetectedCodeWord}" Spoken`;
        } else if (silenceFlag && vocalStressScore > 0.4) {
            triggerReason = "Choked Silence + Prior Vocal Tension";
        } else if (breathJitterScore > 0.6 && vocalStressScore > 0.5) {
            triggerReason = "Severe Hyperventilation & Pitch Surge";
        } else if (vocalStressScore > 0.7) {
            triggerReason = "Acute Vocal Cord Strain / High-Frequency Surge";
        } else {
            triggerReason = "Multi-Signal Threat Convergence";
        }

        dispatchDiscreetAlert(fusedScore, triggerReason);
    }

    // Reset temporary word hit flag after evaluation
    AppState.codeWordDetected = false;
}

function calculateRMS(buffer) {
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
        sum += buffer[i] * buffer[i];
    }
    return Math.sqrt(sum / buffer.length);
}

// Autocorrelation with parabolic interpolation for accurate fundamental frequency
function detectAutocorrelationPitch(buffer, sampleRate) {
    const SIZE = buffer.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) rms += buffer[i] * buffer[i];
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.012) return -1; // ambient gate

    const step = 2; // Decimate for performance
    const data = [];
    for (let i = 0; i < SIZE; i += step) data.push(buffer[i]);
    const n = data.length;

    const c = new Array(n).fill(0);
    for (let lag = 0; lag < n; lag++) {
        let sum = 0;
        for (let i = 0; i < n - lag; i++) {
            sum += data[i] * data[i + lag];
        }
        c[lag] = sum;
    }

    let d = 0;
    while (d < n - 1 && c[d] > c[d + 1]) d++;

    let maxVal = -1;
    let maxPos = -1;
    for (let i = d; i < n; i++) {
        if (c[i] > maxVal) {
            maxVal = c[i];
            maxPos = i;
        }
    }

    if (maxPos <= 0) return -1;

    let T0 = maxPos;
    if (T0 > 0 && T0 < n - 1) {
        const x1 = c[T0 - 1];
        const x2 = c[T0];
        const x3 = c[T0 + 1];
        const a = (x1 + x3 - 2 * x2) / 2;
        const b = (x3 - x1) / 2;
        if (a) T0 = T0 - b / (2 * a);
    }

    const effectiveRate = sampleRate / step;
    const freq = effectiveRate / T0;
    if (freq < 70 || freq > 520) return -1; // Typical adult speaking range
    return freq;
}

function calculateSpectralCentroid(freqData, sampleRate, fftSize) {
    let numerator = 0;
    let denominator = 0;
    const binWidth = (sampleRate / 2) / freqData.length;

    for (let i = 1; i < freqData.length; i++) {
        const magnitude = freqData[i];
        const freq = i * binWidth;
        numerator += freq * magnitude;
        denominator += magnitude;
    }

    if (denominator === 0) return 0;
    return numerator / denominator;
}

function calculateBreathingJitterScore() {
    if (AppState.pauseHistory.length < 4) return 0.08;
    const recent = AppState.pauseHistory.slice(-8);
    const mean = calculateAverage(recent);
    const variance = calculateAverage(recent.map(p => (p - mean) ** 2));
    const stdDev = Math.sqrt(variance);
    // Highly irregular pause cadence indicates disrupted breathing / panic
    return clamp(stdDev / 1600, 0, 1.0);
}

function calculateAverage(arr) {
    if (!arr.length) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function calculateMedian(arr) {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

/* =========================================================
   UI UPDATES & GAUGE METRICS
========================================================= */
function updateThreatUI(stressScore, breathScore, silenceScore, codeScore, fusedScore, extras = {}) {
    const fusedPct = Math.round(fusedScore * 100);
    const stressPct = Math.round(stressScore * 100);
    const breathPct = Math.round(breathScore * 100);
    const silencePct = Math.round(silenceScore * 100);

    // Progress Bars
    if (DOM.stressProgress) DOM.stressProgress.style.width = `${Math.max(5, stressPct)}%`;
    if (DOM.breathingProgress) DOM.breathingProgress.style.width = `${Math.max(5, breathPct)}%`;
    if (DOM.silenceProgress) DOM.silenceProgress.style.width = `${Math.max(0, silencePct)}%`;
    if (DOM.codeProgress) DOM.codeProgress.style.width = codeScore > 0 ? "100%" : "0%";
    if (DOM.gaugeBar) DOM.gaugeBar.style.width = `${Math.max(4, fusedPct)}%`;

    // Values
    if (DOM.fusedScoreValue) DOM.fusedScoreValue.textContent = `${fusedPct}%`;
    if (DOM.fusionScoreBig) DOM.fusionScoreBig.textContent = `${fusedPct}%`;
    if (DOM.phoneHudScore) DOM.phoneHudScore.textContent = `${fusedPct}%`;

    if (DOM.stressValue) {
        DOM.stressValue.textContent = stressPct > 65 ? `High (${stressPct}%)` : stressPct > 35 ? `Elevated (${stressPct}%)` : `Low (${stressPct}%)`;
    }
    if (DOM.breathingValue) {
        DOM.breathingValue.textContent = breathPct > 60 ? `Erratic (${breathPct}%)` : breathPct > 30 ? `Shallow (${breathPct}%)` : `Steady (${breathPct}%)`;
    }
    if (DOM.silenceValue) {
        const secs = extras.silenceElapsedMs ? (extras.silenceElapsedMs / 1000).toFixed(1) : "0.0";
        DOM.silenceValue.textContent = extras.silenceFlag ? `ALERT (${secs}s)` : `${secs}s (Normal)`;
    }

    // Safety Status Assessment
    if (fusedScore >= AppState.sensitivityThreshold) {
        setThreatState("CRITICAL", "Distress Anomaly", "Immediate threat markers detected", "#ef4444", "rgba(239, 68, 68, 0.2)");
    } else if (fusedScore >= 0.32) {
        setThreatState("ELEVATED", "Elevated Tension", "Acoustic divergence observed", "#f59e0b", "rgba(245, 158, 11, 0.2)");
    } else {
        setThreatState("SECURE", "Normal", "Conversation stream nominal", "#10b981", "rgba(16, 185, 129, 0.15)");
    }

    // Canvas Overlays
    if (extras.rms !== undefined && DOM.overlayRms) DOM.overlayRms.textContent = extras.rms.toFixed(3);
    if (extras.pitch !== undefined && DOM.overlayPitch) {
        DOM.overlayPitch.textContent = extras.pitch > 0 ? `${Math.round(extras.pitch)} Hz` : "-- Hz";
    }
    if (extras.centroid !== undefined && DOM.overlayCentroid) {
        DOM.overlayCentroid.textContent = extras.centroid > 0 ? `${Math.round(extras.centroid)} Hz` : "-- Hz";
    }
    if (DOM.overlayVad) DOM.overlayVad.textContent = AppState.vadState;

    // Detailed Telemetry Tab
    if (DOM.telemetryCurrentPitch) DOM.telemetryCurrentPitch.textContent = extras.pitch > 0 ? `${Math.round(extras.pitch)} Hz` : "-- Hz";
    if (DOM.telemetryCentroid) DOM.telemetryCentroid.textContent = extras.centroid > 0 ? `${Math.round(extras.centroid)} Hz` : "-- Hz";
    if (DOM.telemetryRms) DOM.telemetryRms.textContent = extras.rms !== undefined ? extras.rms.toFixed(3) : "0.000";
    if (DOM.telemetryPitchDev) {
        const delta = extras.pitch > 0 && AppState.baselinePitch > 0 ? Math.round(((extras.pitch - AppState.baselinePitch) / AppState.baselinePitch) * 100) : 0;
        DOM.telemetryPitchDev.textContent = `${delta >= 0 ? "+" : ""}${delta}%`;
    }
    if (DOM.telemetryPitchBar) DOM.telemetryPitchBar.style.width = `${Math.max(5, stressPct)}%`;
    if (DOM.telemetryCentroidBar) DOM.telemetryCentroidBar.style.width = `${Math.min(100, Math.round((extras.centroid || 0) / 30))}%`;
    if (DOM.telemetryBreathingBar) DOM.telemetryBreathingBar.style.width = `${Math.max(5, breathPct)}%`;
    if (DOM.telemetryVadState) DOM.telemetryVadState.textContent = AppState.vadState;
    if (DOM.telemetrySilenceDuration) DOM.telemetrySilenceDuration.textContent = extras.silenceElapsedMs ? `${(extras.silenceElapsedMs / 1000).toFixed(1)}s` : "0.0s";
    if (DOM.telemetrySilenceThreat) DOM.telemetrySilenceThreat.textContent = `${silencePct}%`;
    if (DOM.telemetrySilenceBar) DOM.telemetrySilenceBar.style.width = `${silencePct}%`;
}

function setThreatState(pillText, statusText, descText, color, bg) {
    if (DOM.safetyStatus) DOM.safetyStatus.textContent = statusText;
    if (DOM.safetyStatusDesc) DOM.safetyStatusDesc.textContent = descText;
    if (DOM.safetyPill) {
        DOM.safetyPill.textContent = pillText;
        DOM.safetyPill.style.color = color;
        DOM.safetyPill.style.backgroundColor = bg;
    }
    if (DOM.fusionScoreBig) DOM.fusionScoreBig.style.color = color;
    if (DOM.gaugeBar) DOM.gaugeBar.style.backgroundColor = color;
}

/* =========================================================
   REAL-TIME CANVAS OSCILLOSCOPE & SPECTRUM VISUALIZER
========================================================= */
function setupVisualizerCanvas() {
    DOM.btnVizWave.addEventListener("click", () => setVizMode("waveform"));
    DOM.btnVizFreq.addEventListener("click", () => setVizMode("freq"));
    DOM.btnVizBoth.addEventListener("click", () => setVizMode("dual"));
}

function setVizMode(mode) {
    AppState.vizMode = mode;
    [DOM.btnVizWave, DOM.btnVizFreq, DOM.btnVizBoth].forEach(b => b.classList.remove("active"));
    if (mode === "waveform") DOM.btnVizWave.classList.add("active");
    if (mode === "freq") DOM.btnVizFreq.classList.add("active");
    if (mode === "dual") DOM.btnVizBoth.classList.add("active");
}

function startAudioVisualizerLoop() {
    const canvas = DOM.audioCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    function render() {
        if (!AppState.isMonitoring) {
            renderStandbyCanvas(ctx, canvas.width, canvas.height);
            return;
        }

        AppState.animFrameId = requestAnimationFrame(render);
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = "#090e1a";
        ctx.fillRect(0, 0, w, h);

        // Grid background lines
        drawCanvasGrid(ctx, w, h);

        if (AppState.vizMode === "waveform") {
            drawOscilloscope(ctx, w, h);
        } else if (AppState.vizMode === "freq") {
            drawSpectrumBars(ctx, w, h);
        } else {
            // Dual mode
            drawOscilloscope(ctx, w, h * 0.48);
            ctx.save();
            ctx.translate(0, h * 0.52);
            drawSpectrumBars(ctx, w, h * 0.48);
            ctx.restore();
        }
    }

    render();
}

function drawCanvasGrid(ctx, w, h) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < w; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
    }
    for (let y = 0; y < h; y += 30) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
    }
    ctx.stroke();
}

function drawOscilloscope(ctx, w, h) {
    if (!AppState.timeData) return;
    const buffer = AppState.timeData;
    const sliceWidth = w / buffer.length;

    // Glowing wave path
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = AppState.isSpeaking ? "#00f2fe" : "#38bdf8";
    ctx.shadowBlur = AppState.isSpeaking ? 12 : 6;
    ctx.shadowColor = "#00f2fe";

    ctx.beginPath();
    let x = 0;
    for (let i = 0; i < buffer.length; i++) {
        const v = buffer[i]; // -1.0 to 1.0
        const y = ((v + 1) / 2) * h;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);

        x += sliceWidth;
    }
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.shadowBlur = 0; // reset
}

function drawSpectrumBars(ctx, w, h) {
    if (!AppState.freqData) return;
    const buffer = AppState.freqData;
    const barCount = 64; // display subset of FFT bins
    const barWidth = (w / barCount) - 2;

    for (let i = 0; i < barCount; i++) {
        const binIndex = Math.floor(i * (buffer.length / barCount) * 0.65);
        const value = buffer[binIndex] / 255; // 0 to 1
        const barHeight = value * h;
        const x = i * (barWidth + 2);
        const y = h - barHeight;

        // Gradient color from blue to cyan to warning-amber
        const grad = ctx.createLinearGradient(0, h, 0, 0);
        grad.addColorStop(0, "#0284c7");
        grad.addColorStop(0.6, "#00f2fe");
        grad.addColorStop(1, value > 0.8 ? "#ef4444" : "#f59e0b");

        ctx.fillStyle = grad;
        ctx.fillRect(x, y, barWidth, barHeight);
    }
}

function renderStandbyCanvas(ctx, w, h) {
    ctx.fillStyle = "#090e1a";
    ctx.fillRect(0, 0, w, h);
    drawCanvasGrid(ctx, w, h);

    // Flat baseline
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(148, 163, 184, 0.4)";
    ctx.font = "12px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.fillText("Standby — Start Sentinel or Test Presets to visualize audio", w / 2, h / 2 - 12);
}

/* =========================================================
   WEB SPEECH API: CONTINUOUS TRANSCRIPTION & CODE WORD SPOTTER
========================================================= */
function setupSpeechRecognitionEngine() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        AppState.speechSupported = false;
        if (DOM.speechEngineBadge) {
            DOM.speechEngineBadge.textContent = "SPEECH API UNAVAILABLE";
            DOM.speechEngineBadge.style.color = "#f87171";
        }
        return;
    }

    AppState.speechSupported = true;
    AppState.recognition = new SpeechRecognition();
    AppState.recognition.continuous = true;
    AppState.recognition.interimResults = true;
    AppState.recognition.lang = "en-US";

    AppState.recognition.onresult = (event) => {
        let interimTranscript = "";
        let finalTranscript = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }

        const currentText = (finalTranscript || interimTranscript).trim();
        if (currentText) {
            handleSpeechTranscript(currentText, !!finalTranscript);
        }
    };

    AppState.recognition.onerror = (e) => {
        // Continuous recognition occasionally throws 'no-speech' or 'network'
        if (e.error !== "no-speech") {
            console.log("Speech recognition hiccup:", e.error);
        }
    };

    AppState.recognition.onend = () => {
        // Auto-restart if monitoring is still active
        if (AppState.isMonitoring && AppState.speechSupported) {
            try {
                AppState.recognition.start();
            } catch (err) {
                /* already running */
            }
        }
    };
}

function startSpeechRecognition() {
    if (!AppState.speechSupported || !AppState.recognition) return;
    try {
        AppState.recognition.start();
        if (DOM.speechEngineBadge) {
            DOM.speechEngineBadge.textContent = "LISTENING (LOCAL)";
            DOM.speechEngineBadge.style.color = "#34d399";
        }
    } catch (e) {
        /* already started */
    }
}

function stopSpeechRecognition() {
    if (AppState.recognition) {
        try {
            AppState.recognition.stop();
        } catch (e) {}
    }
    if (DOM.speechEngineBadge) {
        DOM.speechEngineBadge.textContent = "SPEECH STANDBY";
        DOM.speechEngineBadge.style.color = "#94a3b8";
    }
}

function handleSpeechTranscript(rawText, isFinal) {
    const textLower = rawText.toLowerCase();

    // Check Safe-Cancellation Phrase
    if (textLower.includes(AppState.safePhrase.toLowerCase())) {
        standDownAlert("Safe cancellation phrase spoken by user.");
        appendTranscriptEntry(rawText, "Safe cancellation acknowledged.", false);
        return;
    }

    // Check Configured Covert Words
    const matched = AppState.codewords.find(cw => textLower.includes(cw.phrase.toLowerCase()));

    if (matched) {
        AppState.codeWordDetected = true;
        AppState.lastDetectedCodeWord = matched.phrase;
        if (DOM.codeValue) DOM.codeValue.textContent = `TRIGGERED: "${matched.phrase}"`;
        if (DOM.codeDetail) DOM.codeDetail.textContent = `Covert Word Detected in natural conversation!`;

        // Highlight chip
        highlightTriggerChip(matched.phrase);
        appendTranscriptEntry(rawText, `Covert trigger spotted: "${matched.phrase}"`, true);
    } else {
        if (isFinal) {
            appendTranscriptEntry(rawText, null, false);
        }
    }

    // Update phone subtitles if call simulator is visible
    if (DOM.phoneLiveSub) {
        DOM.phoneLiveSub.textContent = `"${rawText}"`;
    }
}

function appendTranscriptEntry(text, highlightNote, isHit) {
    if (!DOM.transcriptFeed) return;

    const entry = document.createElement("div");
    entry.className = `transcript-entry ${isHit ? "keyword-hit" : ""}`;
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    entry.innerHTML = `
        <span class="time-stamp">${time}</span>
        <div>
            <p>${escapeHtml(text)}</p>
            ${highlightNote ? `<small style="color:${isHit ? '#fca5a5' : '#34d399'}; font-weight:700;">⚠ ${escapeHtml(highlightNote)}</small>` : ""}
        </div>
    `;

    DOM.transcriptFeed.appendChild(entry);
    DOM.transcriptFeed.scrollTop = DOM.transcriptFeed.scrollHeight;
}

function highlightTriggerChip(word) {
    const chips = document.querySelectorAll(".trigger-chip");
    chips.forEach(chip => {
        if (chip.getAttribute("data-word") === word.toLowerCase()) {
            chip.classList.add("detected");
            setTimeout(() => chip.classList.remove("detected"), 4000);
        }
    });
}

/* =========================================================
   DISCREET ALERT DISPATCH ENGINE
========================================================= */
function dispatchDiscreetAlert(score, reason) {
    const now = performance.now();
    if (now - AppState.lastAlertTime < AppState.alertCooldown) return; // Cooldown anti-spam
    if (!AppState.autoAlertEnabled) return;

    AppState.lastAlertTime = now;
    AppState.alertCount++;

    const timestamp = new Date().toLocaleTimeString();
    const scorePct = Math.round(score * 100);

    // Update Stats
    if (DOM.alertCount) DOM.alertCount.textContent = AppState.alertCount;
    if (DOM.alertBadge) DOM.alertBadge.textContent = `${AppState.alertCount} INCIDENTS`;
    if (DOM.lastAlertTimeText) DOM.lastAlertTimeText.textContent = `Last incident at ${timestamp}`;

    // Haptic feedback
    if (AppState.hapticFeedbackEnabled && "vibrate" in navigator) {
        navigator.vibrate([100, 50, 100]);
    }

    // Build Incident Record
    const incident = {
        id: `inc_${Date.now()}`,
        time: timestamp,
        date: new Date().toLocaleDateString(),
        score: scorePct,
        reason: reason,
        coords: `${AppState.userCoords.lat}° N, ${AppState.userCoords.lng}° W`,
        contactsNotified: AppState.contacts.filter(c => c.active).map(c => c.name),
        telemetrySnapshot: {
            pitch: AppState.currentPitch > 0 ? `${Math.round(AppState.currentPitch)} Hz` : "N/A",
            rms: AppState.currentRms.toFixed(3),
            centroid: `${Math.round(AppState.currentCentroid)} Hz`,
            silenceDuration: AppState.silenceStartTime ? `${((now - AppState.silenceStartTime) / 1000).toFixed(1)}s` : "0.0s"
        }
    };

    AppState.incidentHistory.unshift(incident);
    saveHistory();

    // Fire the real SMS dispatch to the backend (non-blocking — UI doesn't wait on it)
    sendRealDispatch(incident);

    // Show Toast
    showSilentAlertToast(scorePct, reason, incident);
}

// Points at your own server.js (server.js serves this file too, so a relative
// path works whether you're on localhost or a deployed URL).
const DISPATCH_BACKEND_URL = "/api/dispatch";

async function sendRealDispatch(incident) {
    const contacts = AppState.contacts.filter(c => c.active && c.phone);
    if (contacts.length === 0) return;

    try {
        const res = await fetch(DISPATCH_BACKEND_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                reason: incident.reason,
                score: incident.score,
                coords: { lat: AppState.userCoords.lat, lng: AppState.userCoords.lng },
                contacts: contacts.map(c => ({ name: c.name, phone: c.phone, channels: c.channels }))
            })
        });
        const data = await res.json();
        console.log("Dispatch backend response:", data);
    } catch (err) {
        console.error("Failed to reach dispatch backend:", err);
    }
}

function showSilentAlertToast(scorePct, reason, incident) {
    if (!DOM.silentAlertToast) return;
    DOM.toastAlertTitle.textContent = `DISCREET DISPATCH TRIGGERED (${scorePct}%)`;
    DOM.toastAlertBadge.textContent = reason;
    DOM.toastAlertDesc.textContent = `Silent SMS with live GPS telemetry transmitted to ${incident.contactsNotified.length} trusted contacts. Call remains uninterrupted.`;
    DOM.silentAlertToast.classList.remove("hidden");

    DOM.viewDispatchDetailsBtn.onclick = () => {
        openIncidentDetailModal(incident);
    };
}

DOM.dismissToastBtn.addEventListener("click", () => {
    DOM.silentAlertToast.classList.add("hidden");
});

function standDownAlert(message) {
    if (DOM.silentAlertToast) DOM.silentAlertToast.classList.add("hidden");
    AppState.codeWordDetected = false;
    AppState.lastAlertTime = performance.now();
    updateThreatUI(0, 0, 0, 0, 0);

    const entry = document.createElement("div");
    entry.className = "transcript-entry";
    entry.innerHTML = `
        <span class="time-stamp">Stand-Down</span>
        <p style="color:#34d399; font-weight:bold;">🛡️ Alert canceled via safe phrase. Sentinel reset.</p>
    `;
    if (DOM.transcriptFeed) DOM.transcriptFeed.appendChild(entry);
}

/* =========================================================
   SYNTHETIC AUDIO GENERATOR (DEMO SCENARIOS FOR JUDGES)
========================================================= */
function setupDemoPresetEvaluator() {
    DOM.presetDropdownBtn.addEventListener("click", () => {
        DOM.presetMenu.classList.toggle("hidden");
    });

    document.addEventListener("click", (e) => {
        if (!DOM.presetDropdownBtn.contains(e.target) && !DOM.presetMenu.contains(e.target)) {
            DOM.presetMenu.classList.add("hidden");
        }
    });

    // Preset Options
    document.querySelectorAll(".preset-option").forEach(btn => {
        btn.addEventListener("click", () => {
            const scenario = btn.getAttribute("data-scenario");
            DOM.presetMenu.classList.add("hidden");
            runPresetScenario(scenario);
        });
    });

    // Call Sim Scenario buttons
    document.querySelectorAll(".btn-scenario-sim").forEach(btn => {
        btn.addEventListener("click", () => {
            const simType = btn.getAttribute("data-sim");
            runPresetScenario(simType);
        });
    });

    if (DOM.testDispatchBtn) {
        DOM.testDispatchBtn.addEventListener("click", () => {
            dispatchDiscreetAlert(0.88, "Evaluation Test");
        });
    }
}

async function runPresetScenario(scenarioKey) {
    console.log(`Running Demo Preset Scenario: ${scenarioKey}`);

    // If monitoring is off, spin up internal audio synth
    if (!AppState.isMonitoring) {
        await startSyntheticAudioHost();
    }

    switch (scenarioKey) {
        case "normal":
        case "casual":
            playSyntheticVoiceTone(160, 0.05, 0.4);
            handleSpeechTranscript("Hey team, I'm just reviewing the quarterly project notes right now.", true);
            updateThreatUI(0.08, 0.05, 0.0, 0.0, 0.12, { pitch: 160, centroid: 1100, rms: 0.045 });
            break;

        case "stress":
        case "stressed":
            playSyntheticVoiceTone(285, 0.12, 0.8, true); // High pitch with tremolo jitter
            handleSpeechTranscript("I... I need to go right now, please don't ask any questions...", true);
            updateThreatUI(0.85, 0.40, 0.15, 0.0, 0.72, { pitch: 285, centroid: 2400, rms: 0.09 });
            dispatchDiscreetAlert(0.72, "Acute Vocal Cord Strain & Tremolo");
            break;

        case "codeword":
            playSyntheticVoiceTone(175, 0.06, 0.4);
            handleSpeechTranscript("I should be arriving shortly for our blue meeting tomorrow morning.", true);
            updateThreatUI(0.15, 0.10, 0.0, 1.0, 0.89, { pitch: 175, centroid: 1300, rms: 0.05 });
            break;

        case "silence":
            playSyntheticVoiceTone(0, 0.001, 0.1);
            AppState.silenceStartTime = performance.now() - 4000; // Fake 4s silence
            updateThreatUI(0.45, 0.35, 1.0, 0.0, 0.82, { pitch: 0, centroid: 0, rms: 0.002, silenceElapsedMs: 4200, silenceFlag: true });
            dispatchDiscreetAlert(0.82, "Prolonged Choked Silence (4.2s Hostage Pause)");
            break;

        case "panic":
        case "breath":
            playSyntheticVoiceTone(310, 0.14, 0.9, true);
            AppState.pauseHistory = [300, 1800, 200, 2200, 150]; // erratic respiratory gaps
            handleSpeechTranscript("I can't... wait, please let me leave...", true);
            updateThreatUI(0.88, 0.92, 0.3, 0.0, 0.94, { pitch: 310, centroid: 2700, rms: 0.11 });
            dispatchDiscreetAlert(0.94, "Severe Hyperventilation & Pitch Tremor Surge");
            break;
    }
}

async function startSyntheticAudioHost() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    AppState.audioCtx = new AudioContextClass();
    if (AppState.audioCtx.state === "suspended") await AppState.audioCtx.resume();

    AppState.analyserNode = AppState.audioCtx.createAnalyser();
    AppState.analyserNode.fftSize = 2048;
    AppState.timeData = new Float32Array(AppState.analyserNode.fftSize);
    AppState.freqData = new Uint8Array(AppState.analyserNode.frequencyBinCount);

    AppState.isMonitoring = true;
    DOM.micContainer.classList.add("active");
    DOM.liveDot.classList.add("active");
    DOM.monitorStatus.textContent = "Demo Preset Active";
    DOM.monitorDescription.textContent = "Web Audio API synthesizing test voice dynamics...";
    startAudioVisualizerLoop();
}

function playSyntheticVoiceTone(freq, gainVal, durationSec, hasTremolo = false) {
    if (!AppState.audioCtx) return;
    try {
        const osc = AppState.audioCtx.createOscillator();
        const gain = AppState.audioCtx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq || 160, AppState.audioCtx.currentTime);

        if (hasTremolo) {
            const lfo = AppState.audioCtx.createOscillator();
            const lfoGain = AppState.audioCtx.createGain();
            lfo.frequency.value = 6; // 6Hz fear vibrato
            lfoGain.gain.value = 25; // 25Hz frequency modulation
            lfo.connect(osc.frequency);
            lfo.start();
            lfo.stop(AppState.audioCtx.currentTime + durationSec);
        }

        gain.gain.setValueAtTime(gainVal, AppState.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, AppState.audioCtx.currentTime + durationSec);

        osc.connect(gain);
        gain.connect(AppState.analyserNode);

        osc.start();
        osc.stop(AppState.audioCtx.currentTime + durationSec);
    } catch (e) {
        console.warn("Synth play error:", e);
    }
}

/* =========================================================
   PHONE CALL SIMULATOR
========================================================= */
DOM.quickStartCallBtn.addEventListener("click", () => {
    switchTab("call-simulator");
    startCallSimulation();
});

DOM.phoneEndCallBtn.addEventListener("click", () => {
    endCallSimulation();
});

DOM.phoneMuteBtn.addEventListener("click", () => {
    DOM.phoneMuteBtn.classList.toggle("active");
    const isMuted = DOM.phoneMuteBtn.classList.contains("active");
    DOM.phoneMuteBtn.querySelector("span").textContent = isMuted ? "Unmute" : "Mute";
});

function startCallSimulation() {
    AppState.simCallActive = true;
    AppState.simCallTimer = 0;
    DOM.phoneCallStatus.textContent = "Call In Progress";
    DOM.phoneCallStatus.style.color = "#34d399";

    if (AppState.simCallInterval) clearInterval(AppState.simCallInterval);
    AppState.simCallInterval = setInterval(() => {
        AppState.simCallTimer++;
        const mins = String(Math.floor(AppState.simCallTimer / 60)).padStart(2, "0");
        const secs = String(AppState.simCallTimer % 60).padStart(2, "0");
        DOM.phoneTimer.textContent = `${mins}:${secs}`;
    }, 1000);

    if (!AppState.isMonitoring) {
        startAudioMonitoring();
    }
}

function endCallSimulation() {
    AppState.simCallActive = false;
    if (AppState.simCallInterval) {
        clearInterval(AppState.simCallInterval);
        AppState.simCallInterval = null;
    }
    DOM.phoneCallStatus.textContent = "Call Ended";
    DOM.phoneCallStatus.style.color = "#ef4444";
}

/* =========================================================
   COVERT DECOY SCREEN (CALCULATOR)
========================================================= */
function setupDecoyCalculator() {
    DOM.activateStealthBtn.addEventListener("click", () => {
        openStealthDecoy();
    });

    DOM.quickExitStealth.addEventListener("click", () => {
        closeStealthDecoy();
    });

    // Triple click title to return
    let clickCount = 0;
    DOM.exitDecoyTrigger.addEventListener("click", () => {
        clickCount++;
        if (clickCount >= 3) {
            clickCount = 0;
            closeStealthDecoy();
        }
    });

    // Hotkey [Esc]
    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && AppState.decoyHotkeyEnabled) {
            if (DOM.stealthDecoy.classList.contains("hidden")) {
                openStealthDecoy();
            } else {
                closeStealthDecoy();
            }
        }
    });

    // Calculator Buttons
    let calcVal = "0";
    let pendingOp = null;
    let prevVal = null;

    document.querySelectorAll(".calc-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const txt = btn.textContent.trim();

            if (txt >= "0" && txt <= "9") {
                calcVal = calcVal === "0" ? txt : calcVal + txt;
            } else if (txt === ".") {
                if (!calcVal.includes(".")) calcVal += ".";
            } else if (txt === "C") {
                calcVal = "0";
                pendingOp = null;
                prevVal = null;
            } else if (txt === "±") {
                calcVal = String(-parseFloat(calcVal));
            } else if (txt === "%") {
                calcVal = String(parseFloat(calcVal) / 100);
            } else if (["+", "-", "×", "÷"].includes(txt)) {
                prevVal = parseFloat(calcVal);
                pendingOp = txt;
                calcVal = "0";
            } else if (txt === "=" && pendingOp && prevVal !== null) {
                const current = parseFloat(calcVal);
                if (pendingOp === "+") calcVal = String(prevVal + current);
                if (pendingOp === "-") calcVal = String(prevVal - current);
                if (pendingOp === "×") calcVal = String(prevVal * current);
                if (pendingOp === "÷") calcVal = current !== 0 ? String(prevVal / current) : "Error";
                pendingOp = null;
                prevVal = null;
            }

            DOM.calcDisplay.textContent = calcVal.slice(0, 10);
        });
    });
}

function openStealthDecoy() {
    DOM.stealthDecoy.classList.remove("hidden");
}

function closeStealthDecoy() {
    DOM.stealthDecoy.classList.add("hidden");
}

/* =========================================================
   CONTACTS CRUD & MODAL
========================================================= */
function renderContacts() {
    if (!DOM.contactsList) return;
    DOM.contactsList.innerHTML = "";
    if (DOM.contactCount) DOM.contactCount.textContent = AppState.contacts.length;

    AppState.contacts.forEach((c) => {
        const card = document.createElement("div");
        card.className = "contact-card-modern";
        card.innerHTML = `
            <div class="contact-top">
                <div class="contact-avatar-lg">${escapeHtml(c.name.charAt(0).toUpperCase())}</div>
                <div class="contact-details">
                    <strong>${escapeHtml(c.name)}</strong>
                    <span>${escapeHtml(c.role)}</span>
                </div>
            </div>
            <div class="contact-phone">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                <span>${escapeHtml(c.phone)}</span>
            </div>
            <div class="contact-tags">
                <span class="contact-badge active">● Active Dispatch</span>
                ${c.channels.map(ch => `<span class="contact-badge">${escapeHtml(ch)}</span>`).join("")}
            </div>
            <div class="contact-bottom">
                <small style="color:var(--text-muted); font-size:10.5px;">Auto Silent SMS Enabled</small>
                <button class="delete-contact-btn" data-id="${c.id}">Remove</button>
            </div>
        `;

        card.querySelector(".delete-contact-btn").addEventListener("click", () => {
            AppState.contacts = AppState.contacts.filter(item => item.id !== c.id);
            saveContacts();
        });

        DOM.contactsList.appendChild(card);
    });
}

/* =========================================================
   CODE WORDS CRUD & MODAL
========================================================= */
function renderCodewords() {
    if (!DOM.codewordsList) return;
    DOM.codewordsList.innerHTML = "";

    // Update active trigger chips on dashboard
    if (DOM.activeTriggersContainer) {
        DOM.activeTriggersContainer.innerHTML = "";
        AppState.codewords.forEach(w => {
            const chip = document.createElement("span");
            chip.className = "trigger-chip";
            chip.setAttribute("data-word", w.phrase.toLowerCase());
            chip.textContent = `"${w.phrase}"`;
            DOM.activeTriggersContainer.appendChild(chip);
        });

        const safeChip = document.createElement("span");
        safeChip.className = "trigger-chip cancel-chip";
        safeChip.setAttribute("data-word", AppState.safePhrase.toLowerCase());
        safeChip.textContent = `"${AppState.safePhrase}" (Cancel)`;
        DOM.activeTriggersContainer.appendChild(safeChip);
    }

    AppState.codewords.forEach((w) => {
        const card = document.createElement("div");
        card.className = "code-card-modern";

        const urgencyClass = w.urgency === "CRITICAL" ? "urgency-critical" : w.urgency === "HIGH" ? "urgency-high" : "urgency-elevated";

        card.innerHTML = `
            <div class="code-card-header">
                <span class="code-badge-urgency ${urgencyClass}">${escapeHtml(w.urgency)}</span>
                <button class="code-delete-btn" data-id="${w.id}" title="Delete Code Phrase">×</button>
            </div>
            <div class="code-phrase">"${escapeHtml(w.phrase)}"</div>
            <div class="code-disguise">${escapeHtml(w.disguise)}</div>
            <small style="color:var(--text-muted); font-size:10.5px;">Natural speech recognition active</small>
        `;

        card.querySelector(".code-delete-btn").addEventListener("click", () => {
            AppState.codewords = AppState.codewords.filter(item => item.id !== w.id);
            saveCodewords();
        });

        DOM.codewordsList.appendChild(card);
    });
}

DOM.editSafePhraseBtn.addEventListener("click", () => {
    const newPhrase = prompt("Enter new safe cancellation phrase (e.g. 'safe sunshine'):", AppState.safePhrase);
    if (newPhrase && newPhrase.trim()) {
        AppState.safePhrase = newPhrase.trim().toLowerCase();
        localStorage.setItem("safevoice_safe_phrase", AppState.safePhrase);
        DOM.currentSafePhrase.textContent = `"${AppState.safePhrase}"`;
        renderCodewords();
    }
});

/* =========================================================
   INCIDENT HISTORY & AUDIT LOG
========================================================= */
function renderIncidentHistory() {
    if (!DOM.historyTableContainer) return;

    if (AppState.incidentHistory.length === 0) {
        DOM.historyTableContainer.innerHTML = `
            <div class="history-empty-state">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <h3>No Distress Incidents Logged</h3>
                <p>All clear. Triggered distress alerts and acoustic snapshots will be recorded here.</p>
            </div>
        `;
        return;
    }

    let rowsHtml = AppState.incidentHistory.map((inc) => `
        <tr>
            <td><strong style="color:#f87171;">⚠ ${escapeHtml(inc.reason)}</strong></td>
            <td><span class="badge-critical">${inc.score}%</span></td>
            <td>${escapeHtml(inc.time)} · ${escapeHtml(inc.date)}</td>
            <td><small style="font-family:var(--font-mono);">${escapeHtml(inc.coords)}</small></td>
            <td>
                <button class="btn-xs btn-outline view-incident-btn" data-id="${inc.id}">View Telemetry</button>
            </td>
        </tr>
    `).join("");

    DOM.historyTableContainer.innerHTML = `
        <table class="history-table">
            <thead>
                <tr>
                    <th>Distress Vector</th>
                    <th>Confidence</th>
                    <th>Timestamp</th>
                    <th>GPS Telemetry</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
        </table>
    `;

    document.querySelectorAll(".view-incident-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-id");
            const inc = AppState.incidentHistory.find(i => i.id === id);
            if (inc) openIncidentDetailModal(inc);
        });
    });
}

function openIncidentDetailModal(inc) {
    if (!DOM.incidentModalBody) return;
    DOM.incidentModalBody.innerHTML = `
        <div style="background:#090e1a; padding:16px; border-radius:10px; border:1px solid rgba(255,255,255,0.08); margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:10px;">
                <strong style="font-size:16px; color:#fca5a5;">🚨 ${escapeHtml(inc.reason)}</strong>
                <span class="badge-critical">CONFIDENCE ${inc.score}%</span>
            </div>
            <p style="font-size:12px; color:#94a3b8;">Recorded on ${escapeHtml(inc.date)} at ${escapeHtml(inc.time)}</p>
        </div>

        <div style="display:grid; grid-template-columns:repeat(2,1fr); gap:12px; margin-bottom:16px;">
            <div style="background:rgba(255,255,255,0.03); padding:12px; border-radius:8px;">
                <small style="color:var(--text-muted); text-transform:uppercase;">Pitch F0 at Alert</small>
                <div style="font-size:16px; font-weight:700; color:#38bdf8; font-family:var(--font-mono);">${inc.telemetrySnapshot.pitch}</div>
            </div>
            <div style="background:rgba(255,255,255,0.03); padding:12px; border-radius:8px;">
                <small style="color:var(--text-muted); text-transform:uppercase;">Spectral Centroid</small>
                <div style="font-size:16px; font-weight:700; color:#00f2fe; font-family:var(--font-mono);">${inc.telemetrySnapshot.centroid}</div>
            </div>
            <div style="background:rgba(255,255,255,0.03); padding:12px; border-radius:8px;">
                <small style="color:var(--text-muted); text-transform:uppercase;">RMS Amplitude</small>
                <div style="font-size:16px; font-weight:700; color:#fbbf24; font-family:var(--font-mono);">${inc.telemetrySnapshot.rms}</div>
            </div>
            <div style="background:rgba(255,255,255,0.03); padding:12px; border-radius:8px;">
                <small style="color:var(--text-muted); text-transform:uppercase;">Silence Duration</small>
                <div style="font-size:16px; font-weight:700; color:#c084fc; font-family:var(--font-mono);">${inc.telemetrySnapshot.silenceDuration}</div>
            </div>
        </div>

        <div style="background:rgba(255,255,255,0.03); padding:14px; border-radius:8px; margin-bottom:14px;">
            <strong style="font-size:12px; display:block; margin-bottom:6px;">GPS Coordinates Transmitted:</strong>
            <span style="font-family:var(--font-mono); color:#7dd3fc; font-size:13px;">${escapeHtml(inc.coords)}</span>
            <div style="margin-top:8px;">
                <a href="https://maps.google.com/?q=${encodeURIComponent(inc.coords)}" target="_blank" rel="noopener" style="color:#38bdf8; font-size:11.5px; text-decoration:none; font-weight:600;">Open in Google Maps ↗</a>
            </div>
        </div>

        <div style="background:rgba(255,255,255,0.03); padding:14px; border-radius:8px;">
            <strong style="font-size:12px; display:block; margin-bottom:6px;">Contacts Dispatched:</strong>
            <p style="font-size:12px; color:#cbd5e1;">${inc.contactsNotified.map(c => `• ${escapeHtml(c)}`).join("<br>")}</p>
        </div>
    `;

    DOM.incidentModal.classList.remove("hidden");
}

DOM.closeIncidentModal.addEventListener("click", () => DOM.incidentModal.classList.add("hidden"));
DOM.closeIncidentBtn.addEventListener("click", () => DOM.incidentModal.classList.add("hidden"));

DOM.clearHistoryBtn.addEventListener("click", () => {
    if (confirm("Clear all incident history logs?")) {
        AppState.incidentHistory = [];
        saveHistory();
    }
});

DOM.exportHistoryBtn.addEventListener("click", () => {
    const jsonStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(AppState.incidentHistory, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute("href", jsonStr);
    dlAnchor.setAttribute("download", `safevoice_audit_report_${Date.now()}.json`);
    dlAnchor.click();
});

/* =========================================================
   SETTINGS & SLIDERS
========================================================= */
function setupSettingsEventListeners() {
    DOM.sensitivitySlider.addEventListener("input", (e) => {
        AppState.sensitivityThreshold = e.target.value / 100;
        DOM.thresholdDisplay.textContent = `${e.target.value}% (${e.target.value < 40 ? "High Sensitivity" : e.target.value > 70 ? "Strict" : "Balanced"})`;
    });

    DOM.silenceTimeoutSlider.addEventListener("input", (e) => {
        AppState.silenceFreezeTimeout = e.target.value * 100; // tenths of second to ms
        DOM.silenceTimeoutDisplay.textContent = `${(e.target.value / 10).toFixed(1)} seconds`;
    });

    DOM.weightStressSlider.addEventListener("input", (e) => {
        AppState.weights.stress = e.target.value / 100;
        DOM.weightStressVal.textContent = `${e.target.value}%`;
    });

    DOM.weightBreathSlider.addEventListener("input", (e) => {
        AppState.weights.breath = e.target.value / 100;
        DOM.weightBreathVal.textContent = `${e.target.value}%`;
    });

    DOM.weightSilenceSlider.addEventListener("input", (e) => {
        AppState.weights.silence = e.target.value / 100;
        DOM.weightSilenceVal.textContent = `${e.target.value}%`;
    });

    DOM.weightCodeSlider.addEventListener("input", (e) => {
        AppState.weights.codeword = e.target.value / 100;
        DOM.weightCodeVal.textContent = `${e.target.value}%`;
    });

    DOM.alertToggle.addEventListener("change", (e) => {
        AppState.autoAlertEnabled = e.target.checked;
    });

    DOM.codeWordToggle.addEventListener("change", (e) => {
        if (!e.target.checked) stopSpeechRecognition();
        else if (AppState.isMonitoring) startSpeechRecognition();
    });

    DOM.hapticToggle.addEventListener("change", (e) => {
        AppState.hapticFeedbackEnabled = e.target.checked;
    });

    DOM.decoyHotkeyToggle.addEventListener("change", (e) => {
        AppState.decoyHotkeyEnabled = e.target.checked;
    });

    DOM.resetDefaultsBtn.addEventListener("click", () => {
        DOM.sensitivitySlider.value = 55;
        DOM.silenceTimeoutSlider.value = 35;
        DOM.weightStressSlider.value = 35;
        DOM.weightBreathSlider.value = 25;
        DOM.weightSilenceSlider.value = 20;
        DOM.weightCodeSlider.value = 100;
        DOM.thresholdDisplay.textContent = "55% (Balanced)";
        DOM.silenceTimeoutDisplay.textContent = "3.5 seconds";
        DOM.weightStressVal.textContent = "35%";
        DOM.weightBreathVal.textContent = "25%";
        DOM.weightSilenceVal.textContent = "20%";
        DOM.weightCodeVal.textContent = "100%";
        AppState.sensitivityThreshold = 0.55;
        AppState.silenceFreezeTimeout = 3500;
        AppState.weights = { stress: 0.35, breath: 0.25, silence: 0.20, codeword: 1.00 };
        alert("Configuration reset to recommended settings.");
    });
}

/* =========================================================
   MODALS SETUP
========================================================= */
function setupModalListeners() {
    // Contact Modal
    DOM.addContactBtn.addEventListener("click", () => {
        DOM.contactName.value = "";
        DOM.contactRole.value = "";
        DOM.contactPhone.value = "";
        DOM.contactModal.classList.remove("hidden");
        DOM.contactName.focus();
    });

    DOM.closeContactModal.addEventListener("click", () => DOM.contactModal.classList.add("hidden"));
    DOM.cancelContact.addEventListener("click", () => DOM.contactModal.classList.add("hidden"));

    DOM.saveContact.addEventListener("click", () => {
        const name = DOM.contactName.value.trim();
        const role = DOM.contactRole.value.trim();
        const phone = DOM.contactPhone.value.trim();

        if (!name || !role || !phone) {
            alert("Please fill in contact name, role, and phone number.");
            return;
        }

        const channels = [];
        if (DOM.chanSms.checked) channels.push("Silent SMS");
        if (DOM.chanWhatsapp.checked) channels.push("WhatsApp");
        if (DOM.chanPolice.checked) channels.push("Dispatch");

        AppState.contacts.push({
            id: `c_${Date.now()}`,
            name,
            role,
            phone,
            active: true,
            channels
        });

        saveContacts();
        DOM.contactModal.classList.add("hidden");
    });

    // Codeword Modal
    DOM.addCodeBtn.addEventListener("click", () => {
        DOM.codeWordInput.value = "";
        DOM.codeLabelInput.value = "";
        DOM.codewordModal.classList.remove("hidden");
        DOM.codeWordInput.focus();
    });

    DOM.closeCodewordModal.addEventListener("click", () => DOM.codewordModal.classList.add("hidden"));
    DOM.cancelCodeword.addEventListener("click", () => DOM.codewordModal.classList.add("hidden"));

    DOM.saveCodeword.addEventListener("click", () => {
        const phrase = DOM.codeWordInput.value.trim().toLowerCase();
        const disguise = DOM.codeLabelInput.value.trim() || "Covert Alert Word";
        const urgency = DOM.codeUrgencySelect.value;

        if (!phrase) {
            alert("Please enter a code word or phrase.");
            return;
        }

        AppState.codewords.push({
            id: `w_${Date.now()}`,
            phrase,
            disguise,
            urgency
        });

        saveCodewords();
        DOM.codewordModal.classList.add("hidden");
    });

    // Close on backdrop click
    [DOM.contactModal, DOM.codewordModal, DOM.incidentModal].forEach(modal => {
        modal.addEventListener("click", (e) => {
            if (e.target === modal) modal.classList.add("hidden");
        });
    });
}

function escapeHtml(str) {
    if (!str) return "";
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

// Kick off initialization on DOM ready
document.addEventListener("DOMContentLoaded", initSafeVoice);
if (document.readyState === "complete" || document.readyState === "interactive") {
    initSafeVoice();
}