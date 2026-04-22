export function formatBirr(value: number) {
  return `Birr ${Number(value ?? 0).toLocaleString()}`;
}
