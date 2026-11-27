import { decryptJson, encryptJson } from './crypto.js'

export const BACKUP_FORMAT = 'controle-presenca-backup'
const BACKUP_VERSION = 2
export const MIN_PASSWORD_LENGTH = 6

// O backup contém dados biométricos, por isso o conteúdo vai sempre criptografado com uma senha
export const createBackup = async ({ people, records, audit, settings }, password) => {
    const exportedAt = new Date().toISOString()
    return encryptJson(
        { people, records, audit, settings },
        password,
        { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, counts: { people: people.length, records: records.length } }
    )
}

export const parseBackupFile = text => {
    let envelope
    try {
        envelope = JSON.parse(text)
    } catch {
        throw new Error('O arquivo escolhido não é um backup válido.')
    }
    if (!envelope || envelope.format !== BACKUP_FORMAT || !envelope.data) {
        throw new Error('O arquivo escolhido não é um backup deste aplicativo.')
    }
    if (envelope.version > BACKUP_VERSION) {
        throw new Error('Este backup foi feito por uma versão mais nova do aplicativo. Atualize o app.')
    }
    return envelope
}

const isValidDescriptor = d => Array.isArray(d) && d.length === 128 && d.every(Number.isFinite)

const isValidPerson = p => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim()
    && Array.isArray(p.descriptors) && p.descriptors.every(isValidDescriptor)

const isValidRecord = r => r && typeof r.id === 'string' && typeof r.name === 'string'
    && typeof r.at === 'string' && !Number.isNaN(Date.parse(r.at))

const isValidAudit = e => e && typeof e.id === 'string' && typeof e.action === 'string'
    && typeof e.at === 'string' && !Number.isNaN(Date.parse(e.at))

export const openBackup = async (envelope, password) => {
    let content
    try {
        content = await decryptJson(envelope, password)
    } catch {
        throw new Error('Senha do backup incorreta.')
    }
    if (!Array.isArray(content.people) || !Array.isArray(content.records)) {
        throw new Error('O backup está incompleto ou corrompido.')
    }
    return {
        people: content.people.filter(isValidPerson),
        records: content.records.filter(isValidRecord),
        audit: Array.isArray(content.audit) ? content.audit.filter(isValidAudit) : [],
        settings: content.settings && typeof content.settings === 'object' ? content.settings : null,
    }
}

const updatedAt = person => person.updatedAt || person.createdAt || ''

// Junta o backup com os dados atuais sem apagar nada. Para a mesma pessoa vale a versão
// alterada mais recentemente: assim uma revogação feita depois do backup não é desfeita.
export const mergeData = (current, incoming) => {
    const people = current.people.map(person => ({ ...person }))
    const index = new Map(people.map((person, i) => [person.id, i]))
    incoming.people.forEach(person => {
        if (!index.has(person.id)) {
            index.set(person.id, people.length)
            people.push(person)
        } else if (updatedAt(person) > updatedAt(people[index.get(person.id)])) {
            people[index.get(person.id)] = person
        }
    })

    const records = current.records.map(record => ({ ...record }))
    const recordIndex = new Map(records.map((record, i) => [record.id, i]))
    incoming.records.forEach(record => {
        if (!recordIndex.has(record.id)) {
            recordIndex.set(record.id, records.length)
            records.push(record)
        } else if (record.annulled && !records[recordIndex.get(record.id)].annulled) {
            // Uma anulação nunca é perdida na junção
            records[recordIndex.get(record.id)].annulled = record.annulled
        }
    })
    records.sort((a, b) => a.at.localeCompare(b.at))

    // Backups da versão anterior não tinham registro de atividades
    const currentAudit = current.audit || []
    const auditIds = new Set(currentAudit.map(entry => entry.id))
    const audit = currentAudit.concat((incoming.audit || []).filter(entry => !auditIds.has(entry.id)))
    audit.sort((a, b) => a.at.localeCompare(b.at))

    return { people, records, audit }
}
