// Armazenamento criptografado (AES-GCM) para dados pessoais e biométricos.
// Os dados ficam no IndexedDB do aparelho; a chave vem do Android Keystore no APK
// ou, no navegador, é uma chave não exportável guardada pelo próprio navegador.

import { fromBase64 } from './crypto.js'

const DB_NAME = 'controle-acesso'
const DB_VERSION = 1

let db = null
let key = null
// Escritas da mesma chave acontecem em fila, para a última sempre prevalecer
const queues = new Map()

const request = req => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
})

const openDb = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
        req.result.createObjectStore('keys')
        req.result.createObjectStore('data')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
})

const store = (name, mode) => db.transaction(name, mode).objectStore(name)

const nativeKey = async () => {
    const cap = window.Capacitor
    const plugin = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.SecureKey
    if (!plugin) return null
    const { key: raw } = await plugin.getDataKey()
    return crypto.subtle.importKey('raw', fromBase64(raw), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

const browserKey = async () => {
    const existing = await request(store('keys', 'readonly').get('data'))
    if (existing) return existing
    const generated = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    await request(store('keys', 'readwrite').put(generated, 'data'))
    return generated
}

export const initSecureStore = async () => {
    try {
        db = await openDb()
        key = (await nativeKey()) || (await browserKey())
    } catch (error) {
        const wrapped = new Error('Não foi possível abrir o armazenamento seguro do aparelho.')
        wrapped.cause = error
        wrapped.isStorageError = true
        throw wrapped
    }
}

export const readSecure = async (name, fallback) => {
    const entry = await request(store('data', 'readonly').get(name))
    if (!entry) return fallback
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: entry.iv }, key, entry.data)
    return JSON.parse(new TextDecoder().decode(plain))
}

const write = async (name, json) => {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json))
    await request(store('data', 'readwrite').put({ iv, data }, name))
}

// Retorna true se gravou; o valor é copiado na hora da chamada
export const writeSecure = (name, value) => {
    const json = JSON.stringify(value)
    const previous = queues.get(name) || Promise.resolve()
    const next = previous.then(() => write(name, json)).then(() => true, error => {
        console.error(error)
        return false
    })
    queues.set(name, next)
    return next
}
