import { storage } from './storage.js'
import { initSecureStore } from './secure-store.js'
import * as liveness from './liveness.js'
import {
    CATEGORIES, LEGAL_BASES, TERM_VERSION, allPeople, createPerson, deletePerson, findByCode, getPerson,
    hasBiometrics, identify, inactivatePerson, loadPeople, reactivatePerson, replacePeople, revokeBiometrics,
    setBiometrics, updatePerson,
} from './people.js'
import {
    CATEGORY_LABELS, COOLDOWNS, METHODS, NOT_ATTENDANCE_NOTICE, TYPES, addRecord, annulRecord, blockingRecord,
    countToday, dateKey, formatDate, formatTime, getAllRecords, loadRecords, purgeOlderThan, qualityStats,
    recordsBetween, replaceRecords, toCsv,
} from './attendance.js'
import {
    ACTIONS, auditBetween, countAction, getAllAudit, loadAudit, logEvent, purgeAuditOlderThan, replaceAudit,
    toAuditCsv,
} from './audit.js'
import { shareFile } from './share.js'
import * as admin from './admin.js'
import { changePin, requireAdmin } from './admin-ui.js'
import { mergeData } from './backup.js'
import { lastBackupText, startExport, startImport } from './backup-ui.js'
import { exitApp, isNativeApp, kiosk, onBackButton } from './native.js'
import { openBenchmark } from './benchmark-ui.js'
import { $, escapeHtml, formatDateTime, toast } from './ui.js'

const MODELS_URL = './assets/lib/face-api/models'
const SETTINGS_KEY = 'rf.settings.v1'
const LEGACY_PEOPLE_KEY = 'rf.people.v1'
const LEGACY_RECORDS_KEY = 'rf.attendance.v1'
const SAMPLES_PER_PERSON = 5
const CAPTURE_INTERVAL_MS = 300
const CAPTURE_MAX_ATTEMPTS = 40
// Quadros seguidos em que a mesma pessoa precisa ser reconhecida antes de iniciar o registro
const STABLE_FRAMES = 3
const PAUSE_AFTER_SUCCESS_MS = 2500
const PAUSE_AFTER_FAILURE_MS = 3000
const ALREADY_REGISTERED_NOTICE_MS = 8000
const CODE_LENGTH = 6
const CODE_MAX_ATTEMPTS = 3
const CODE_LOCKOUT_MS = 30000
const RETENTION_CHECK_MS = 60 * 60 * 1000

// Só o necessário para identificar e verificar a prova de vida: nada de idade, gênero ou expressão
const MODELS = [
    ['tinyFaceDetector', 'detector de rostos'],
    ['faceLandmark68Net', 'pontos do rosto'],
    ['faceRecognitionNet', 'modelo de reconhecimento'],
]

const el = {
    cam: $('cam'),
    overlay: $('overlay'),
    stage: $('stage'),
    todayCount: $('today-count'),
    btnMode: $('btn-mode'),
    btnCode: $('btn-code'),
    toolbar: $('toolbar'),
    btnAdd: $('btn-add'),
    btnPeople: $('btn-people'),
    btnHistory: $('btn-history'),
    btnSwitch: $('btn-switch'),
    btnSettings: $('btn-settings'),
    loader: $('loader'),
    loaderText: $('loader-text'),
    loaderBar: $('loader-bar'),
    error: $('error'),
    errorTitle: $('error-title'),
    errorText: $('error-text'),
    btnRetry: $('btn-retry'),
    capture: $('capture'),
    captureText: $('capture-text'),
    captureBar: $('capture-bar'),
    btnCaptureCancel: $('btn-capture-cancel'),
    verify: $('verify'),
    verifyName: $('verify-name'),
    verifyText: $('verify-text'),
    verifyHint: $('verify-hint'),
    verifySteps: $('verify-steps'),
    btnVerifyCancel: $('btn-verify-cancel'),
    success: $('success'),
    successName: $('success-name'),
    successTime: $('success-time'),
    dlgCode: $('dlg-code'),
    codeDisplay: $('code-display'),
    keypad: $('keypad'),
    codeError: $('code-error'),
    btnCodeOk: $('btn-code-ok'),
    dlgPerson: $('dlg-person'),
    formPerson: $('form-person'),
    personFormTitle: $('person-form-title'),
    inputName: $('input-name'),
    inputCategory: $('input-category'),
    inputMinor: $('input-minor'),
    guardianFields: $('guardian-fields'),
    inputGuardian: $('input-guardian'),
    inputRelation: $('input-relation'),
    inputBasis: $('input-basis'),
    inputInformed: $('input-informed'),
    informedLabel: $('informed-label'),
    personError: $('person-error'),
    btnPersonSave: $('btn-person-save'),
    btnPersonCapture: $('btn-person-capture'),
    dlgPeople: $('dlg-people'),
    btnPeopleNew: $('btn-people-new'),
    peopleSearch: $('people-search'),
    peopleSummary: $('people-summary'),
    peopleList: $('people-list'),
    peopleEmpty: $('people-empty'),
    dlgPersonDetail: $('dlg-person-detail'),
    personDetail: $('person-detail'),
    btnDetailEdit: $('btn-detail-edit'),
    btnDetailCapture: $('btn-detail-capture'),
    btnDetailRevoke: $('btn-detail-revoke'),
    btnDetailInactivate: $('btn-detail-inactivate'),
    btnDetailReactivate: $('btn-detail-reactivate'),
    btnDetailDelete: $('btn-detail-delete'),
    dlgHistory: $('dlg-history'),
    historyNotice: $('history-notice'),
    historyFrom: $('history-from'),
    historyTo: $('history-to'),
    historySummary: $('history-summary'),
    qualityBody: $('quality-body'),
    historyList: $('history-list'),
    btnManual: $('btn-manual'),
    btnExport: $('btn-export'),
    dlgManual: $('dlg-manual'),
    formManual: $('form-manual'),
    manualPerson: $('manual-person'),
    manualSearch: $('manual-search'),
    manualPersonSelect: $('manual-person-select'),
    manualVisitor: $('manual-visitor'),
    visitorName: $('visitor-name'),
    visitorDocument: $('visitor-document'),
    visitorPurpose: $('visitor-purpose'),
    manualReason: $('manual-reason'),
    manualNote: $('manual-note'),
    manualError: $('manual-error'),
    dlgSettings: $('dlg-settings'),
    optMode: $('opt-mode'),
    optLiveness: $('opt-liveness'),
    optCooldown: $('opt-cooldown'),
    optRetention: $('opt-retention'),
    optLandmarks: $('opt-landmarks'),
    btnAudit: $('btn-audit'),
    btnBench: $('btn-bench'),
    dlgBench: $('dlg-bench'),
    dlgAudit: $('dlg-audit'),
    auditFrom: $('audit-from'),
    auditTo: $('audit-to'),
    auditSummary: $('audit-summary'),
    auditList: $('audit-list'),
    btnAuditExport: $('btn-audit-export'),
    dlgPrivacy: $('dlg-privacy'),
    dlgRecovery: $('dlg-recovery'),
    dlgBackup: $('dlg-backup'),
    btnLock: $('btn-lock'),
    rowKiosk: $('row-kiosk'),
    optKiosk: $('opt-kiosk'),
    btnChangePin: $('btn-change-pin'),
    btnLockNow: $('btn-lock-now'),
    backupStatus: $('backup-status'),
    btnBackup: $('btn-backup'),
    btnRestore: $('btn-restore'),
}
const ctx = el.overlay.getContext('2d')

