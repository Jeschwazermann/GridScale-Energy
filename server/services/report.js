import { reportDocument } from "../templates/energyReport.js";
export { reportDocument };
import PdfPrinter from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts.js";
import { computeComparison } from "../controllers/calculatorController.js";
import { sizeSystem } from "./sizingService.js";
import { AppError } from "../utils/AppError.js";

export function reportSnapshot(input) {
  const fail = () => {
    throw new AppError("Provide complete, positive load and cost inputs.", 400);
  };
  if (!Array.isArray(input?.appliances) || input.appliances.length > 50) fail();
  const appliances = input.appliances.map((a) => {
    if (
      !a ||
      ![a.power, a.hours, a.units].every(Number.isFinite) ||
      !Number.isInteger(a.units)
    )
      fail();
    return {
      name: typeof a.name === "string" ? a.name.trim().slice(0, 100) : "",
      power: a.power,
      hours: a.hours,
      units: a.units,
      days: 365,
    };
  });
  const inputs = { appliances };
  for (const key of [
    "capex",
    "lifespan",
    "gridHours",
    "gridTariff",
    "fuelPrice",
    "efficiency",
    "genHours",
  ]) {
    if (input[key] === undefined) continue;
    if (!Number.isFinite(input[key]) || input[key] < 0 || input[key] > 1e12)
      fail();
    inputs[key] = input[key];
  }
  if (
    !Number.isInteger(inputs.lifespan) ||
    inputs.lifespan > 50 ||
    inputs.efficiency < 0.001
  )
    fail();
  const result = computeComparison(inputs);
  const { effectiveDailyKWh, peakLoadKw } = result.energy;
  if (!(effectiveDailyKWh > 0)) fail();
  const sizing = sizeSystem(effectiveDailyKWh, { peakLoadKw });
  return {
    version: 1,
    assessedAt: new Date().toISOString(),
    inputs,
    result,
    sizing,
  };
}

const printer = new PdfPrinter({
  Roboto: {
    normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
    bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
  },
});

export async function makeReport(snapshot) {
  const doc = printer.createPdfKitDocument(reportDocument(snapshot));
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.once("error", reject);
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    doc.end();
  });
}
