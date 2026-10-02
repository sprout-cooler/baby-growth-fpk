/** 月龄计算与展示 */
export function ageInMonths(birthday, at = new Date()) {
  if (!birthday) return 0;
  const b = new Date(birthday + 'T00:00:00');
  let months = (at.getFullYear() - b.getFullYear()) * 12 + (at.getMonth() - b.getMonth());
  if (at.getDate() < b.getDate()) months--;
  return Math.max(months, 0);
}

/** 友好展示：3 个月 → "3个月"；15 个月 → "1岁3个月" */
export function formatAge(months) {
  if (months < 12) return `${months}个月`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y}岁${m}个月` : `${y}岁`;
}

/** 距离出生天数 */
export function daysSince(birthday, at = new Date()) {
  const b = new Date(birthday + 'T00:00:00');
  return Math.max(Math.floor((at - b) / 86400000), 0);
}
