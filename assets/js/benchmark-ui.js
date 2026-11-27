import {
    AGE_GROUPS, GLASSES_GROUPS, MIN_PARTICIPANTS, MODELS, RACE_GROUPS, addCaptures, addParticipant, clearBenchmark,
    countCaptures, evaluate, evaluateByGroup, getBenchmark, loadBenchmark, readyParticipants, removeParticipant,
} from './benchmark.js'
import { csvCell, dateKey, formatDate, formatTime } from './attendance.js'
import { logEvent } from './audit.js'
import { shareFile } from './share.js'
import { $, escapeHtml, toast } from './ui.js'

const FRAMES_PER_SESSION = 5
const MAX_ATTEMPTS = 40
const INTERVAL_MS = 350
// Mesmos tamanhos de entrada que o app usa no cadastro e no reconhecimento ao vivo
const FACEAPI_INPUT = { cadastro: 416, teste: 320 }

const el = {
    dlg: $('dlg-bench'),
    status: $('bench-status'),
    list: $('bench-list'),
    empty: $('bench-empty'),
    addForm: $('bench-add'),
    age: $('bench-age'),
    race: $('bench-race'),
    glasses: $('bench-glasses'),
    consent: $('bench-consent'),
    btnShowAdd: $('btn-bench-show-add'),
    btnAdd: $('btn-bench-add'),
    btnResults: $('btn-bench-results'),
    results: $('bench-results'),
    btnExport: $('btn-bench-export'),
    btnClear: $('btn-bench-clear'),
}

let host = null
let loaded = false
let sface = null

const fillSelect = (select, options) => {
    select.innerHTML = Object.entries(options).map(([v, l]) => `<option value="${v}">${escapeHtml(l)}</option>`).join('')
}
fillSelect(el.age, AGE_GROUPS)
fillSelect(el.race, RACE_GROUPS)
fillSelect(el.glasses, GLASSES_GROUPS)
el.age.value = 'adulto'

const setBusy = (busy, text = '') => {
    el.status.textContent = text
    el.dlg.querySelectorAll('button').forEach(button => {
        if (button.value !== 'close') button.disabled = busy
    })
}

const renderList = () => {
    const { participants } = getBenchmark()
    el.empty.hidden = participants.length > 0
    el.list.innerHTML = participants.map(p => `
        <li data-id="${p.id}">
            <span class="avatar">${p.label.slice(1)}</span>
            <span class="person">
                <strong>${p.label}</strong>
                <small>${escapeHtml(AGE_GROUPS[p.age])} · ${escapeHtml(RACE_GROUPS[p.race])} · ${escapeHtml(GLASSES_GROUPS[p.glasses])}</small>
                <small>Cadastro: ${countCaptures(p.id, 'cadastro')} · Teste: ${countCaptures(p.id, 'teste')}</small>
            </span>
            <span class="row-actions">
                <button type="button" class="button small ghost" data-action="cadastro">Cadastro</button>
                <button type="button" class="button small ghost" data-action="teste">Teste</button>
                <button type="button" class="delete" data-action="remove" aria-label="Remover ${p.label}">
                    <svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>
                </button>
            </span>
        </li>
    `).join('')
    const ready = readyParticipants()
    el.btnResults.disabled = ready < 2
    el.btnExport.disabled = ready < 2
    el.status.textContent = `${participants.length} participantes · ${ready} com cadastro e teste`
        + (ready < MIN_PARTICIPANTS ? ` (recomendado: pelo menos ${MIN_PARTICIPANTS}, ideal 30 ou mais)` : '')
}

const ensureLoaded = async () => {
    if (loaded) return
    setBusy(true, 'Carregando o modelo novo (MediaPipe + SFace)...')
    await loadBenchmark()
    sface = await import('./sface.js')
    await sface.loadSFace()
    loaded = true
    setBusy(false)
}

export const openBenchmark = async options => {
    host = options
    el.addForm.hidden = true
    el.results.innerHTML = ''
    el.dlg.showModal()
    try {
        await ensureLoaded()
        renderList()
    } catch (error) {
        console.error(error)
        setBusy(false, `Não foi possível carregar o modelo novo: ${error.message || error}`)
    }
}

// ---------- Participantes ----------

