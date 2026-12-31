import { useRoll } from './motion';

/** A figure that rolls to its new value. */
export const Roll = ({ value, show }: { value: number; show: (n: number) => string }) => <>{show(useRoll(value))}</>;
