function normalized(description) {
  return description.trim().toLowerCase().replace(/\s+/g, "");
}

// A matching wattage alone does not imply compatible equipment.
export function billOfQuantities(sizing, catalogue = []) {
  const { inverter, panels, battery } = sizing;
  const kva = inverter?.sizeKva ?? inverter?.size;
  if (
    ![kva, panels?.unitWp, battery?.kwhPerUnit].every(
      (n) => Number.isFinite(n) && n > 0,
    ) ||
    ![panels?.count, battery?.units].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    )
  )
    throw new Error(
      "This assessment lacks complete equipment ratings. Add the items manually.",
    );
  const requirements = [
    [kva + "kVA Inverter", 1],
    [panels.unitWp + "Wp Solar Panel", panels.count],
    [
      battery.kwhPerUnit === 4.8
        ? "100Ah/48V Lithium (LiFePO4) Battery"
        : battery.kwhPerUnit + "kWh Battery",
      battery.units,
    ],
    ["Installation & Labour", 1],
    ["Mounting hardware (lot)", 1],
    ["Cabling & protection (lot)", 1],
    ["Transport (lot)", 1],
  ];
  return requirements.map(([description, quantity]) => {
    const matches = catalogue.filter(
      (row) => normalized(row.description) === normalized(description),
    );
    return {
      description,
      quantity,
      unitPrice: matches.length === 1 ? Number(matches[0].price) : 0,
    };
  });
}
