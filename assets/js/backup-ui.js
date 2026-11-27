import { MIN_PASSWORD_LENGTH, createBackup, openBackup, parseBackupFile } from './backup.js'
import { dateKey } from './attendance.js'
import { shareFile } from './share.js'
import { storage } from './storage.js'
import { $, formatDateTime, toast } from './ui.js'
import { logEvent } from './audit.js'

const LAST_BACKUP_KEY = 'rf.backup.v1'
const BACKUP_REMINDER_DAYS = 7

const el = {
    dlg: $('dlg-backup'),
    form: $('form-backup'),
    title: $('backup-title'),
    text: $('backup-text'),
    password: $('input-backup-password'),
    confirmRow: $('backup-confirm-row'),
    confirm: $('input-backup-confirm'),
    modeRow: $('backup-mode-row'),
    error: $('backup-error'),
    ok: $('btn-backup-ok'),
    file: $('input-restore'),
}

// Operação em andamento: { mode: 'export' | 'import', ... }
let pending = null

export const lastBackupText = () => {
    const last = storage.read(LAST_BACKUP_KEY, null)
    if (!last) return { text: 'Nenhum backup feito ainda. Faça backups com frequência.', warn: true }
    const days = (Date.now() - new Date(last.at)) / 86400000
    return { text: `Último backup: ${formatDateTime(last.at)}`, warn: days > BACKUP_REMINDER_DAYS }
}

const open = ({ mode, title, text, ok }) => {
    el.title.textContent = title
    el.text.textContent = text
    el.ok.textContent = ok
    el.confirmRow.hidden = mode !== 'export'
    el.modeRow.hidden = mode !== 'import'
    el.password.autocomplete = mode === 'export' ? 'new-password' : 'current-password'
    el.password.value = ''
    el.confirm.value = ''
    el.error.textContent = ''
    el.form.elements['restore-mode'].value = 'merge'
    el.dlg.showModal()
    setTimeout(() => el.password.focus(), 50)
}

export const startExport = getData => {
    pending = { mode: 'export', getData }
    open({
        mode: 'export',
        title: 'Fazer backup',
        text: 'O backup inclui pessoas, dados faciais, histórico, registro de atividades e ajustes, protegidos com criptografia. Crie uma senha para o arquivo: ela será pedida na restauração e não pode ser recuperada.',
        ok: 'Gerar backup',
    })
}

// Abre o seletor de arquivo; a janela de senha aparece depois que um arquivo é escolhido
export const startImport = applyBackup => {
    pending = { mode: 'import', applyBackup }
    el.file.value = ''
    el.file.click()
}

el.file.addEventListener('change', async () => {
    const file = el.file.files && el.file.files[0]
    if (!file || !pending || pending.mode !== 'import') return
    try {
        pending.envelope = parseBackupFile(await file.text())
    } catch (error) {
        alert(error.message)
        return
    }
    const { exportedAt, counts } = pending.envelope
    const summary = counts ? ` · ${counts.people} pessoas · ${counts.records} registros` : ''
    open({
        mode: 'import',
        title: 'Restaurar backup',
        text: `Backup de ${formatDateTime(exportedAt)}${summary}. Digite a senha usada ao gerar o backup.`,
        ok: 'Restaurar',
    })
})

const doExport = async () => {
    const password = el.password.value
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
    if (password !== el.confirm.value) throw new Error('As senhas não são iguais.')
    el.ok.textContent = 'Gerando...'
    const envelope = await createBackup(pending.getData(), password)
    await shareFile(`presenca_backup_${dateKey(new Date())}.json`, JSON.stringify(envelope), 'application/json')
    storage.write(LAST_BACKUP_KEY, { at: envelope.exportedAt })
    logEvent('backup_gerado', `${envelope.counts.people} pessoas, ${envelope.counts.records} registros`)
    el.dlg.close()
    toast('Backup gerado. Guarde o arquivo e a senha em local seguro.', 4000)
}

const doImport = async () => {
    const mode = el.form.elements['restore-mode'].value
    if (mode === 'replace' && !confirm('Substituir tudo apaga as pessoas e o histórico deste aparelho e usa só os dados do backup. Continuar?')) return
    el.ok.textContent = 'Restaurando...'
    const content = await openBackup(pending.envelope, el.password.value)
    const result = await pending.applyBackup(content, mode)
    logEvent('backup_restaurado', `${mode === 'replace' ? 'substituição' : 'junção'}: ${result.people} pessoas, ${result.records} registros`)
    el.dlg.close()
    toast(`Backup restaurado: ${result.people} pessoas e ${result.records} registros.`, 4000)
}

el.form.addEventListener('submit', async event => {
    event.preventDefault()
    if (event.submitter && event.submitter.value === 'cancel') {
        el.dlg.close()
        return
    }
    const label = el.ok.textContent
    el.ok.disabled = true
    el.error.textContent = ''
    try {
        await (pending.mode === 'export' ? doExport() : doImport())
    } catch (error) {
        console.error(error)
        el.error.textContent = error.message || 'Erro inesperado.'
    } finally {
        el.ok.disabled = false
        if (el.dlg.open) el.ok.textContent = label
    }
})
