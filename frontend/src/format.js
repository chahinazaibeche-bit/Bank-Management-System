export const money = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n || 0));

const parse = (s) => (s && s.length <= 10 ? new Date(`${s}T00:00:00`) : new Date(`${String(s).replace(' ', 'T')}Z`));
export const dateOnly = (s) => (s ? parse(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
export const dateTime = (s) => (s ? parse(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function daysLeft(startDate) {
  const today = new Date();
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = startDate.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - t0) / 86400000);
}

export function daysLabel(startDate, status) {
  if (status === 'started') return 'Started';
  const n = daysLeft(startDate);
  if (n <= 0) return 'Today';
  return n === 1 ? 'Tomorrow' : `In ${n} days`;
}
