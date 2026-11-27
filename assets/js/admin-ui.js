import * as admin from './admin.js'
import { $, toast } from './ui.js'
import { logEvent } from './audit.js'

const el = {
    dlg: $('dlg-pin'),
    form: $('form-pin'),
    title: $('pin-title'),
    text: $('pin-text'),
    codeRow: $('pin-code-row'),
    code: $('input-pin-code'),
    label: $('pin-label'),
    pin: $('input-pin'),
    confirmRow: $('pin-confirm-row'),
    confirm: $('input-pin-confirm'),
    error: $('pin-error'),
    forgot: $('btn-pin-forgot'),
    ok: $('btn-pin-ok'),
    dlgRecovery: $('dlg-recovery'),
    recoveryCode: $('recovery-code'),
    recoveryCheck: $('input-recovery-ok'),
    recoveryOk: $('btn-recovery-ok'),
}

const MODES = {
    create: {
        title: 'Crie a senha de administrador',
        text: 'A senha protege o cadastro de pessoas, o histórico, os ajustes e o backup. Use de 4 a 8 números.',
        label: 'Nova senha', ok: 'Criar senha', confirm: true,
    },
    unlock: {
        title: 'Área do administrador',
        text: 'Digite a senha de administrador para continuar.',
        label: 'Senha', ok: 'Entrar', forgot: true,
    },
    change: {
        title: 'Alterar senha',
        text: 'Digite a nova senha de administrador (4 a 8 números).',
        label: 'Nova senha', ok: 'Salvar', confirm: true,
    },
    recover: {
        title: 'Recuperar acesso',
        text: 'Digite o código de recuperação anotado quando a senha foi criada e escolha uma nova senha.',
        label: 'Nova senha', ok: 'Redefinir senha', confirm: true, code: true,
    },
}

// Pedido de senha em andamento: { mode, resolve, result }
let pending = null

const setMode = mode => {
    const config = MODES[mode]
    pending.mode = mode
    el.title.textContent = config.title
    el.text.textContent = config.text
    el.label.textContent = config.label
    el.ok.textContent = config.ok
    el.codeRow.hidden = !config.code
    el.confirmRow.hidden = !config.confirm
    el.forgot.hidden = !config.forgot
    el.code.value = ''
    el.pin.value = ''
    el.confirm.value = ''
    el.error.textContent = ''
    setTimeout(() => (config.code ? el.code : el.pin).focus(), 50)
}

const openPin = mode => new Promise(resolve => {
    pending = { mode, resolve, result: false }
    setMode(mode)
    el.dlg.returnValue = ''
    el.dlg.showModal()
})

const finish = result => {
    pending.result = result
    el.dlg.close()
}

el.dlg.addEventListener('close', () => {
    if (!pending) return
    const { resolve, result } = pending
    pending = null
    resolve(result)
})

const showRecoveryCode = code => new Promise(resolve => {
    el.recoveryCode.textContent = code
    el.recoveryCheck.checked = false
    el.recoveryOk.disabled = true
    el.dlgRecovery.addEventListener('close', () => resolve(), { once: true })
    el.dlgRecovery.showModal()
})

el.recoveryCheck.addEventListener('change', () => {
    el.recoveryOk.disabled = !el.recoveryCheck.checked
})

// O código precisa ser confirmado: Voltar/Esc não fecha esta janela
el.dlgRecovery.addEventListener('cancel', event => event.preventDefault())

el.forgot.addEventListener('click', () => setMode('recover'))

const lockoutMessage = () => `Muitas tentativas erradas. Aguarde ${admin.remainingLockout()} segundos.`

const validateNewPin = () => {
    if (!admin.PIN_PATTERN.test(el.pin.value)) return 'A senha deve ter de 4 a 8 números.'
    if (el.pin.value !== el.confirm.value) return 'As senhas não são iguais.'
    return ''
}

const submit = async () => {
    const { mode } = pending
    el.error.textContent = ''

    if (mode === 'unlock') {
        const status = await admin.tryPin(el.pin.value)
        logEvent({ ok: 'admin_entrou', wrong: 'admin_senha_errada', locked: 'admin_bloqueado' }[status])
        if (status === 'ok') return finish(true)
        el.pin.value = ''
        el.error.textContent = status === 'locked' ? lockoutMessage() : 'Senha incorreta.'
        return
    }

    const invalid = validateNewPin()
    if (invalid) {
        el.error.textContent = invalid
        return
    }

    if (mode === 'create') {
        const code = await admin.setPin(el.pin.value)
        logEvent('admin_senha_criada')
        finish(true)
        await showRecoveryCode(code)
        toast('Senha de administrador criada')
    } else if (mode === 'change') {
        await admin.changePin(el.pin.value)
        logEvent('admin_senha_alterada')
        finish(true)
        toast('Senha alterada')
    } else if (mode === 'recover') {
        const status = await admin.tryRecovery(el.code.value, el.pin.value)
        logEvent({ ok: 'admin_senha_recuperada', wrong: 'admin_senha_errada', locked: 'admin_bloqueado' }[status], 'código de recuperação')
        if (status === 'ok') {
            finish(true)
            toast('Senha redefinida')
        } else {
            el.error.textContent = status === 'locked' ? lockoutMessage() : 'Código de recuperação incorreto.'
        }
    }
}

el.form.addEventListener('submit', async event => {
    event.preventDefault()
    if (event.submitter && event.submitter.value === 'cancel') {
        finish(false)
        return
    }
    el.ok.disabled = true
    try {
        await submit()
    } catch (error) {
        console.error(error)
        el.error.textContent = error.message || 'Erro inesperado.'
    } finally {
        el.ok.disabled = false
    }
})

// Libera a área do administrador, pedindo a senha (ou criando a primeira) se preciso
export const requireAdmin = async () => {
    if (admin.isUnlocked()) {
        admin.touch()
        return true
    }
    return openPin(admin.hasPin() ? 'unlock' : 'create')
}

export const changePin = () => openPin('change')
