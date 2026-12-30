// Dates en jours calendaires "YYYY-MM-DD" (l'export FitNotes ne contient pas d'heure).
// Les calculs passent par UTC pour ignorer les changements d'heure.

const pad = n => String(n).padStart(2, "0");

function fromUTC(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function toUTC(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

// Date locale de l'appareil -> "YYYY-MM-DD"
function isoOf(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isValid(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && fromUTC(toUTC(iso)) === iso;
}

function addDays(iso, n) {
  return fromUTC(toUTC(iso) + n * 86400000);
}

// a - b, en jours
function diffDays(a, b) {
  return Math.round((toUTC(a) - toUTC(b)) / 86400000);
}

// 0 = lundi ... 6 = dimanche
function dayIndex(iso) {
  return (new Date(toUTC(iso)).getUTCDay() + 6) % 7;
}

function mondayOf(iso) {
  return addDays(iso, -dayIndex(iso));
}

function isoWeek(iso) {
  const d = new Date(toUTC(iso));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
}

module.exports = { isoOf, isValid, addDays, diffDays, dayIndex, mondayOf, isoWeek };
