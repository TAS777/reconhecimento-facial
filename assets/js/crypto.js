// Criptografia com a Web Crypto API do próprio navegador (nenhuma biblioteca externa)

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const PIN_ITERATIONS = 150000
const BACKUP_ITERATIONS = 250000

export const randomBytes = length => crypto.getRandomValues(new Uint8Array(length))

export const toBase64 = bytes => {
    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
    }
    return btoa(binary)
}

export const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))

const baseKey = secret => crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveBits', 'deriveKey'])

const pbkdf2 = (salt, iterations) => ({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations })

// A senha nunca é guardada: só um resumo (hash) com sal, que não permite descobrir a senha
export const hashSecret = async (secret, salt = randomBytes(16), iterations = PIN_ITERATIONS) => {
    const bits = await crypto.subtle.deriveBits(pbkdf2(salt, iterations), await baseKey(secret), 256)
    return { salt: toBase64(salt), hash: toBase64(new Uint8Array(bits)), iterations }
}

export const verifySecret = async (secret, stored) => {
    if (!stored) return false
    const { hash } = await hashSecret(secret, fromBase64(stored.salt), stored.iterations)
    // Comparação em tempo constante
    let diff = hash.length ^ stored.hash.length
    for (let i = 0; i < Math.min(hash.length, stored.hash.length); i++) {
        diff |= hash.charCodeAt(i) ^ stored.hash.charCodeAt(i)
    }
    return diff === 0
}

const aesKey = async (password, salt, iterations) => crypto.subtle.deriveKey(
    pbkdf2(salt, iterations),
    await baseKey(password),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
)

export const encryptJson = async (value, password, meta) => {
    const salt = randomBytes(16)
    const iv = randomBytes(12)
    const key = await aesKey(password, salt, BACKUP_ITERATIONS)
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(value)))
    return {
        ...meta,
        kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: BACKUP_ITERATIONS, salt: toBase64(salt) },
        cipher: { name: 'AES-GCM', iv: toBase64(iv) },
        data: toBase64(new Uint8Array(data)),
    }
}

// Lança erro se a senha estiver errada ou o arquivo tiver sido alterado
export const decryptJson = async (envelope, password) => {
    const key = await aesKey(password, fromBase64(envelope.kdf.salt), envelope.kdf.iterations)
    const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv) },
        key,
        fromBase64(envelope.data)
    )
    return JSON.parse(decoder.decode(data))
}

// Código de recuperação legível, sem caracteres que se confundem (0/O, 1/I)
export const recoveryCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const chars = Array.from(randomBytes(12), byte => alphabet[byte % alphabet.length])
    return [0, 4, 8].map(i => chars.slice(i, i + 4).join('')).join('-')
}

export const normalizeCode = code => code.toUpperCase().replace(/[^A-Z0-9]/g, '')
