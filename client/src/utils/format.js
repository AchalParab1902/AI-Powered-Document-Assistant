// "Alice Smith" -> "AS"
export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

// 2516582 -> "2.4 MB"
export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** i;
  return `${value.toFixed(i === 0 || value >= 10 ? 0 : 1)} ${units[i]}`;
}

// "Today", "Yesterday", or "3 Dec 2026"
export function formatDate(isoDate) {
  const date = new Date(isoDate);
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const daysAgo = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// "just now", "5 minutes ago", "3 hours ago", then as formatDate
export function formatTimeAgo(isoDate) {
  const minutes = Math.floor((Date.now() - new Date(isoDate)) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 12 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return formatDate(isoDate);
}

export const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

// "Uploaded today", "Uploaded yesterday", or "Uploaded 3 Dec 2026"
export function formatUploadDate(isoDate) {
  const label = formatDate(isoDate);
  return `Uploaded ${/^\d/.test(label) ? label : label.toLowerCase()}`;
}
