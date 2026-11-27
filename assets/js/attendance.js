import { readSecure, writeSecure } from './secure-store.js'
import { uid } from './storage.js'

const STORE_KEY = 'records'

let records = []

const pad = n => String(n).padStart(2, '0')

export const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
export const formatTime = date => `${pad(date.getHours())}:${pad(date.getMinutes())}`
export const formatDate = key => key.split('-').reverse().join('/')

export const TYPES = { entrada: 'Entrada', saida: 'Saída' }

export const METHODS = {
    facial: 'Reconhecimento facial',
    codigo: 'Código de acesso',
    manual: 'Registro manual',
}

export const COOLDOWNS = {
    day: 'Uma vez por dia',
    60: 'A cada 1 hora',
    30: 'A cada 30 minutos',
    5: 'A cada 5 minutos',
}

export const NOT_ATTENDANCE_NOTICE = 'Registro de acesso. Não substitui o controle oficial de frequência escolar.'

const normalize = record => ({
    id: record.id || uid(),
    personId: record.personId || null,
    name: record.name,
    category: record.category || null,
    type: TYPES[record.type] ? record.type : 'entrada',
    method: METHODS[record.method] ? record.method : 'facial',
    liveness: !!record.liveness,
    at: record.at,
    by: record.by || 'Totem',
    note: record.note || '',
    visitor: record.visitor || null,
    annulled: record.annulled || null,
})

const persist = () => writeSecure(STORE_KEY, records)

export const loadRecords = async legacy => {
    const stored = await readSecure(STORE_KEY, null)
    records = (stored || legacy || []).map(normalize)
    if (!stored && records.length) return persist()
    return true
}

export const getAllRecords = () => records.slice()

export const replaceRecords = async list => {
    const previous = records
    records = list.map(normalize)
    if (await persist()) return true
    records = previous
    return false
}

export const addRecord = async ({ person, visitor, type, method, liveness = false, by = 'Totem', note = '' }) => {
    const record = normalize({
        personId: person ? person.id : null,
        name: person ? person.name : visitor.name,
        category: person ? person.category : 'visitante',
        visitor: visitor ? { document: visitor.document || '', purpose: visitor.purpose || '' } : null,
        type, method, liveness, by, note,
        at: new Date().toISOString(),
    })
    records.push(record)
    return { record, saved: await persist() }
}

// Registros não são apagados: a anulação fica registrada com o motivo, para auditoria
export const annulRecord = async (id, reason) => {
    const record = records.find(r => r.id === id)
    if (!record || record.annulled) return false
    record.annulled = { at: new Date().toISOString(), reason }
    return persist()
}

const lastValidRecord = (personId, type) => {
    for (let i = records.length - 1; i >= 0; i--) {
        const r = records[i]
        if (r.personId === personId && r.type === type && !r.annulled) return r
    }
    return null
}

// Retorna o último registro se a pessoa ainda não pode registrar o mesmo tipo de novo
export const blockingRecord = (personId, type, cooldown, now = new Date()) => {
    const last = lastValidRecord(personId, type)
    if (!last) return null
    const at = new Date(last.at)
    if (cooldown === 'day') return dateKey(at) === dateKey(now) ? last : null
    return now - at < Number(cooldown) * 60000 ? last : null
}

export const recordsBetween = (fromKey, toKey) => records
    .filter(record => {
        const key = dateKey(new Date(record.at))
        return key >= fromKey && key <= toKey
    })
    .sort((a, b) => b.at.localeCompare(a.at))

export const countToday = type => {
    const today = dateKey(new Date())
    return records.filter(r => !r.annulled && r.type === type && dateKey(new Date(r.at)) === today).length
}

// Prazo de guarda: registros mais antigos que o limite são excluídos
export const purgeOlderThan = async days => {
    const limit = Date.now() - days * 86400000
    const kept = records.filter(record => new Date(record.at).getTime() >= limit)
    const removed = records.length - kept.length
    if (removed) {
        records = kept
        await persist()
    }
    return removed
}

// Indicadores para acompanhar erros do reconhecimento (mitigação de vieses e falhas)
export const qualityStats = (list, hasBiometrics) => {
    const facial = list.filter(r => r.method === 'facial')
    const alternative = list.filter(r => r.method !== 'facial' && r.personId && !r.annulled)
    return {
        facial: facial.length,
        facialAnnulled: facial.filter(r => r.annulled).length,
        alternative: alternative.length,
        alternativeWithBiometrics: alternative.filter(r => hasBiometrics(r.personId)).length,
    }
}

export const csvCell = value => {
    let text = String(value == null ? '' : value)
    // Impede que textos começando com = + - @ sejam interpretados como fórmula
    if (/^[=+\-@]/.test(text)) text = `'${text}`
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const CATEGORY_LABELS = { aluno: 'Aluno(a)', servidor: 'Servidor(a)', outro: 'Outro', visitante: 'Visitante' }

// Excel em português usa ";" como separador; o BOM garante a acentuação correta
export const toCsv = list => {
    const rows = [
        [NOT_ATTENDANCE_NOTICE],
        [],
        ['Data', 'Hora', 'Tipo', 'Nome', 'Categoria', 'Método', 'Prova de vida', 'Registrado por', 'Observação', 'Situação', 'Motivo da anulação'],
    ]
    list
        .slice()
        .sort((a, b) => a.at.localeCompare(b.at))
        .forEach(r => {
            const at = new Date(r.at)
            const note = [r.note, r.visitor && r.visitor.purpose, r.visitor && r.visitor.document && `Doc.: ${r.visitor.document}`]
                .filter(Boolean).join(' · ')
            rows.push([
                formatDate(dateKey(at)), formatTime(at), TYPES[r.type], r.name,
                CATEGORY_LABELS[r.category] || '', METHODS[r.method], r.method === 'facial' ? (r.liveness ? 'Sim' : 'Não') : '-',
                r.by, note, r.annulled ? 'Anulado' : 'Válido', r.annulled ? r.annulled.reason : '',
            ])
        })
    return '﻿' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')
}