// Janelas que só o administrador pode ver; fecham sozinhas quando a sessão expira
const ADMIN_DIALOGS = ['dlgPerson', 'dlgPeople', 'dlgPersonDetail', 'dlgHistory', 'dlgManual', 'dlgSettings', 'dlgAudit', 'dlgBackup', 'dlgBench']

const state = {
    facingMode: 'user',
    stream: null,
    dataLoaded: false,
    modelsLoaded: false,
    ready: false,
    running: false,
    capturing: false,
    captureCancelled: false,
    settings: { landmarks: false, liveness: true, cooldown: 'day', kiosk: false, mode: 'entrada', retentionDays: 365 },
    verify: null,
    candidate: null,
    pauseUntil: 0,
    noticeAt: {},
    code: '',
    codeAttempts: 0,
    codeLockedUntil: 0,
    personForm: null,
    detailId: null,
}

// ---------- Interface ----------

let audio = null
const beep = (frequencies, duration = 0.12) => {
    try {
        audio = audio || new AudioContext()
        frequencies.forEach((frequency, i) => {
            const oscillator = audio.createOscillator()
            const gain = audio.createGain()
            const start = audio.currentTime + i * duration
            oscillator.frequency.value = frequency
            gain.gain.setValueAtTime(0.15, start)
            gain.gain.exponentialRampToValueAtTime(0.001, start + duration)
            oscillator.connect(gain).connect(audio.destination)
            oscillator.start(start)
            oscillator.stop(start + duration)
        })
    } catch {
        // Som é opcional
    }
}

const vibrate = pattern => {
    try {
        if (navigator.vibrate) navigator.vibrate(pattern)
    } catch {
        // Vibração é opcional
    }
}

const updateTodayCount = () => {
    const mode = state.settings.mode
    el.todayCount.textContent = `${mode === 'entrada' ? 'Entradas' : 'Saídas'} hoje: ${countToday(mode)}`
    el.btnMode.textContent = `● ${TYPES[mode]}`
    el.btnMode.className = `chip chip-mode ${mode}`
}

const setLoader = (text, progress) => {
    el.loaderText.textContent = text
    el.loaderBar.style.width = `${Math.round(progress * 100)}%`
}

const isBusy = () => state.capturing || !!state.verify

const refreshToolbar = () => {
    const hidden = !state.ready || isBusy() || !el.loader.hidden || !el.error.hidden
    el.toolbar.hidden = hidden
    el.btnCode.hidden = hidden
}

const showScreen = name => {
    el.loader.hidden = name !== 'loader'
    el.error.hidden = name !== 'error'
    refreshToolbar()
}

const describeError = error => {
    const name = error && error.name
    if (error && error.isStorageError) {
        return ['Armazenamento seguro indisponível', 'Não foi possível abrir os dados protegidos deste aparelho. Reinicie o aplicativo; se o problema continuar, restaure um backup.']
    }
    if (!window.isSecureContext) {
        return ['Conexão não segura', 'A câmera só funciona em HTTPS ou no aplicativo instalado.']
    }
    if (name === 'NotAllowedError' || name === 'SecurityError') {
        return ['Permissão da câmera negada', 'Libere o acesso à câmera nas configurações do aparelho (Apps → Controle de Acesso → Permissões) e tente novamente.']
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        return ['Câmera não encontrada', 'Nenhuma câmera disponível foi encontrada neste aparelho.']
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
        return ['Câmera em uso', 'Outro aplicativo pode estar usando a câmera. Feche-o e tente novamente.']
    }
    if (error && error.isModelError) {
        return ['Falha ao carregar os modelos', 'Não foi possível carregar os arquivos de inteligência artificial. Reinstale o aplicativo ou tente novamente.']
    }
    return ['Algo deu errado', (error && error.message) || String(error)]
}

const showError = error => {
    console.error(error)
    state.running = false
    cancelVerification()
    const [title, text] = describeError(error)
    el.errorTitle.textContent = title
    el.errorText.textContent = text
    showScreen('error')
}

const initials = name => escapeHtml(name.charAt(0).toUpperCase())

// ---------- Dados ----------

const saveSettings = () => storage.write(SETTINGS_KEY, state.settings)

// Dados da versão anterior ficavam sem criptografia: são migrados e apagados do armazenamento antigo
const loadData = async () => {
    setLoader('Abrindo dados protegidos...', 0)
    await initSecureStore()
    await loadAudit()
    const legacyPeople = storage.read(LEGACY_PEOPLE_KEY, null)
    const legacyRecords = storage.read(LEGACY_RECORDS_KEY, null)
    const peopleOk = await loadPeople(legacyPeople)
    const recordsOk = await loadRecords(legacyRecords)
    try {
        if (legacyPeople && peopleOk) localStorage.removeItem(LEGACY_PEOPLE_KEY)
        if (legacyRecords && recordsOk) localStorage.removeItem(LEGACY_RECORDS_KEY)
    } catch {
        // Será tentado de novo na próxima abertura
    }
}

const applyRetention = async () => {
    const days = Number(state.settings.retentionDays) || 365
    const removed = await purgeOlderThan(days)
    const removedAudit = await purgeAuditOlderThan(days)
    if (removed || removedAudit) {
        logEvent('prazo_guarda', `${removed} registros de acesso e ${removedAudit} atividades com mais de ${days} dias`)
    }
}

// ---------- Modelos e câmera ----------

const loadModels = async () => {
    for (let i = 0; i < MODELS.length; i++) {
        const [net, label] = MODELS[i]
        setLoader(`Carregando ${label}...`, (i + 1) / (MODELS.length + 1))
        try {
            await faceapi.nets[net].loadFromUri(MODELS_URL)
        } catch (error) {
            error.isModelError = true
            throw error
        }
    }
    setLoader('Abrindo câmera...', 1)
}

const stopCamera = () => {
    if (state.stream) {
        state.stream.getTracks().forEach(track => track.stop())
        state.stream = null
    }
}

const startCamera = async () => {
    stopCamera()
    state.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
            facingMode: { ideal: state.facingMode },
            width: { ideal: 640 },
            height: { ideal: 480 },
        },
    })
    el.cam.srcObject = state.stream
    el.cam.classList.toggle('mirrored', state.facingMode === 'user')
    await el.cam.play()
}

const updateSwitchButton = async () => {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        el.btnSwitch.disabled = devices.filter(d => d.kind === 'videoinput').length < 2
    } catch {
        el.btnSwitch.disabled = false
    }
}

// ---------- Detecção e desenho ----------

const detectorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })

const detectFaces = () => faceapi
    .detectAllFaces(el.cam, detectorOptions)
    .withFaceLandmarks()
    .withFaceDescriptors()

