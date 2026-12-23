/** Prima di chiudere: vero se ognuno, entro la scadenza, dice che non gli resta niente da salvare. */
export const allSaved = (left: Promise<number>[], deadline: Promise<unknown>): Promise<boolean> =>
  Promise.race([
    Promise.all(left).then((counts) => counts.every((count) => count === 0), () => false),
    deadline.then(() => false),
  ])
