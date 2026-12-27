/** Petites fonctions utilitaires partagées par l’interface. */

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  if (index === 0) return `${Math.round(bytes)} o`;
  const value = bytes / (1024 ** index);
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(value)} ${units[index]}`;
}

export function formatNumber(value, maxFractionDigits = 0) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: maxFractionDigits }).format(value);
}

export function formatDimensions(dims) {
  if (!dims) return '—';
  const part = (value) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
  return `${part(dims.width)} × ${part(dims.depth)} × ${part(dims.height)} mm`;
}

export function formatTriangles(count) {
  if (!Number.isFinite(count)) return '—';
  return formatNumber(count, 0);
}

/** Date relative courte : « à l’instant », « il y a 5 min », « hier »… */
export function relativeTime(input, now = Date.now()) {
  if (input === null || input === undefined) return '—';
  const time = new Date(input).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = now - time;
  if (diff < 45_000) return 'à l’instant';
  if (diff < 3_600_000) return `il y a ${Math.max(1, Math.round(diff / 60_000))} min`;
  if (diff < 86_400_000) return `il y a ${Math.floor(diff / 3_600_000)} h`;
  if (diff < 172_800_000) return 'hier';
  if (diff < 604_800_000) return `il y a ${Math.floor(diff / 86_400_000)} j`;
  const date = new Date(time);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString('fr-FR', sameYear
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Date lisible pour l’inspecteur : « Aujourd’hui · 14:32 », « Hier · 09:15 », « 12 déc. 2026 ». */
export function formatDateTime(input, now = Date.now()) {
  const date = new Date(input);
  if (!Number.isFinite(date.getTime())) return '—';
  const today = new Date(now);
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(today) - startOfDay(date)) / 86_400_000);
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (days === 0) return `Aujourd’hui · ${time}`;
  if (days === 1) return `Hier · ${time}`;
  const sameYear = date.getFullYear() === today.getFullYear();
  const day = date.toLocaleDateString('fr-FR', sameYear
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
  return day;
}

export function plural(count, singular, pluralForm = `${singular}s`) {
  return `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;
}

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