// O vídeo é exibido com object-fit: cover; estas funções convertem coordenadas
// do vídeo para coordenadas da tela, incluindo o espelhamento da câmera frontal
const getViewport = () => {
    const dpr = window.devicePixelRatio || 1
    const width = el.stage.clientWidth
    const height = el.stage.clientHeight
    if (el.overlay.width !== Math.round(width * dpr) || el.overlay.height !== Math.round(height * dpr)) {
        el.overlay.width = Math.round(width * dpr)
        el.overlay.height = Math.round(height * dpr)
    }
    const videoWidth = el.cam.videoWidth
    const videoHeight = el.cam.videoHeight
    const scale = Math.max(width / videoWidth, height / videoHeight)
    return {
        dpr, width, height, scale, videoWidth,
        offsetX: (width - videoWidth * scale) / 2,
        offsetY: (height - videoHeight * scale) / 2,
        mirrored: state.facingMode === 'user',
    }
}

const mapX = (x, v) => v.offsetX + (v.mirrored ? v.videoWidth - x : x) * v.scale
const mapY = (y, v) => v.offsetY + y * v.scale

const mapBox = (box, v) => {
    const x1 = mapX(box.x, v)
    const x2 = mapX(box.x + box.width, v)
    return { x: Math.min(x1, x2), y: mapY(box.y, v), width: Math.abs(x2 - x1), height: box.height * v.scale }
}

const roundRect = (x, y, width, height, radius) => {
    ctx.beginPath()
    if (ctx.roundRect) {
        ctx.roundRect(x, y, width, height, radius)
    } else {
        ctx.rect(x, y, width, height)
    }
}

const drawPill = (text, x, y, background, color, v) => {
    ctx.font = '600 14px system-ui, sans-serif'
    const padX = 10
    const height = 26
    const width = ctx.measureText(text).width + padX * 2
    const left = Math.min(Math.max(x, 4), v.width - width - 4)
    const top = Math.min(Math.max(y - height - 6, 4), v.height - height - 4)
    ctx.fillStyle = background
    roundRect(left, top, width, height, 8)
    ctx.fill()
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    ctx.fillText(text, left + padX, top + height / 2 + 1)
}

const clearOverlay = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, el.overlay.width, el.overlay.height)
}

const drawResults = faces => {
    const v = getViewport()
    clearOverlay()
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0)

    faces.forEach(({ result, match }) => {
        const box = mapBox(result.detection.box, v)
        const verifying = state.verify && match && match.person.id === state.verify.person.id
        const color = verifying ? '#00c8ff' : match ? '#22c55e' : '#f59e0b'

        ctx.lineWidth = 3
        ctx.strokeStyle = color
        roundRect(box.x, box.y, box.width, box.height, 12)
        ctx.stroke()

        if (state.settings.landmarks) {
            ctx.fillStyle = 'rgba(255, 255, 255, .85)'
            result.landmarks.positions.forEach(p => {
                ctx.fillRect(mapX(p.x, v) - 1.5, mapY(p.y, v) - 1.5, 3, 3)
            })
        }

        const title = match ? `${match.person.name} · ${match.similarity}%` : 'Não identificado'
        drawPill(title, box.x, box.y, color, '#0b0d10', v)
    })
}

// ---------- Registro no totem ----------

const renderVerify = () => {
    const session = state.verify
    el.verifyName.textContent = `Confirmando ${TYPES[state.settings.mode].toLowerCase()} de ${session.person.name}`
    el.verifyText.textContent = liveness.currentStep(session).text
    el.verifySteps.innerHTML = session.steps.map((_, i) => {
        const cls = i < session.index ? 'done' : i === session.index ? 'current' : ''
        return `<span class="${cls}"></span>`
    }).join('')
}

const startVerification = person => {
    state.verify = liveness.createSession(person)
    el.verifyHint.textContent = ''
    renderVerify()
    el.verify.hidden = false
    refreshToolbar()
    beep([660])
}

function cancelVerification () {
    state.verify = null
    el.verify.hidden = true
    refreshToolbar()
}

const failVerification = (message, person) => {
    cancelVerification()
    logEvent('prova_vida_falhou', `${person.name}: ${message}`)
    state.pauseUntil = Date.now() + PAUSE_AFTER_FAILURE_MS
    beep([220], 0.3)
    vibrate([80, 60, 80])
    toast(`${message} Se preferir, use o código de acesso.`, 4000)
}

const completeAccess = async (person, method, verified = false) => {
    cancelVerification()
    const type = state.settings.mode
    state.pauseUntil = Date.now() + PAUSE_AFTER_SUCCESS_MS
    const { record, saved } = await addRecord({ person, type, method, liveness: verified, by: 'Totem' })
    updateTodayCount()
    beep([880, 1320])
    vibrate(120)

    el.successName.textContent = person.name
    el.successTime.textContent = `${TYPES[type]} registrada às ${formatTime(new Date(record.at))}`
    el.success.hidden = false
    setTimeout(() => { el.success.hidden = true }, PAUSE_AFTER_SUCCESS_MS)
    if (!saved) toast('Aviso: não foi possível salvar no aparelho. Libere espaço.', 5000)
}

const alreadyRegisteredText = (person, last) =>
    `${person.name}: ${TYPES[last.type].toLowerCase()} já registrada às ${formatTime(new Date(last.at))}`

const handleVerification = faces => {
    const session = state.verify
    if (liveness.isExpired(session)) {
        failVerification('Tempo esgotado.', session.person)
        return
    }
    if (faces.length !== 1) {
        el.verifyHint.textContent = faces.length ? 'Apenas uma pessoa por vez' : 'Rosto não encontrado'
        return
    }
    el.verifyHint.textContent = ''
    const { result, match } = faces[0]
    const status = liveness.advance(session, result, match && match.person.id)
    if (status === 'mismatch') {
        failVerification('Pessoa diferente detectada.', session.person)
    } else if (status === 'next') {
        beep([990], 0.08)
        renderVerify()
    } else if (status === 'done') {
        completeAccess(session.person, 'facial', true)
    }
}

const anyDialogOpen = () => !!document.querySelector('dialog[open]')

const handleRecognition = faces => {
    const now = Date.now()
    if (state.capturing || anyDialogOpen() || now < state.pauseUntil
        || faces.length !== 1 || !faces[0].match) {
        state.candidate = null
        return
    }

    const { person } = faces[0].match
    if (state.candidate && state.candidate.id === person.id) {
        state.candidate.count++
    } else {
        state.candidate = { id: person.id, count: 1 }
    }
    if (state.candidate.count < STABLE_FRAMES) return
    state.candidate = null

    const last = blockingRecord(person.id, state.settings.mode, state.settings.cooldown)
    if (last) {
        if (now - (state.noticeAt[person.id] || 0) > ALREADY_REGISTERED_NOTICE_MS) {
            state.noticeAt[person.id] = now
            toast(alreadyRegisteredText(person, last))
        }
        return
    }

    if (state.settings.liveness) {
        startVerification(person)
    } else {
        completeAccess(person, 'facial', false)
    }
}

// Processa um quadro por vez: o próximo só começa quando o anterior termina
const loop = async () => {
    if (!state.running) return
    if (!state.capturing && el.cam.readyState >= 2 && el.cam.videoWidth) {
        try {
            const results = await detectFaces()
            const faces = results.map(result => ({ result, match: identify(result.descriptor) }))
            drawResults(faces)
            if (state.verify) {
                handleVerification(faces)
            } else {
                handleRecognition(faces)
            }
        } catch (error) {
            console.error(error)
        }
    }
    requestAnimationFrame(loop)
}

