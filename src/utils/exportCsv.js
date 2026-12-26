function csvCell(value) {
  const safeValue = String(value ?? '').replace(/^[=+\-@](?!\d)/, "'$&").replace(/"/g, '""');
  return `"${safeValue}"`;
}

export function exportRowsToCsv(filename, headers, rows) {
  const content = [headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n');
  const blob = new Blob(['\ufeff', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
