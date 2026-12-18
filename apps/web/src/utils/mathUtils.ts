export const round = (number: number, decimalplaces: number): number => {
  const multiplier = 10 ** decimalplaces;
  return Math.round(number * multiplier) / multiplier;
};
