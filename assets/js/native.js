// Recursos que só existem no APK (Android). No navegador, as funções simplesmente não fazem nada.

const cap = window.Capacitor
export const isNativeApp = !!(cap && cap.isNativePlatform && cap.isNativePlatform())

const plugin = name => (isNativeApp && cap.Plugins ? cap.Plugins[name] : null)

export const kiosk = {
    available: () => !!plugin('Kiosk'),
    async enable() {
        const Kiosk = plugin('Kiosk')
        return Kiosk ? Kiosk.enable() : { pinned: false }
    },
    async disable() {
        const Kiosk = plugin('Kiosk')
        return Kiosk ? Kiosk.disable() : { pinned: false }
    },
}

// Com um listener registrado, o botão Voltar do Android deixa de fechar o app sozinho
export const onBackButton = handler => {
    const App = plugin('App')
    if (App) App.addListener('backButton', handler)
}

export const exitApp = () => {
    const App = plugin('App')
    if (App) App.exitApp()
}
