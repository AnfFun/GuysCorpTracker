const goldFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 4 });

/** "1 380.5 g". */
export const gram = (x: number): string => `${goldFmt.format(x).replace(/,/g, '\u2009')} g`;
