import { readSecure, writeSecure } from './secure-store.js'
import { uid } from './storage.js'

const STORE_KEY = 'people'
const MATCH_THRESHOLD = 0.55
export const MAX_SAMPLES = 20
export const TERM_VERSION = 2

export const CATEGORIES = {
    aluno: 'Aluno(a)',
    servidor: 'Servidor(a)',
    outro: 'Outro',
}

// Bases legais da LGPD para dados sensíveis (art. 11). A escolha é do controlador (escola ou Secretaria)
export const LEGAL_BASES = {
    consentimento: 'Consentimento específico do titular ou responsável (LGPD, art. 11, I)',
    politica_publica: 'Execução de política pública prevista em lei ou regulamento (LGPD, art. 11, II, b)',
}

let people = []
let byId = new Map()
let matcher = null

const normalize = person => ({
    id: person.id || uid(),
    name: String(person.name || '').trim(),
    category: CATEGORIES[person.category] ? person.category : 'outro',
    status: person.status === 'inativo' ? 'inativo' : 'ativo',
    code: person.code || null,
    descriptors: Array.isArray(person.descriptors) ? person.descriptors : [],
    minor: !!person.minor,
    guardian: person.guardian || null,
    // Cadastros da versão anterior tinham só a autorização simples
    legal: person.legal || (person.consent
        ? { basis: 'consentimento', informedAt: person.consent.at, termVersion: 1 }
        : null),
    biometricsAt: person.biometricsAt || (person.descriptors && person.descriptors.length ? person.createdAt || null : null),
    revokedAt: person.revokedAt || null,
    inactivatedAt: person.inactivatedAt || null,
    createdAt: person.createdAt || new Date().toISOString(),
    updatedAt: person.updatedAt || person.createdAt || new Date().toISOString(),
})

const rebuild = () => {
    byId = new Map(people.map(person => [person.id, person]))
    const labeled = people
        .filter(person => person.status === 'ativo' && person.descriptors.length)
        .map(person => new faceapi.LabeledFaceDescriptors(person.id, person.descriptors.map(d => new Float32Array(d))))
    matcher = labeled.length ? new faceapi.FaceMatcher(labeled, MATCH_THRESHOLD) : null
}

const ensureCodes = () => {
    const used = new Set(people.map(person => person.code).filter(Boolean))
    people.forEach(person => {
        if (!person.code) {
            person.code = generateCode(used)
            used.add(person.code)
        }
    })
}

// Código numérico de 6 dígitos para quem não usa biometria (art. 6º do PL: meio alternativo)
const generateCode = (used = new Set(people.map(person => person.code))) => {
    let code
    do {
        code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000)
    } while (used.has(code))
    return code
}

const persist = () => writeSecure(STORE_KEY, people)

export const loadPeople = async legacy => {
    const stored = await readSecure(STORE_KEY, null)
    people = (stored || legacy || []).map(normalize)
    ensureCodes()
    rebuild()
    if (!stored && people.length) return persist()
    return true
}

export const allPeople = () => people

export const getPerson = id => byId.get(id)

export const hasBiometrics = person => !!person && person.descriptors.length > 0

export const findByCode = code => people.find(person => person.status === 'ativo' && person.code === code) || null

export const identify = descriptor => {
    if (!matcher) return null
    const match = matcher.findBestMatch(descriptor)
    const person = byId.get(match.label)
    return person ? { person, similarity: Math.round((1 - match.distance) * 100) } : null
}

const touch = person => { person.updatedAt = new Date().toISOString() }

const commit = async () => {
    rebuild()
    return persist()
}

export const createPerson = async data => {
    const person = normalize({ ...data, id: uid(), code: generateCode() })
    people.push(person)
    return { person, saved: await commit() }
}

export const updatePerson = async (id, changes) => {
    const person = byId.get(id)
    if (!person) return false
    Object.assign(person, changes)
    touch(person)
    return commit()
}

export const setBiometrics = async (id, samples) => {
    const person = byId.get(id)
    person.descriptors = person.descriptors.concat(samples).slice(-MAX_SAMPLES)
    person.biometricsAt = new Date().toISOString()
    person.revokedAt = null
    touch(person)
    return commit()
}

// Revogar a autorização apaga a biometria na hora; o código de acesso continua valendo
export const revokeBiometrics = async id => {
    const person = byId.get(id)
    person.descriptors = []
    person.biometricsAt = null
    person.revokedAt = new Date().toISOString()
    if (person.legal && person.legal.basis === 'consentimento') person.legal = null
    touch(person)
    return commit()
}

// Quem deixa a escola é inativado: biometria apagada, histórico mantido
export const inactivatePerson = async id => {
    const person = byId.get(id)
    person.status = 'inativo'
    person.descriptors = []
    person.biometricsAt = null
    person.inactivatedAt = new Date().toISOString()
    touch(person)
    return commit()
}

export const reactivatePerson = async id => {
    const person = byId.get(id)
    person.status = 'ativo'
    person.inactivatedAt = null
    touch(person)
    return commit()
}

export const deletePerson = async id => {
    people = people.filter(person => person.id !== id)
    return commit()
}

export const replacePeople = async list => {
    const previous = people
    people = list.map(normalize)
    ensureCodes()
    if (await commit()) return true
    people = previous
    rebuild()
    return false
}
