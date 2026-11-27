// No APK salva o arquivo e abre o menu de compartilhar do Android (Drive, WhatsApp, e-mail...).
// No navegador, baixa o arquivo normalmente.
export const shareFile = async (filename, content, mimeType) => {
    const cap = window.Capacitor
    if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
        const { Filesystem, Share } = cap.Plugins
        const { uri } = await Filesystem.writeFile({
            path: filename,
            data: content,
            directory: 'CACHE',
            encoding: 'utf8',
        })
        try {
            await Share.share({ title: filename, files: [uri], dialogTitle: 'Exportar relatório' })
        } catch (error) {
            // Fechar o menu de compartilhar não é um erro
            if (!/cancel/i.test(String(error && error.message))) throw error
        }
        return
    }

    const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
    const link = Object.assign(document.createElement('a'), { href: url, download: filename })
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}
