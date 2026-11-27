// Alinhamento de rosto para o SFace, igual ao FaceRecognizerSF::alignCrop do OpenCV:
// os 5 pontos do rosto são levados aos pontos de referência de um recorte 112x112.

export const ALIGN_SIZE = 112

export const REFERENCE_POINTS = [
    [38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041],
]

// Transformação de semelhança por mínimos quadrados (rotação + escala + translação, sem reflexão).
// Resultado: x' = a·x − b·y + tx ; y' = b·x + a·y + ty
export const similarityTransform = (src, dst = REFERENCE_POINTS) => {
    const mean = points => points.reduce((m, p) => [m[0] + p[0] / points.length, m[1] + p[1] / points.length], [0, 0])
    const [pmx, pmy] = mean(src)
    const [qmx, qmy] = mean(dst)
    let re = 0
    let im = 0
    let norm = 0
    src.forEach(([px, py], i) => {
        const x = px - pmx
        const y = py - pmy
        const u = dst[i][0] - qmx
        const v = dst[i][1] - qmy
        re += u * x + v * y
        im += v * x - u * y
        norm += x * x + y * y
    })
    const a = re / norm
    const b = im / norm
    return { a, b, tx: qmx - (a * pmx - b * pmy), ty: qmy - (b * pmx + a * pmy) }
}

export const applyTransform = ({ a, b, tx, ty }, [x, y]) => [a * x - b * y + tx, b * x + a * y + ty]
