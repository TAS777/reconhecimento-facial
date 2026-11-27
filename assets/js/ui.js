import { dateKey, formatDate, formatTime } from './attendance.js'

export const $ = id => document.getElementById(id)

const toastEl = $('toast')
let toastTimer = null

export const toast = (message, duration = 2800) => {
    toastEl.textContent = message
    toastEl.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration)
}

export const escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]))

export const formatDateTime = iso => {
    const date = new Date(iso)
    return `${formatDate(dateKey(date))} às ${formatTime(date)}`
}
