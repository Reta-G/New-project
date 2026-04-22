export function toBusinessDate(value?: string | Date): Date {
  const date = value ? new Date(value) : new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

export function businessDateRange(value?: string | Date) {
  const start = toBusinessDate(value);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return { start, end };
}

export function formatSequence(prefix: string) {
  const now = new Date();
  const parts = [
    now.getFullYear().toString(),
    `${now.getMonth() + 1}`.padStart(2, '0'),
    `${now.getDate()}`.padStart(2, '0'),
    `${now.getHours()}`.padStart(2, '0'),
    `${now.getMinutes()}`.padStart(2, '0'),
    `${now.getSeconds()}`.padStart(2, '0'),
  ];

  return `${prefix}-${parts.join('')}`;
}
