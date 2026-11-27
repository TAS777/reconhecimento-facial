// Copia os arquivos do site para www/, que é a pasta empacotada no APK pelo Capacitor
const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')
const out = path.join(root, 'www')
const files = ['index.html', 'manifest.webmanifest', 'sw.js', 'assets']

// Modelos e fotos que o app não usa ficam fora do APK (expressão, idade e gênero: minimização de dados)
const excluded = [
    /models[\\/](mtcnn_model|face_landmark_68_tiny_model|ssd_mobilenetv1_model|face_expression_model|age_gender_model)-/,
    /face-api[\\/]labels/,
]
const filter = src => !excluded.some(pattern => pattern.test(src))

fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out)
for (const file of files) {
    fs.cpSync(path.join(root, file), path.join(out, file), { recursive: true, filter })
}
console.log('Arquivos copiados para www/')
