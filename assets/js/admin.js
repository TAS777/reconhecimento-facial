import { storage } from './storage.js'
import { hashSecret, normalizeCode, recoveryCode, verifySecret } from './crypto.js'

const ADMIN_KEY = 'rf.admin.v1'
const ATTEMPTS_KEY = 'rf.admin.attempts.v1'
const SESSION_MS = 2 * 60 * 1000
const MAX_ATTEMPTS = 5
const LOCKOUT_MS = 30 * 1000
const MAX_LOCKOUT_MS = 15 * 60 * 1000

let config = storage.read(ADMIN_KEY, null)
let unlockedUntil = 0
// Tentativas erradas ficam salvas: fechar e reabrir o app não zera o bloqueio
let attempts = storage.read(ATTEMPTS_KEY, { failed: 0, lockedUntil: 0, lockouts: 0 })

const saveAttempts = () => storage.write(ATTEMPTS_KEY, attempts)

// Cada bloqueio seguido dobra o tempo de espera: 30 s, 1 min, 2 min... até 15 min
const registerFailure = () => {
    attempts.failed++
    if (attempts.failed >= MAX_ATTEMPTS) {
        attempts.failed = 0
        attempts.lockouts++
        attempts.lockedUntil = Date.now() + Math.min(LOCKOUT_MS * 2 ** (attempts.lockouts - 1), MAX_LOCKOUT_MS)
        saveAttempts()
        return 'locked'
    }
    saveAttempts()
    return 'wrong'
}

export const PIN_PATTERN = /^\d{4,8}$/

export const hasPin = () => !!(config && config.pin)

export const isUnlocked = () => Date.now() < unlockedUntil

// Cada ação de administrador renova o tempo antes do bloqueio automático
export const touch = () => {
    if (isUnlocked()) unlockedUntil = Date.now() + SESSION_MS
}

export const lock = () => {
    unlockedUntil = 0
}

const unlock = () => {
    attempts = { failed: 0, lockedUntil: 0, lockouts: 0 }
    saveAttempts()
    unlockedUntil = Date.now() + SESSION_MS
}

export const remainingLockout = () => Math.max(0, Math.ceil((attempts.lockedUntil - Date.now()) / 1000))

// Cria a senha e devolve o código de recuperação, que só é exibido uma vez
export const setPin = async pin => {
    const code = recoveryCode()
    config = {
        pin: await hashSecret(pin),
        recovery: await hashSecret(normalizeCode(code)),
        createdAt: new Date().toISOString(),
    }
    if (!storage.write(ADMIN_KEY, config)) throw new Error('Não foi possível salvar a senha.')
    unlock()
    return code
}

export const changePin = async pin => {
    config = { ...config, pin: await hashSecret(pin) }
    if (!storage.write(ADMIN_KEY, config)) throw new Error('Não foi possível salvar a senha.')
    unlock()
}

// Retorna 'ok', 'wrong' ou 'locked'
export const tryPin = async pin => {
    if (remainingLockout()) return 'locked'
    if (await verifySecret(pin, config && config.pin)) {
        unlock()
        return 'ok'
    }
    return registerFailure()
}

export const tryRecovery = async (code, newPin) => {
    if (remainingLockout()) return 'locked'
    if (!(await verifySecret(normalizeCode(code), config && config.recovery))) return registerFailure()
    await changePin(newPin)
    return 'ok'
}
