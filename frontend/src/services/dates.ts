const numberFormat = new Intl.NumberFormat("pt-BR");

export function count(value: number) {
  return numberFormat.format(value);
}

export function formatDate(value: string, time = false) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    ...(time ? { timeStyle: "short" } : {}),
  }).format(new Date(value));
}

export function localDay(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}

export function dateBoundary(value: string, finish = false) {
  const date = new Date(`${value}T00:00:00`);
  if (finish) date.setDate(date.getDate() + 1);
  return date.toISOString();
}
