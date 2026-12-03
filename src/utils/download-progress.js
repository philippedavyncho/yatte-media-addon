function formatBytes(value) {
  const units = ['o', 'Kio', 'Mio', 'Gio', 'Tio'];
  let size = Math.max(0, Number(value) || 0);
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++; }
  return `${size.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}

function formatDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

export function downloadProgressDescription(item) {
  const parts = [`${Math.min(100, Math.max(0, Number(item.progress) || 0)).toFixed(0)} %`, item.status];
  if (Number(item.downloadSpeedBytesPerSecond) > 0) parts.push(`${formatBytes(item.downloadSpeedBytesPerSecond)}/s`);
  if (Number.isFinite(Number(item.etaSeconds)) && item.etaSeconds !== null) parts.push(`reste ${formatDuration(item.etaSeconds)}`);
  return `Téléchargement · ${parts.join(' · ')}`;
}
