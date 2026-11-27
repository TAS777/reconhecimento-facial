// Teste de precisão: compara modelos de reconhecimento com voluntários reais e mede os erros
// por grupo de pessoas (base para a avaliação de vieses do RIPD). Nenhuma imagem é guardada,
// só as assinaturas numéricas de cada modelo, criptografadas e separadas dos cadastros reais.

import { readSecure, writeSecure } from './secure-store.js'
import { uid } from './storage.js'

const STORE_KEY = 'benchmark'
export const MIN_PARTICIPANTS = 10

export const AGE_GROUPS = {
    crianca: 'Criança (até 11 anos)',
    adolescente: 'Adolescente (12 a 17)',
    adulto: 'Adulto (18 a 59)',
    idoso: 'Idoso (60 ou mais)',
}

// Cor ou raça autodeclarada, nas categorias do IBGE
export const RACE_GROUPS = {
    branca: 'Branca',
    preta: 'Preta',
    parda: 'Parda',
    amarela: 'Amarela',
    indigena: 'Indígena',
    nao_informada: 'Prefere não informar',
}

export const GLASSES_GROUPS = { nao: 'Sem óculos', sim: 'Com óculos' }

export const GROUP_DIMENSIONS = {
    age: { label: 'Faixa etária', values: AGE_GROUPS },
    race: { label: 'Cor ou raça (autodeclarada)', values: RACE_GROUPS },
    glasses: { label: 'Óculos', values: GLASSES_GROUPS },
}

const euclidean = (a, b) => Math.sqrt(a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0))
// Assinaturas do SFace já vêm normalizadas: distância = 1 - cosseno
const cosineDistance = (a, b) => 1 - a.reduce((sum, value, i) => sum + value * b[i], 0)

export const MODELS = {
    faceapi: { label: 'face-api.js (atual)', distance: euclidean, threshold: 0.55 },
    sface: { label: 'MediaPipe + SFace', distance: cosineDistance, threshold: 1 - 0.363 },
}

let data = { participants: [], captures: [] }

export const loadBenchmark = async () => {
    data = await readSecure(STORE_KEY, { participants: [], captures: [] })
}

const persist = () => writeSecure(STORE_KEY, data)

export const getBenchmark = () => data

export const addParticipant = async groups => {
    const number = data.participants.reduce((max, p) => Math.max(max, Number(p.label.slice(1)) || 0), 0) + 1
    const participant = { id: uid(), label: `P${String(number).padStart(2, '0')}`, ...groups, consentAt: new Date().toISOString() }
    data.participants.push(participant)
    await persist()
    return participant
}

export const removeParticipant = async id => {
    data.participants = data.participants.filter(p => p.id !== id)
    data.captures = data.captures.filter(c => c.participantId !== id)
    return persist()
}

export const addCaptures = async (participantId, session, frames) => {
    const at = new Date().toISOString()
    frames.forEach(frame => data.captures.push({ id: uid(), participantId, session, at, ...frame }))
    return persist()
}

export const clearBenchmark = async () => {
    data = { participants: [], captures: [] }
    return persist()
}

export const countCaptures = (participantId, session) =>
    data.captures.filter(c => c.participantId === participantId && c.session === session).length

const rate = (part, total) => (total ? part / total : null)

// Menor limiar que mantém a taxa de aceitação falsa no máximo em `target`; devolve a rejeição falsa nesse ponto
const frrAtFar = (genuine, impostor, target) => {
    if (!impostor.length || !genuine.length) return null
    const sorted = impostor.slice().sort((a, b) => a - b)
    const allowed = Math.floor(sorted.length * target)
    const threshold = allowed > 0 ? sorted[allowed - 1] : sorted[0] - 1e-9
    return rate(genuine.filter(s => s > threshold).length, genuine.length)
}

// Taxa de erro igual: ponto em que aceitação falsa e rejeição falsa se cruzam
const equalErrorRate = (genuine, impostor) => {
    if (!impostor.length || !genuine.length) return null
    const candidates = [...new Set(genuine.concat(impostor))].sort((a, b) => a - b)
    let best = { gap: Infinity, eer: null }
    candidates.forEach(t => {
        const far = impostor.filter(s => s <= t).length / impostor.length
        const frr = genuine.filter(s => s > t).length / genuine.length
        const gap = Math.abs(far - frr)
        if (gap < best.gap) best = { gap, eer: (far + frr) / 2 }
    })
    return best.eer
}

// Avalia um modelo: as capturas de "cadastro" formam a galeria e as de "teste" são comparadas com ela,
// do mesmo jeito que o app faz (menor distância para cada pessoa cadastrada)
export const evaluate = (modelKey, filter = () => true, source = data) => {
    const model = MODELS[modelKey]
    const participants = new Map(source.participants.map(p => [p.id, p]))
    const gallery = new Map()
    source.captures
        .filter(c => c.session === 'cadastro' && c.embeddings && c.embeddings[modelKey])
        .forEach(c => {
            if (!gallery.has(c.participantId)) gallery.set(c.participantId, [])
            gallery.get(c.participantId).push(c.embeddings[modelKey])
        })

    const probes = source.captures.filter(c => c.session === 'teste' && c.embeddings && c.embeddings[modelKey]
        && gallery.has(c.participantId) && participants.has(c.participantId) && filter(participants.get(c.participantId)))

    const genuine = []
    const impostor = []
    const identification = { correct: 0, wrong: 0, rejected: 0 }
    probes.forEach(probe => {
        let best = { id: null, score: Infinity }
        gallery.forEach((templates, id) => {
            const score = Math.min(...templates.map(t => model.distance(probe.embeddings[modelKey], t)))
            ;(id === probe.participantId ? genuine : impostor).push(score)
            if (score < best.score) best = { id, score }
        })
        if (best.score > model.threshold) identification.rejected++
        else if (best.id === probe.participantId) identification.correct++
        else identification.wrong++
    })

    const timed = source.captures.filter(c => c.timings && Number.isFinite(c.timings[modelKey]))
    return {
        probes: probes.length,
        people: new Set(probes.map(p => p.participantId)).size,
        correct: rate(identification.correct, probes.length),
        wrong: rate(identification.wrong, probes.length),
        rejected: rate(identification.rejected, probes.length),
        far: rate(impostor.filter(s => s <= model.threshold).length, impostor.length),
        frr: rate(genuine.filter(s => s > model.threshold).length, genuine.length),
        frrAtFar1: frrAtFar(genuine, impostor, 0.01),
        eer: equalErrorRate(genuine, impostor),
        ms: timed.length ? timed.reduce((sum, c) => sum + c.timings[modelKey], 0) / timed.length : null,
    }
}

export const evaluateByGroup = (modelKey, source = data) => Object.entries(GROUP_DIMENSIONS).map(([key, dimension]) => ({
    key,
    label: dimension.label,
    groups: Object.entries(dimension.values)
        .map(([value, label]) => ({ value, label, result: evaluate(modelKey, p => p[key] === value, source) }))
        .filter(group => group.result.probes > 0),
}))

export const readyParticipants = (source = data) => source.participants
    .filter(p => source.captures.some(c => c.participantId === p.id && c.session === 'cadastro')
        && source.captures.some(c => c.participantId === p.id && c.session === 'teste'))
    .length
