// Prova de vida: pede movimentos aleatórios que uma foto não consegue fazer.
// Usa só a geometria do rosto: nenhuma expressão, idade ou gênero é analisado (minimização de dados).
// As medidas usam os 68 pontos do rosto no quadro original da câmera (sem espelhamento).

const YAW_TURN = 0.3
const YAW_CENTER = 0.12
const MOUTH_OPEN = 0.3
const STEP_TIMEOUT_MS = 7000

const CHALLENGES = {
    left: { text: 'Vire o rosto para a sua esquerda', check: m => m.yaw > YAW_TURN },
    right: { text: 'Vire o rosto para a sua direita', check: m => m.yaw < -YAW_TURN },
    mouth: { text: 'Abra a boca', check: m => m.mouth > MOUTH_OPEN },
}

const CENTER = { text: 'Olhe de frente para a câmera', check: m => Math.abs(m.yaw) < YAW_CENTER }

const shuffle = list => {
    const copy = [...list]
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

export const measure = result => {
    const p = result.landmarks.positions
    // 36 e 45: cantos externos dos olhos; 30: ponta do nariz; 62 e 66: centro interno dos lábios
    const eyeDistance = distance(p[36], p[45]) || 1
    const eyeMiddle = (p[36].x + p[45].x) / 2
    return {
        yaw: (p[30].x - eyeMiddle) / eyeDistance,
        mouth: distance(p[62], p[66]) / eyeDistance,
    }
}

// Sorteia 2 desafios e termina sempre olhando de frente, para confirmar a identidade
export const createSession = (person, count = 2) => {
    const steps = shuffle(Object.keys(CHALLENGES)).slice(0, count).map(key => CHALLENGES[key])
    steps.push(CENTER)
    return { person, steps, index: 0, startedAt: performance.now(), timeout: steps.length * STEP_TIMEOUT_MS }
}

export const currentStep = session => session.steps[session.index]

export const isExpired = session => performance.now() - session.startedAt > session.timeout

// Retorna 'wait', 'next', 'done' ou 'mismatch'
export const advance = (session, result, identifiedPersonId) => {
    if (identifiedPersonId && identifiedPersonId !== session.person.id) return 'mismatch'
    const step = currentStep(session)
    if (!step.check(measure(result))) return 'wait'
    const isLast = session.index === session.steps.length - 1
    if (isLast) {
        // No passo final o rosto está de frente, então o reconhecimento precisa confirmar a pessoa
        return identifiedPersonId === session.person.id ? 'done' : 'wait'
    }
    session.index++
    return 'next'
}
