// Registro de atividades: quem fez o quê e quando, para prestação de contas (LGPD, art. 37)
import { readSecure, writeSecure } from './secure-store.js'
import { uid } from './storage.js'
import { csvCell, dateKey, formatDate, formatTime } from './attendance.js'

const STORE_KEY = 'audit'
const MAX_ENTRIES = 20000

export const ACTIONS = {
    admin_entrou: 'Administrador entrou',
    admin_senha_errada: 'Senha de administrador incorreta',
    admin_bloqueado: 'Acesso bloqueado por tentativas erradas',
    admin_senha_criada: 'Senha de administrador criada',
    admin_senha_alterada: 'Senha de administrador alterada',
    admin_senha_recuperada: 'Senha redefinida com código de recuperação',
    pessoa_cadastrada: 'Pessoa cadastrada',
    pessoa_editada: 'Cadastro editado',
    biometria_capturada: 'Biometria capturada',
    biometria_revogada: 'Autorização revogada e biometria apagada',
    pessoa_inativada: 'Pessoa desligada (biometria apagada)',
    pessoa_reativada: 'Pessoa reativada',
    pessoa_excluida: 'Cadastro excluído',
    registro_manual: 'Registro manual de acesso',
    registro_anulado: 'Registro anulado',
    historico_exportado: 'Histórico exportado',
    atividades_exportadas: 'Registro de atividades exportado',
    backup_gerado: 'Backup gerado',
    backup_restaurado: 'Backup restaurado',
    ajustes_alterados: 'Ajustes alterados',
    modo_alterado: 'Modo de registro alterado',
    prazo_guarda: 'Registros antigos excluídos pelo prazo de guarda',
    prova_vida_falhou: 'Prova de vida não concluída',
    codigo_invalido: 'Código de acesso inválido digitado',
    teste_participante: 'Participante do teste de precisão adicionado',
    teste_participante_removido: 'Participante do teste de precisão removido',
    teste_exportado: 'Relatório do teste de precisão exportado',
    teste_apagado: 'Dados do teste de precisão apagados',
}

let entries = []

const persist = () => writeSecure(STORE_KEY, entries)

export const loadAudit = async () => {
    entries = await readSecure(STORE_KEY, [])
}

export const getAllAudit = () => entries.slice()

export const replaceAudit = list => {
    entries = list.slice(-MAX_ENTRIES)
    return persist()
}

export const logEvent = (action, detail = '') => {
    entries.push({ id: uid(), at: new Date().toISOString(), action, detail })
    if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES)
    persist()
}

export const auditBetween = (fromKey, toKey) => entries
    .filter(entry => {
        const key = dateKey(new Date(entry.at))
        return key >= fromKey && key <= toKey
    })
    .sort((a, b) => b.at.localeCompare(a.at))

export const countAction = (list, action) => list.filter(entry => entry.action === action).length

export const purgeAuditOlderThan = async days => {
    const limit = Date.now() - days * 86400000
    const kept = entries.filter(entry => new Date(entry.at).getTime() >= limit)
    const removed = entries.length - kept.length
    if (removed) {
        entries = kept
        await persist()
    }
    return removed
}

export const toAuditCsv = list => {
    const rows = [['Data', 'Hora', 'Atividade', 'Detalhe']]
    list
        .slice()
        .sort((a, b) => a.at.localeCompare(b.at))
        .forEach(entry => {
            const at = new Date(entry.at)
            rows.push([formatDate(dateKey(at)), formatTime(at), ACTIONS[entry.action] || entry.action, entry.detail])
        })
    return '﻿' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')
}
