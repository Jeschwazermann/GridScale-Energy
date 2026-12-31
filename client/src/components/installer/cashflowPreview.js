// Change only the diesel component of the baseline. Saved solar and loan
// totals already include running costs and scheduled battery replacements.
export function previewCashflow(yearly, rate, originalRate) {
  if (rate === originalRate) return yearly;
  let delta = 0;
  return yearly.map((row, index) => {
    delta +=
      yearly[0].annualDieselCost * (1 + rate / 100) ** index -
      row.annualDieselCost;
    const cumulativeBaselineCost = Math.round(
      row.cumulativeBaselineCost + delta,
    );
    return {
      ...row,
      cumulativeBaselineCost,
      cumulativeSavings: cumulativeBaselineCost - row.cumulativeSolarCost,
    };
  });
}
