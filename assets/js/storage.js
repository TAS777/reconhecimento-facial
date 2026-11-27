// Leitura e escrita no armazenamento local do aparelho, sem quebrar o app se ele estiver indisponível
export const storage = {
    read(key, fallback) {
        try {
            const value = localStorage.getItem(key)
            return value ? JSON.parse(value) : fallback
        } catch {
            return fallback
        }
    },
    write(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value))
            return true
        } catch {
            return false
        }
    },
}

export const uid = () => (crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)
