/** 日期与文本格式化 */

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function formatDate(d) {
  if (!d) return '';
  return String(d).slice(0, 10);
}

/** YYYY-MM-DD → "2026年3月" 分组标题 */
export function monthLabel(dateStr) {
  const s = formatDate(dateStr);
  if (!s) return '';
  const [y, m] = s.split('-');
  return `${y}年${parseInt(m, 10)}月`;
}

export function formatDateTime(d) {
  if (!d) return '';
  return String(d).replace('T', ' ').slice(0, 16);
}

export function fileSize(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

/** 秒 → mm:ss */
export function formatDuration(sec) {
  const s = Math.round(sec || 0);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
