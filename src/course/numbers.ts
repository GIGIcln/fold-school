/** Numeri come si scrivono in italiano: 1.326 e 19,1%. */
export const num = (value: number, digits = 0): string =>
  value.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' }).replace('-', '−')

export const pct = (share: number, digits = 1): string => `${num(share * 100, digits)}%`
