// Reconhecimento com MediaPipe Face Landmarker (Google, Apache 2.0) + SFace (OpenCV Zoo, Apache 2.0).

import { FaceLandmarker, FilesetResolver } from '../lib/mediapipe/vision_bundle.mjs'
import * as ort from '../lib/ort/ort.wasm.min.mjs'
import { ALIGN_SIZE as SIZE, similarityTransform } from './align.js'

const lib = path => new URL(`../lib/${path}`, import.meta.url).href

// Índices da malha de 478 pontos do MediaPipe
const IRIS_A = 468
const IRIS_B = 473
const NOSE_TIP = 1
const MOUTH_A = 61
const MOUTH_B = 291

let landmarker = null
let session = null

export const loadSFace = async () => {
    if (landmarker && session) return
    // Sem SharedArrayBuffer no WebView: uma thread só
    ort.env.wasm.numThreads = 1
    ort.env.wasm.wasmPaths = {
        mjs: lib('ort/ort-wasm-simd-threaded.mjs'),
        wasm: lib('ort/ort-wasm-simd-threaded.wasm'),
    }
    ort.env.logLevel = 'error'
    const fileset = await FilesetResolver.forVisionTasks(lib('mediapipe/wasm'))
    landmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: lib('mediapipe/face_landmarker.task'), delegate: 'CPU' },
        runningMode: 'IMAGE',
        // 2 para saber quando há mais de uma pessoa na imagem
        numFaces: 2,
    })
    session = await ort.InferenceSession.create(lib('sface/face_recognition_sface_2021dec.onnx'), {
        executionProviders: ['wasm'],
        logSeverityLevel: 3,
    })
}

const crop = document.createElement('canvas')
crop.width = SIZE
crop.height = SIZE
const cropCtx = crop.getContext('2d', { willReadFrequently: true })

// Ordem do OpenCV: olho e canto da boca do lado esquerdo da imagem primeiro
const fivePoints = (landmarks, width, height) => {
    const px = i => [landmarks[i].x * width, landmarks[i].y * height]
    const byX = (a, b) => (a[0] <= b[0] ? [a, b] : [b, a])
    const [eyeLeft, eyeRight] = byX(px(IRIS_A), px(IRIS_B))
    const [mouthLeft, mouthRight] = byX(px(MOUTH_A), px(MOUTH_B))
    return [eyeLeft, eyeRight, px(NOSE_TIP), mouthLeft, mouthRight]
}

const toTensor = () => {
    const { data } = cropCtx.getImageData(0, 0, SIZE, SIZE)
    const plane = SIZE * SIZE
    const input = new Float32Array(3 * plane)
    for (let i = 0; i < plane; i++) {
        input[i] = data[i * 4]
        input[plane + i] = data[i * 4 + 1]
        input[2 * plane + i] = data[i * 4 + 2]
    }
    return new ort.Tensor('float32', input, [1, 3, SIZE, SIZE])
}

const normalize = vector => {
    const length = Math.hypot(...vector) || 1
    return Array.from(vector, value => value / length)
}

// Retorna quantos rostos foram achados e, se for exatamente um, a assinatura normalizada (128 números)
export const embedSFace = async canvas => {
    const start = performance.now()
    const result = landmarker.detect(canvas)
    const faces = result.faceLandmarks.length
    if (faces !== 1) return { faces, embedding: null, ms: performance.now() - start }

    const { a, b, tx, ty } = similarityTransform(fivePoints(result.faceLandmarks[0], canvas.width, canvas.height))
    cropCtx.setTransform(1, 0, 0, 1, 0, 0)
    cropCtx.fillStyle = '#000'
    cropCtx.fillRect(0, 0, SIZE, SIZE)
    cropCtx.setTransform(a, b, -b, a, tx, ty)
    cropCtx.drawImage(canvas, 0, 0)
    cropCtx.setTransform(1, 0, 0, 1, 0, 0)

    const output = await session.run({ [session.inputNames[0]]: toTensor() })
    const embedding = normalize(output[session.outputNames[0]].data)
    return { faces, embedding, ms: performance.now() - start }
}