const startLoop = () => {
    if (state.running) return
    state.running = true
    requestAnimationFrame(loop)
}

// ---------- Código de acesso (alternativa à biometria) ----------

const renderCode = () => {
    el.codeDisplay.textContent = state.code.padEnd(CODE_LENGTH, '_')
    el.btnCodeOk.disabled = state.code.length !== CODE_LENGTH
}

const openCodeDialog = () => {
    if (isBusy()) return
    state.code = ''
    el.codeError.textContent = ''
    renderCode()
    el.dlgCode.showModal()
}

const submitCode = async () => {
    const now = Date.now()
    if (now < state.codeLockedUntil) {
        el.codeError.textContent = `Muitas tentativas. Aguarde ${Math.ceil((state.codeLockedUntil - now) / 1000)} segundos.`
        return
    }
    const person = findByCode(state.code)
    if (!person) {
        state.codeAttempts++
        logEvent('codigo_invalido')
        if (state.codeAttempts >= CODE_MAX_ATTEMPTS) {
            state.codeAttempts = 0
            state.codeLockedUntil = now + CODE_LOCKOUT_MS
        }
        state.code = ''
        renderCode()
        el.codeError.textContent = 'Código não encontrado. Confira e tente de novo.'
        beep([220], 0.3)
        return
    }
    state.codeAttempts = 0
    const last = blockingRecord(person.id, state.settings.mode, state.settings.cooldown)
    if (last) {
        el.codeError.textContent = alreadyRegisteredText(person, last)
        return
    }
    el.dlgCode.close()
    await completeAccess(person, 'codigo')
}

el.btnCode.addEventListener('click', openCodeDialog)

el.keypad.addEventListener('click', event => {
    const key = event.target.closest('button') && event.target.closest('button').dataset.key
    if (!key) return
    el.codeError.textContent = ''
    if (key === 'back') state.code = state.code.slice(0, -1)
    else if (key === 'clear') state.code = ''
    else if (state.code.length < CODE_LENGTH) state.code += key
    renderCode()
})

el.btnCodeOk.addEventListener('click', submitCode)

// ---------- Captura de biometria ----------

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const captureSamples = async () => {
    const samples = []
    const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.6 })
    for (let attempt = 0; attempt < CAPTURE_MAX_ATTEMPTS && samples.length < SAMPLES_PER_PERSON; attempt++) {
        if (state.captureCancelled) return null
        const results = await faceapi.detectAllFaces(el.cam, options).withFaceLandmarks().withFaceDescriptors()
        if (results.length === 1) {
            // 5 casas decimais bastam para o reconhecimento e reduzem pela metade o espaço ocupado
            samples.push(Array.from(results[0].descriptor, value => Math.round(value * 1e5) / 1e5))
            el.captureText.textContent = `Capturando ${samples.length} de ${SAMPLES_PER_PERSON}...`
            el.captureBar.style.width = `${(samples.length / SAMPLES_PER_PERSON) * 100}%`
        } else {
            el.captureText.textContent = results.length ? 'Deixe apenas um rosto visível' : 'Centralize o rosto na moldura'
        }
        drawResults(results.map(result => ({ result, match: null })))
        await wait(CAPTURE_INTERVAL_MS)
    }
    return samples.length === SAMPLES_PER_PERSON ? samples : []
}

const captureBiometrics = async person => {
    if (!person.legal) {
        toast('Defina a base legal no cadastro antes de capturar a biometria.', 4000)
        return
    }
    ADMIN_DIALOGS.forEach(key => { if (el[key].open) el[key].close() })
    cancelVerification()
    state.capturing = true
    state.captureCancelled = false
    el.capture.hidden = false
    refreshToolbar()
    el.captureText.textContent = `Olhe para a câmera, ${person.name.split(' ')[0]}`
    el.captureBar.style.width = '0'

    try {
        const samples = await captureSamples()
        if (samples === null) return
        if (!samples.length) {
            toast('Não foi possível capturar o rosto. Melhore a iluminação e tente novamente. O código de acesso já funciona.', 5000)
            return
        }
        // Evita cadastrar o mesmo rosto em duas pessoas diferentes
        const sameFace = identify(new Float32Array(samples[0]))
        if (sameFace && sameFace.person.id !== person.id) {
            toast(`Este rosto já está cadastrado como ${sameFace.person.name}.`, 4500)
            return
        }
        if (!(await setBiometrics(person.id, samples))) {
            toast('Aviso: não foi possível salvar no aparelho.', 4000)
            return
        }
        logEvent('biometria_capturada', person.name)
        beep([880, 1320])
        toast(`Biometria de ${person.name} cadastrada`)
    } catch (error) {
        console.error(error)
        toast('Erro durante a captura. Tente novamente.')
    } finally {
        state.capturing = false
        // Evita registrar o acesso de quem acabou de ser cadastrado no mesmo instante
        state.pauseUntil = Date.now() + PAUSE_AFTER_SUCCESS_MS
        el.capture.hidden = true
        refreshToolbar()
    }
}

// ---------- Cadastro de pessoas ----------

