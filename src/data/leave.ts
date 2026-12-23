/** Prima di chiudere: vero se, uno dopo l'altro ed entro la scadenza, tutti dicono che non gli resta niente da salvare. */
export function allSaved(left: (() => Promise<number>)[], deadline: Promise<unknown>): Promise<boolean> {
  // In fila e non insieme: mentre il tavolo finisce la mano può arrivare un'altra risposta.
  const check = async () => {
    for (const count of left) if (await count() !== 0) return false
    return true
  }
  return Promise.race([check().catch(() => false), deadline.then(() => false)])
}
