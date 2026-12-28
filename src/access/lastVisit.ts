const relative = new Intl.RelativeTimeFormat('de', { numeric: 'auto' })

/** „heute“, „gestern“, „vor 5 Tagen“. Gezählt werden Kalendertage, nicht 24 Stunden. */
export function lastVisit(seen: string, now = new Date()): string {
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  return relative.format(Math.min(0, day(new Date(seen)) - day(now)), 'day')
}
