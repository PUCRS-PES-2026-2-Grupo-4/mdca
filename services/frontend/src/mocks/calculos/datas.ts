// Datas ISO (aaaa-mm-dd) em UTC, para não depender do fuso de quem roda.
export function paraData(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

export function paraIso(data: Date): string {
  return data.toISOString().slice(0, 10)
}

export function somarDias(iso: string, dias: number): string {
  const data = paraData(iso)
  data.setUTCDate(data.getUTCDate() + dias)

  return paraIso(data)
}

export function somarMesesNaData(iso: string, meses: number): string {
  const data = paraData(iso)
  data.setUTCMonth(data.getUTCMonth() + meses)

  return paraIso(data)
}