const fillSelect = (select, options) => {
    select.innerHTML = Object.entries(options)
        .map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`)
        .join('')
}

fillSelect(el.inputCategory, CATEGORIES)
fillSelect(el.inputBasis, { '': 'Sem biometria (somente código de acesso)', ...LEGAL_BASES })

const updatePersonForm = () => {
    const minor = el.inputMinor.checked
    const basis = el.inputBasis.value
    el.guardianFields.hidden = !minor
    el.inputInformed.closest('label').hidden = !basis
    el.btnPersonCapture.hidden = !basis
    el.btnPersonSave.textContent = basis ? 'Salvar sem capturar' : 'Salvar'
    const who = minor ? 'O responsável legal' : 'O titular'
    el.informedLabel.textContent = basis === 'consentimento'
        ? `${who} recebeu as informações sobre o tratamento e autorizou por escrito o uso da biometria facial (termo assinado e arquivado).`
        : `${who} foi informado de forma clara sobre o uso da biometria facial, sua finalidade e o direito de usar o código de acesso no lugar dela.`
}

const openPersonForm = person => {
    state.personForm = { id: person ? person.id : null }
    el.personFormTitle.textContent = person ? 'Editar cadastro' : 'Cadastrar pessoa'
    el.inputName.value = person ? person.name : ''
    el.inputCategory.value = person ? person.category : 'aluno'
    el.inputMinor.checked = person ? person.minor : false
    el.inputGuardian.value = person && person.guardian ? person.guardian.name : ''
    el.inputRelation.value = person && person.guardian ? person.guardian.relation : ''
    el.inputBasis.value = person && person.legal ? person.legal.basis : ''
    el.inputInformed.checked = !!(person && person.legal)
    el.personError.textContent = ''
    updatePersonForm()
    el.dlgPerson.returnValue = ''
    el.dlgPerson.showModal()
}

el.inputMinor.addEventListener('change', updatePersonForm)
el.inputBasis.addEventListener('change', () => {
    el.inputInformed.checked = false
    updatePersonForm()
})

const validatePersonForm = () => {
    if (!el.inputName.value.trim()) return 'Informe o nome.'
    if (el.inputMinor.checked && (!el.inputGuardian.value.trim() || !el.inputRelation.value.trim())) {
        return 'Para menores de idade, informe o responsável legal e o parentesco.'
    }
    if (el.inputBasis.value && !el.inputInformed.checked) {
        return 'Confirme que o titular ou responsável foi informado (e autorizou, se a base for consentimento).'
    }
    return ''
}

const savePersonForm = async () => {
    const existing = state.personForm.id ? getPerson(state.personForm.id) : null
    const basis = el.inputBasis.value
    const minor = el.inputMinor.checked
    const sameBasis = existing && existing.legal && existing.legal.basis === basis
    const data = {
        name: el.inputName.value.trim(),
        category: el.inputCategory.value,
        minor,
        guardian: minor ? { name: el.inputGuardian.value.trim(), relation: el.inputRelation.value.trim() } : null,
        legal: basis
            ? (sameBasis ? existing.legal : { basis, informedAt: new Date().toISOString(), termVersion: TERM_VERSION })
            : null,
    }

    if (!existing) {
        const { person, saved } = await createPerson(data)
        if (!saved) throw new Error('Não foi possível salvar no aparelho.')
        logEvent('pessoa_cadastrada', `${person.name} (${CATEGORIES[person.category]}, ${basis ? 'com base legal para biometria' : 'sem biometria'})`)
        return person
    }

    // Sem base legal não pode haver biometria guardada
    if (!basis && hasBiometrics(existing)) {
        if (!confirm('Sem base legal, a biometria desta pessoa será apagada. Continuar?')) return null
        await revokeBiometrics(existing.id)
        logEvent('biometria_revogada', `${existing.name}: base legal removida`)
    }
    if (!(await updatePerson(existing.id, data))) throw new Error('Não foi possível salvar no aparelho.')
    logEvent('pessoa_editada', data.name)
    return getPerson(existing.id)
}

el.formPerson.addEventListener('submit', async event => {
    event.preventDefault()
    const action = event.submitter && event.submitter.value
    if (action === 'cancel') {
        el.dlgPerson.close()
        return
    }
    const invalid = validatePersonForm()
    if (invalid) {
        el.personError.textContent = invalid
        return
    }
    try {
        const person = await savePersonForm()
        if (!person) return
        el.dlgPerson.close()
        renderPeople()
        if (el.dlgPersonDetail.open) renderDetail()
        if (action === 'capture') {
            captureBiometrics(person)
        } else {
            toast(`${person.name} salvo(a). Código de acesso: ${person.code}`, 5000)
        }
    } catch (error) {
        console.error(error)
        el.personError.textContent = error.message || 'Erro ao salvar.'
    }
})

// ---------- Lista e detalhes de pessoas ----------

const matchesSearch = (person, term) => !term
    || person.name.toLowerCase().includes(term)
    || (person.code && person.code.includes(term))

const personBadges = person => [
    person.status === 'inativo' ? '<span class="badge off">Desligado(a)</span>' : '',
    hasBiometrics(person) ? '<span class="badge ok">Biometria</span>' : '<span class="badge">Só código</span>',
    person.minor ? '<span class="badge">Menor</span>' : '',
].join('')

const renderPeople = () => {
    const term = el.peopleSearch.value.trim().toLowerCase()
    const people = allPeople()
        .filter(person => matchesSearch(person, term))
        .sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'pt-BR') : a.status === 'ativo' ? -1 : 1))
    const active = allPeople().filter(p => p.status === 'ativo')
    el.peopleSummary.textContent = `${active.length} ativos · ${active.filter(hasBiometrics).length} com biometria · ${active.filter(p => !hasBiometrics(p)).length} só com código`
    el.peopleEmpty.hidden = people.length > 0
    el.peopleList.innerHTML = people.map(person => `
        <li class="clickable" data-id="${person.id}">
            <span class="avatar">${initials(person.name)}</span>
            <span class="person">
                <strong>${escapeHtml(person.name)}</strong>
                <small>${CATEGORIES[person.category]} · código ${person.code}</small>
                ${personBadges(person)}
            </span>
        </li>
    `).join('')
}

const biometricsText = person => {
    if (hasBiometrics(person)) return `Cadastrada em ${formatDateTime(person.biometricsAt)}`
    if (person.revokedAt) return `Apagada em ${formatDateTime(person.revokedAt)} (autorização revogada)`
    if (person.inactivatedAt) return `Apagada em ${formatDateTime(person.inactivatedAt)} (desligamento)`
    return 'Não cadastrada'
}

const renderDetail = () => {
    const person = getPerson(state.detailId)
    if (!person) {
        el.dlgPersonDetail.close()
        return
    }
    const rows = [
        ['Categoria', CATEGORIES[person.category]],
        ['Situação', person.status === 'ativo' ? 'Ativo(a)' : `Desligado(a) em ${formatDateTime(person.inactivatedAt)}`],
        ['Código de acesso', person.status === 'ativo' ? `<span class="access-code">${person.code}</span>` : 'Desativado'],
        ['Biometria', escapeHtml(biometricsText(person))],
        ['Base legal', person.legal ? escapeHtml(LEGAL_BASES[person.legal.basis]) : 'Nenhuma (somente código)'],
        ['Informado em', person.legal ? formatDateTime(person.legal.informedAt) : '-'],
    ]
    if (person.minor && person.guardian) {
        rows.push(['Responsável', `${escapeHtml(person.guardian.name)} (${escapeHtml(person.guardian.relation)})`])
    }
    rows.push(['Cadastrado em', formatDateTime(person.createdAt)])

    el.personDetail.innerHTML = `
        <h2>${escapeHtml(person.name)}</h2>
        <div>${personBadges(person)}</div>
        <dl class="detail-grid">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    `
    const active = person.status === 'ativo'
    el.btnDetailEdit.hidden = !active
    el.btnDetailCapture.hidden = !active || !person.legal
    el.btnDetailCapture.textContent = hasBiometrics(person) ? 'Atualizar biometria' : 'Capturar biometria'
    el.btnDetailRevoke.hidden = !hasBiometrics(person)
    el.btnDetailInactivate.hidden = !active
    el.btnDetailReactivate.hidden = active
}

const openDetail = id => {
    state.detailId = id
    renderDetail()
    if (!el.dlgPersonDetail.open) el.dlgPersonDetail.showModal()
}

const detailPerson = () => getPerson(state.detailId)

const afterPersonChange = () => {
    renderPeople()
    renderDetail()
}

el.peopleList.addEventListener('click', event => {
    const item = event.target.closest('li[data-id]')
    if (item) openDetail(item.dataset.id)
})

el.peopleSearch.addEventListener('input', renderPeople)
el.btnPeopleNew.addEventListener('click', () => openPersonForm(null))
el.btnDetailEdit.addEventListener('click', () => openPersonForm(detailPerson()))
el.btnDetailCapture.addEventListener('click', () => captureBiometrics(detailPerson()))

el.btnDetailRevoke.addEventListener('click', async () => {
    const person = detailPerson()
    if (!confirm(`Revogar a autorização de ${person.name}?\n\nA biometria será apagada agora. A pessoa continua usando o código de acesso.`)) return
    await revokeBiometrics(person.id)
    logEvent('biometria_revogada', person.name)
    toast('Autorização revogada e biometria apagada')
    afterPersonChange()
})

el.btnDetailInactivate.addEventListener('click', async () => {
    const person = detailPerson()
    if (!confirm(`Desligar ${person.name} da instituição?\n\nA biometria será apagada e o código de acesso desativado. O histórico de acesso é mantido até o fim do prazo de guarda.`)) return
    await inactivatePerson(person.id)
    logEvent('pessoa_inativada', person.name)
    afterPersonChange()
})

el.btnDetailReactivate.addEventListener('click', async () => {
    const person = detailPerson()
    await reactivatePerson(person.id)
    logEvent('pessoa_reativada', person.name)
    afterPersonChange()
})

el.btnDetailDelete.addEventListener('click', async () => {
    const person = detailPerson()
    if (!confirm(`Excluir o cadastro de ${person.name}?\n\nTodos os dados do cadastro, inclusive a biometria, serão apagados. O histórico de acesso é mantido até o fim do prazo de guarda.`)) return
    await deletePerson(person.id)
    logEvent('pessoa_excluida', person.name)
    el.dlgPersonDetail.close()
    renderPeople()
})

// ---------- Histórico, anulação e indicadores ----------

const readRange = (fromInput, toInput) => {
    let from = fromInput.value
    let to = toInput.value
    if (from && to && from > to) [from, to] = [to, from]
    return { from: from || to, to: to || from }
}

const percent = (part, total) => (total ? `${Math.round((part / total) * 100)}%` : '-')

const renderQuality = (list, from, to) => {
    const stats = qualityStats(list, id => hasBiometrics(getPerson(id)))
    const livenessFailures = countAction(auditBetween(from, to), 'prova_vida_falhou')
    const invalidCodes = countAction(auditBetween(from, to), 'codigo_invalido')
    el.qualityBody.innerHTML = `
        <dl>
            <dt>Registros por reconhecimento facial</dt><dd>${stats.facial}</dd>
            <dt>Anulados: possível identificação errada</dt><dd>${stats.facialAnnulled} (${percent(stats.facialAnnulled, stats.facial)})</dd>
            <dt>Por código ou manual, de quem tem biometria: possível falha em reconhecer</dt><dd>${stats.alternativeWithBiometrics}</dd>
            <dt>Provas de vida não concluídas</dt><dd>${livenessFailures}</dd>
            <dt>Códigos inválidos digitados</dt><dd>${invalidCodes}</dd>
        </dl>
        <p class="muted small">Acompanhe estes números ao longo do tempo e por grupo de pessoas (turmas, faixas etárias, características físicas) para identificar falhas e vieses do reconhecimento.</p>
    `
}

const renderHistory = () => {
    const { from, to } = readRange(el.historyFrom, el.historyTo)
    const list = from ? recordsBetween(from, to) : []
    const valid = list.filter(r => !r.annulled)
    const people = new Set(valid.map(r => r.personId || `v:${r.name}`)).size
    const entries = valid.filter(r => r.type === 'entrada').length
    el.historySummary.textContent = list.length
        ? `${valid.length} válidos (${entries} entradas, ${valid.length - entries} saídas) · ${people} pessoas · ${list.length - valid.length} anulados`
        : 'Nenhum registro neste período.'
    el.btnExport.disabled = list.length === 0
    renderQuality(list, from, to)

    let currentDay = null
    let html = ''
    list.forEach(record => {
        const at = new Date(record.at)
        const day = dateKey(at)
        if (day !== currentDay) {
            if (currentDay) html += '</ul>'
            html += `<p class="day">${formatDate(day)}</p><ul class="list">`
            currentDay = day
        }
        const details = [CATEGORY_LABELS[record.category], METHODS[record.method]]
        if (record.method === 'facial') details.push(record.liveness ? 'com prova de vida' : 'sem prova de vida')
        if (record.note) details.push(record.note)
        const annulled = record.annulled ? `<small class="warn">Anulado: ${escapeHtml(record.annulled.reason)}</small>` : ''
        html += `
            <li class="${record.annulled ? 'annulled' : 'clickable'}" data-id="${record.id}">
                <span class="avatar">${initials(record.name)}</span>
                <span class="person">
                    <strong>${escapeHtml(record.name)}</strong>
                    <small>${escapeHtml(details.filter(Boolean).join(' · '))}</small>
                    ${annulled}
                </span>
                <span class="time"><span class="badge ${record.type === 'entrada' ? 'ok' : 'warn'}">${TYPES[record.type]}</span><br>${formatTime(at)}</span>
            </li>
        `
    })
    if (currentDay) html += '</ul>'
    el.historyList.innerHTML = html
}

el.historyList.addEventListener('click', async event => {
    const item = event.target.closest('li.clickable[data-id]')
    if (!item) return
    const record = getAllRecords().find(r => r.id === item.dataset.id)
    if (!record) return
    const reason = prompt(`Anular o registro de ${record.name} (${TYPES[record.type]} às ${formatTime(new Date(record.at))})?\n\nInforme o motivo (ex.: pessoa identificada errada, registro em duplicidade):`)
    if (reason === null) return
    if (reason.trim().length < 3) {
        alert('Informe um motivo para a anulação.')
        return
    }
    if (await annulRecord(record.id, reason.trim())) {
        logEvent('registro_anulado', `${record.name} · ${TYPES[record.type]} ${formatDateTime(record.at)} · ${reason.trim()}`)
        renderHistory()
        updateTodayCount()
    }
})

const exportHistory = async () => {
    const { from, to } = readRange(el.historyFrom, el.historyTo)
    const list = recordsBetween(from, to)
    if (!list.length) return
    const filename = from === to ? `acessos_${from}.csv` : `acessos_${from}_a_${to}.csv`
    el.btnExport.disabled = true
    try {
        await shareFile(filename, toCsv(list), 'text/csv;charset=utf-8')
        logEvent('historico_exportado', `${formatDate(from)} a ${formatDate(to)}: ${list.length} registros`)
    } catch (error) {
        console.error(error)
        alert('Não foi possível exportar a planilha.')
    } finally {
        el.btnExport.disabled = false
    }
}

// ---------- Registro manual ----------

const manualWho = () => el.formManual.elements['manual-who'].value

const renderManualPeople = () => {
    const term = el.manualSearch.value.trim().toLowerCase()
    const people = allPeople()
        .filter(p => p.status === 'ativo' && matchesSearch(p, term))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    el.manualPersonSelect.innerHTML = people
        .map(p => `<option value="${p.id}">${escapeHtml(p.name)} · ${CATEGORIES[p.category]} · ${p.code}</option>`)
        .join('')
    if (people.length === 1) el.manualPersonSelect.value = people[0].id
}

const updateManualForm = () => {
    const visitor = manualWho() === 'visitor'
    el.manualPerson.hidden = visitor
    el.manualVisitor.hidden = !visitor
    if (visitor) el.manualReason.value = 'Visitante'
    else if (el.manualReason.value === 'Visitante') el.manualReason.value = 'Não reconhecido pelo sistema'
}

const openManual = () => {
    el.formManual.reset()
    el.formManual.elements['manual-type'].value = state.settings.mode
    el.manualError.textContent = ''
    renderManualPeople()
    updateManualForm()
    el.dlgManual.showModal()
}

el.formManual.addEventListener('change', event => {
    if (event.target.name === 'manual-who') updateManualForm()
})
el.manualSearch.addEventListener('input', renderManualPeople)

el.formManual.addEventListener('submit', async event => {
    event.preventDefault()
    if (event.submitter && event.submitter.value === 'cancel') {
        el.dlgManual.close()
        return
    }
    const type = el.formManual.elements['manual-type'].value
    const note = [el.manualReason.value, el.manualNote.value.trim()].filter(Boolean).join(' — ')
    let result
    if (manualWho() === 'visitor') {
        const name = el.visitorName.value.trim()
        if (!name) {
            el.manualError.textContent = 'Informe o nome do visitante.'
            return
        }
        result = await addRecord({
            visitor: { name, document: el.visitorDocument.value.trim(), purpose: el.visitorPurpose.value.trim() },
            type, method: 'manual', by: 'Administrador', note,
        })
    } else {
        const person = getPerson(el.manualPersonSelect.value)
        if (!person) {
            el.manualError.textContent = 'Selecione a pessoa.'
            return
        }
        result = await addRecord({ person, type, method: 'manual', by: 'Administrador', note })
    }
    if (!result.saved) {
        el.manualError.textContent = 'Não foi possível salvar no aparelho.'
        return
    }
    logEvent('registro_manual', `${result.record.name} · ${TYPES[type]} · ${note}`)
    el.dlgManual.close()
    renderHistory()
    updateTodayCount()
    toast(`${TYPES[type]} de ${result.record.name} registrada`)
})

// ---------- Registro de atividades ----------

const renderAudit = () => {
    const { from, to } = readRange(el.auditFrom, el.auditTo)
    const list = from ? auditBetween(from, to) : []
    el.auditSummary.textContent = `${list.length} atividades no período`
    el.btnAuditExport.disabled = list.length === 0
    el.auditList.innerHTML = list.slice(0, 300).map(entry => `
        <li>
            <span class="time">${formatDate(dateKey(new Date(entry.at))).slice(0, 5)} ${formatTime(new Date(entry.at))}</span>
            <span class="person">
                <strong>${escapeHtml(ACTIONS[entry.action] || entry.action)}</strong>
                ${entry.detail ? `<small>${escapeHtml(entry.detail)}</small>` : ''}
            </span>
        </li>
    `).join('') + (list.length > 300 ? '<li><small class="muted">Mostrando as 300 mais recentes. Exporte para ver todas.</small></li>' : '')
}

const openAudit = () => {
    const today = new Date()
    el.auditTo.value = dateKey(today)
    el.auditFrom.value = dateKey(new Date(today.getTime() - 29 * 86400000))
    renderAudit()
    el.dlgAudit.showModal()
}

// ---------- Teste de precisão ----------

// O teste usa a mesma tela de captura do cadastro, com o reconhecimento ao vivo pausado
const benchmarkHost = {
    cam: el.cam,
    beginCapture: text => {
        cancelVerification()
        state.capturing = true
        state.captureCancelled = false
        el.capture.hidden = false
        el.captureText.textContent = text
        el.captureBar.style.width = '0'
        refreshToolbar()
    },
    progress: (text, fraction) => {
        admin.touch()
        el.captureText.textContent = text
        el.captureBar.style.width = `${Math.round(fraction * 100)}%`
    },
    isCancelled: () => state.captureCancelled,
    endCapture: () => {
        state.capturing = false
        state.pauseUntil = Date.now() + PAUSE_AFTER_SUCCESS_MS
        el.capture.hidden = true
        clearOverlay()
        refreshToolbar()
    },
    isAdmin: () => admin.isUnlocked(),
}

el.btnBench.addEventListener('click', () => {
    el.dlgSettings.close()
    openBenchmark(benchmarkHost)
})

el.auditFrom.addEventListener('change', renderAudit)
el.auditTo.addEventListener('change', renderAudit)
el.btnAudit.addEventListener('click', openAudit)

el.btnAuditExport.addEventListener('click', async () => {
    const { from, to } = readRange(el.auditFrom, el.auditTo)
    const list = auditBetween(from, to)
    try {
        await shareFile(`atividades_${from}_a_${to}.csv`, toAuditCsv(list), 'text/csv;charset=utf-8')
        logEvent('atividades_exportadas', `${formatDate(from)} a ${formatDate(to)}: ${list.length} atividades`)
    } catch (error) {
        console.error(error)
        alert('Não foi possível exportar.')
    }
})

// ---------- Ajustes ----------

fillSelect(el.optCooldown, COOLDOWNS)

const renderSettings = () => {
    el.optMode.value = state.settings.mode
    el.optCooldown.value = state.settings.cooldown
    el.optLiveness.checked = state.settings.liveness
    el.optRetention.value = String(state.settings.retentionDays)
    el.optLandmarks.checked = state.settings.landmarks
    el.rowKiosk.hidden = !kiosk.available()
    el.optKiosk.checked = state.settings.kiosk
    const backup = lastBackupText()
    el.backupStatus.textContent = backup.text
    el.backupStatus.classList.toggle('warn', backup.warn)
}

const SETTING_LABELS = {
    'opt-mode': () => `Modo do totem: ${TYPES[state.settings.mode]}`,
    'opt-liveness': () => `Prova de vida: ${state.settings.liveness ? 'ligada' : 'desligada'}`,
    'opt-cooldown': () => `Repetição: ${COOLDOWNS[state.settings.cooldown]}`,
    'opt-retention': () => `Prazo de guarda: ${state.settings.retentionDays} dias`,
    'opt-landmarks': () => `Pontos do rosto: ${state.settings.landmarks ? 'visíveis' : 'ocultos'}`,
    'opt-kiosk': () => `Modo totem: ${state.settings.kiosk ? 'ligado' : 'desligado'}`,
}

el.dlgSettings.addEventListener('change', event => {
    if (!SETTING_LABELS[event.target.id]) return
    state.settings.mode = el.optMode.value
    state.settings.liveness = el.optLiveness.checked
    state.settings.cooldown = el.optCooldown.value
    state.settings.retentionDays = Number(el.optRetention.value)
    state.settings.landmarks = el.optLandmarks.checked
    if (event.target === el.optKiosk) {
        state.settings.kiosk = el.optKiosk.checked
        applyKiosk(state.settings.kiosk)
    }
    saveSettings()
    logEvent(event.target === el.optMode ? 'modo_alterado' : 'ajustes_alterados', SETTING_LABELS[event.target.id]())
    if (event.target === el.optRetention) applyRetention()
    updateTodayCount()
})

// ---------- Modo totem ----------

const applyKiosk = async enabled => {
    try {
        const status = await (enabled ? kiosk.enable() : kiosk.disable())
        if (enabled && !status.pinned) {
            toast('Tela cheia ativada. Para travar o app na tela, confirme o pedido "Fixar app" do Android.', 5000)
        }
    } catch (error) {
        console.error(error)
    }
}

// ---------- Backup ----------

const backupData = () => {
    const { kiosk: _kiosk, ...settings } = state.settings
    return { people: allPeople(), records: getAllRecords(), audit: getAllAudit(), settings }
}

const applyBackup = async (content, mode) => {
    const current = { people: allPeople().slice(), records: getAllRecords(), audit: getAllAudit() }
    const next = mode === 'replace' ? content : mergeData(current, content)

    if (!(await replacePeople(next.people))) {
        throw new Error('Espaço insuficiente no aparelho para restaurar o backup.')
    }
    if (!(await replaceRecords(next.records))) {
        await replacePeople(current.people)
        throw new Error('Espaço insuficiente no aparelho para restaurar o histórico.')
    }
    await replaceAudit(next.audit)
    if (mode === 'replace' && content.settings) {
        const { kiosk: _kiosk, ...settings } = content.settings
        state.settings = { ...state.settings, ...settings }
        saveSettings()
    }
    updateTodayCount()
    return { people: next.people.length, records: next.records.length }
}

// ---------- Área do administrador ----------

const adminAction = action => async () => {
    if (isBusy()) return
    if (await requireAdmin()) {
        updateAdminChip()
        action()
    }
}

let wasUnlocked = false
const updateAdminChip = () => {
    const unlocked = admin.isUnlocked()
    el.btnLock.hidden = !unlocked
    if (wasUnlocked && !unlocked) {
        ADMIN_DIALOGS.forEach(key => { if (el[key].open) el[key].close() })
        toast('Área do administrador bloqueada')
    }
    wasUnlocked = unlocked
}

const lockAdmin = () => {
    admin.lock()
    updateAdminChip()
}

// Mexer nas janelas do administrador adia o bloqueio automático
document.addEventListener('pointerdown', event => {
    if (event.target.closest('dialog[open]')) admin.touch()
})
document.addEventListener('keydown', event => {
    if (event.target.closest && event.target.closest('dialog[open]')) admin.touch()
})
setInterval(updateAdminChip, 1000)

// Botão Voltar do Android: fecha janelas e cancela operações; no modo totem não sai do app
onBackButton(() => {
    const dialogs = [...document.querySelectorAll('dialog[open]')]
    const top = dialogs[dialogs.length - 1]
    if (top) {
        if (top !== el.dlgRecovery) top.close()
    } else if (state.capturing) {
        state.captureCancelled = true
    } else if (state.verify) {
        cancelVerification()
        state.pauseUntil = Date.now() + PAUSE_AFTER_FAILURE_MS
    } else if (state.settings.kiosk) {
        toast('Modo totem ativo. Desative em Ajustes para sair.')
    } else {
        exitApp()
    }
})

// ---------- Eventos ----------

el.btnAdd.addEventListener('click', adminAction(() => openPersonForm(null)))

el.btnPeople.addEventListener('click', adminAction(() => {
    el.peopleSearch.value = ''
    renderPeople()
    el.dlgPeople.showModal()
}))

el.btnHistory.addEventListener('click', adminAction(() => {
    const today = dateKey(new Date())
    el.historyFrom.value = today
    el.historyTo.value = today
    el.historyNotice.textContent = NOT_ATTENDANCE_NOTICE
    renderHistory()
    el.dlgHistory.showModal()
}))
el.historyFrom.addEventListener('change', renderHistory)
el.historyTo.addEventListener('change', renderHistory)
el.btnExport.addEventListener('click', exportHistory)
el.btnManual.addEventListener('click', openManual)

el.btnSettings.addEventListener('click', adminAction(() => {
    renderSettings()
    el.dlgSettings.showModal()
}))

el.btnMode.addEventListener('click', adminAction(() => {
    state.settings.mode = state.settings.mode === 'entrada' ? 'saida' : 'entrada'
    saveSettings()
    logEvent('modo_alterado', `Modo do totem: ${TYPES[state.settings.mode]}`)
    updateTodayCount()
    toast(`Totem registrando: ${TYPES[state.settings.mode]}`)
}))

el.btnCaptureCancel.addEventListener('click', () => {
    state.captureCancelled = true
})

el.btnVerifyCancel.addEventListener('click', () => {
    cancelVerification()
    state.pauseUntil = Date.now() + PAUSE_AFTER_FAILURE_MS
})

document.querySelectorAll('.link-privacy').forEach(link => {
    link.addEventListener('click', event => {
        event.preventDefault()
        el.dlgPrivacy.showModal()
    })
})

el.btnChangePin.addEventListener('click', () => changePin())

el.btnLockNow.addEventListener('click', () => {
    el.dlgSettings.close()
    lockAdmin()
})

el.btnLock.addEventListener('click', lockAdmin)

el.btnBackup.addEventListener('click', () => startExport(backupData))

el.btnRestore.addEventListener('click', () => startImport(applyBackup))

el.dlgBackup.addEventListener('close', () => {
    if (el.dlgSettings.open) renderSettings()
})

el.btnSwitch.addEventListener('click', async () => {
    if (isBusy()) return
    el.btnSwitch.disabled = true
    state.facingMode = state.facingMode === 'user' ? 'environment' : 'user'
    try {
        await startCamera()
        clearOverlay()
    } catch (error) {
        showError(error)
    } finally {
        el.btnSwitch.disabled = false
    }
})

el.btnRetry.addEventListener('click', () => init())

// Libera a câmera quando o app vai para segundo plano e retoma ao voltar
document.addEventListener('visibilitychange', async () => {
    if (!state.ready) return
    if (document.hidden) {
        state.captureCancelled = true
        cancelVerification()
        lockAdmin()
        if (el.dlgCode.open) el.dlgCode.close()
        state.running = false
        stopCamera()
    } else {
        try {
            await startCamera()
            updateTodayCount()
            startLoop()
        } catch (error) {
            showError(error)
        }
    }
})

// ---------- Inicialização ----------

const init = async () => {
    showScreen('loader')
    try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw Object.assign(new Error('Este navegador não permite acesso à câmera.'), { name: 'NotSupportedError' })
        }
        if (!state.dataLoaded) {
            await loadData()
            state.dataLoaded = true
            await applyRetention()
            updateTodayCount()
            setInterval(applyRetention, RETENTION_CHECK_MS)
        }
        if (!state.modelsLoaded) {
            await loadModels()
            state.modelsLoaded = true
        }
        await startCamera()
        await updateSwitchButton()
        state.ready = true
        showScreen('app')
        startLoop()
        if (state.settings.kiosk) applyKiosk(true)
        if (!allPeople().length) {
            toast(admin.hasPin()
                ? 'Toque em + para cadastrar a primeira pessoa'
                : 'Toque em + para criar a senha de administrador e cadastrar a primeira pessoa', 4500)
        }
    } catch (error) {
        showError(error)
    }
}

const { details: _details, ...savedSettings } = storage.read(SETTINGS_KEY, {})
state.settings = { ...state.settings, ...savedSettings }
updateTodayCount()

// No APK os arquivos já estão no aparelho; o cache offline só é útil na versão web
if ('serviceWorker' in navigator && !isNativeApp) {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker:', error))
}

init()
