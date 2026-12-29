import { availableParallelism } from 'node:os';

/** The cores that checks may use: all of them, or fewer on a computer that lends only some, see `lendComputer.sh`. */
export const countCores = (): number =>
    Number(process.env.ENTAILORMENT_CORES ?? availableParallelism());