el.btnShowAdd.addEventListener('click', () => {
    el.consent.checked = false
    el.addForm.hidden = false
})

el.btnAdd.addEventListener('click', async () => {
    if (!el.consent.checked) {
        toast('Confirme a autorização por escrito do participante.')
        return
    }
    const participant = await addParticipant({ age: el.age.value, race: el.race.value, glasses: el.glasses.value })
    logEvent('teste_participante', participant.label)
    el.addForm.hidden = true
    renderList()
})

el.list.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]')
    if (!button) return
    const id = button.closest('li').dataset.id
    const participant = getBenchmark().participants.find(p => p.id === id)
    if (button.dataset.action === 'remove') {
        if (!confirm(`Remover ${participant.label} e apagar todas as capturas dele?`)) return
        await removeParticipant(id)
        logEvent('teste_participante_removido', participant.label)
        renderList()
        return
    }
    capture(participant, button.dataset.action)
})

// ---------- Captura: os dois modelos analisam o mesmo quadro ----------

const frame = document.createElement('canvas')
const frameCtx = frame.getContext('2d', { willReadFrequently: true })

const faceapiEmbed = async (canvas, inputSize) => {
    const start = performance.now()
    const results = await faceapi
        .detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptors()
    return {
        faces: results.length,
        embedding: results.length === 1 ? Array.from(results[0].descriptor) : null,
        ms: performance.now() - start,
    }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const capture = async (participant, session) => {
    el.dlg.close()
    const sessionName = session === 'cadastro' ? 'cadastro' : 'teste'
    host.beginCapture(`${participant.label}: ${sessionName}. Olhe para a câmera`)
    const frames = []
    try {
        for (let attempt = 0; attempt < MAX_ATTEMPTS && frames.length < FRAMES_PER_SESSION; attempt++) {
            if (host.isCancelled()) return
            const video = host.cam
            frame.width = video.videoWidth
            frame.height = video.videoHeight
            frameCtx.drawImage(video, 0, 0)
            const a = await faceapiEmbed(frame, FACEAPI_INPUT[session])
            const b = await sface.embedSFace(frame)
            if (a.faces === 1 && b.faces === 1) {
                frames.push({
                    embeddings: { faceapi: a.embedding.map(v => Math.round(v * 1e5) / 1e5), sface: b.embedding.map(v => Math.round(v * 1e5) / 1e5) },
                    timings: { faceapi: Math.round(a.ms), sface: Math.round(b.ms) },
                })
                host.progress(`${participant.label}: ${sessionName} ${frames.length} de ${FRAMES_PER_SESSION}`, frames.length / FRAMES_PER_SESSION)
            } else {
                const faces = Math.max(a.faces, b.faces)
                host.progress(faces > 1 ? 'Deixe apenas um rosto visível' : 'Centralize o rosto', frames.length / FRAMES_PER_SESSION)
            }
            await wait(INTERVAL_MS)
        }
        if (frames.length < FRAMES_PER_SESSION) {
            toast('Captura incompleta. Melhore a iluminação e tente de novo.', 4000)
            return
        }
        await addCaptures(participant.id, session, frames)
        toast(`${participant.label}: ${sessionName} capturado`)
    } catch (error) {
        console.error(error)
        toast(`Erro na captura: ${error.message || error}`, 5000)
    } finally {
        host.endCapture()
        // Se a sessão de administrador expirou durante a captura, a janela não é reaberta
        if (host.isAdmin()) {
            el.dlg.showModal()
            renderList()
        }
    }
}

// ---------- Resultados ----------

const pct = value => (value === null ? '-' : `${(value * 100).toFixed(1)}%`)
const ms = value => (value === null ? '-' : `${Math.round(value)} ms`)

const ROWS = [
    ['Reconhecidos corretamente', r => pct(r.correct)],
    ['Confundidos com outra pessoa (o erro mais grave)', r => pct(r.wrong)],
    ['Não reconhecidos', r => pct(r.rejected)],
    ['Aceitação falsa (FAR)', r => pct(r.far)],
    ['Rejeição falsa (FRR)', r => pct(r.frr)],
    ['Rejeição falsa com FAR de 1%', r => pct(r.frrAtFar1)],
    ['Taxa de erro igual (EER)', r => pct(r.eer)],
    ['Tempo por quadro', r => ms(r.ms)],
    ['Amostras de teste', r => String(r.probes)],
]

const renderResults = () => {
    const keys = Object.keys(MODELS)
    const overall = Object.fromEntries(keys.map(key => [key, evaluate(key)]))
    const header = `<tr><th></th>${keys.map(k => `<th>${escapeHtml(MODELS[k].label)}</th>`).join('')}</tr>`
    const table = (results, rows) => `<table class="bench-table">${header}${rows.map(([label, fn]) =>
        `<tr><td>${label}</td>${keys.map(k => `<td>${fn(results[k])}</td>`).join('')}</tr>`).join('')}</table>`

    const byGroup = Object.fromEntries(keys.map(key => [key, evaluateByGroup(key)]))
    const groupSections = byGroup[keys[0]].map((dimension, d) => {
        const rows = dimension.groups.map((group, g) => {
            const cells = keys.map(k => {
                const r = byGroup[k][d].groups.find(x => x.value === group.value).result
                return `<td>${pct(r.correct)} certo · ${pct(r.wrong)} confusão<br><small>${r.people} pessoas</small></td>`
            })
            return `<tr><td>${escapeHtml(group.label)}</td>${cells.join('')}</tr>`
        }).join('')
        return `<h3>${escapeHtml(dimension.label)}</h3><table class="bench-table">${header}${rows}</table>`
    }).join('')

    const ready = readyParticipants()
    el.results.innerHTML = `
        ${ready < MIN_PARTICIPANTS ? `<p class="notice">Amostra pequena (${ready} pessoas). Os números ainda não permitem conclusões; o ideal é 30 ou mais, com diversidade de grupos.</p>` : ''}
        <h3>Resultado geral</h3>
        ${table(overall, ROWS)}
        ${groupSections}
        <p class="muted small">Diferenças grandes entre grupos indicam viés do modelo. Faça as capturas de teste em outro momento (outro dia, outra luz) para simular o uso real.</p>
    `
}

el.btnResults.addEventListener('click', renderResults)

const reportCsv = () => {
    const keys = Object.keys(MODELS)
    const now = new Date()
    const rows = [
        ['Relatório do teste de precisão do reconhecimento facial'],
        [`Gerado em ${formatDate(dateKey(now))} às ${formatTime(now)}`, `Participantes com cadastro e teste: ${readyParticipants()}`],
        [],
        ['Indicador', ...keys.map(k => MODELS[k].label)],
    ]
    const overall = keys.map(k => evaluate(k))
    ROWS.forEach(([label, fn]) => rows.push([label, ...overall.map(fn)]))
    rows.push([], ['Por grupo', 'Grupo', 'Pessoas', ...keys.flatMap(k => [`${MODELS[k].label}: corretos`, `${MODELS[k].label}: confusões`, `${MODELS[k].label}: não reconhecidos`])])
    const byGroup = keys.map(k => evaluateByGroup(k))
    byGroup[0].forEach((dimension, d) => dimension.groups.forEach(group => {
        const results = byGroup.map(model => model[d].groups.find(x => x.value === group.value).result)
        rows.push([dimension.label, group.label, results[0].people, ...results.flatMap(r => [pct(r.correct), pct(r.wrong), pct(r.rejected)])])
    }))
    rows.push([], ['Nenhuma imagem foi guardada. Os participantes autorizaram por escrito. Limiares: face-api 0,55 (distância euclidiana); SFace 0,363 (similaridade por cosseno, recomendado pela OpenCV).'])
    return '﻿' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')
}

el.btnExport.addEventListener('click', async () => {
    try {
        await shareFile(`teste_precisao_${dateKey(new Date())}.csv`, reportCsv(), 'text/csv;charset=utf-8')
        logEvent('teste_exportado', `${readyParticipants()} participantes`)
    } catch (error) {
        console.error(error)
        alert('Não foi possível exportar o relatório.')
    }
})

el.btnClear.addEventListener('click', async () => {
    if (!confirm('Apagar todos os participantes e capturas do teste de precisão? Os cadastros reais não são afetados.')) return
    await clearBenchmark()
    logEvent('teste_apagado')
    el.results.innerHTML = ''
    renderList()
})
