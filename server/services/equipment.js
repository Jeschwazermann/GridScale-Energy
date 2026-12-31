import reference from "./victronData.js";
import { AppError } from "../utils/AppError.js";

export function check(ok, message) {
  if (!ok) throw new AppError(message, 400);
}
export function amount(v, min = 0, max = 1e9, whole = false) {
  check(
    Number.isFinite(v) &&
      v >= min &&
      v <= max &&
      (!whole || Number.isInteger(v)),
    "Expected " +
      (whole ? "a whole number" : "a number") +
      " between " +
      min +
      " and " +
      max +
      ".",
  );
  return v;
}
export function label(v, max = 100) {
  check(
    typeof v === "string" && v.trim() && v.length <= max,
    "Enter text up to " + max + " characters.",
  );
  return v.trim();
}
export function link(v) {
  const url = label(v, 500);
  check(
    URL.canParse(url) && new URL(url).protocol === "https:",
    "Use an HTTPS source.",
  );
  return url;
}
export const fields = {
  module: [
    "watts",
    "vmp",
    "imp",
    "voc",
    "isc",
    "vocPct",
    "lengthMm",
    "widthMm",
    "rearImp",
    "rearIsc",
  ],
  inverter: [
    "watts",
    "va",
    "surgeVA",
    "surgeWatts",
    "surgeSeconds",
    "pvWatts",
    "mpptMin",
    "mpptMax",
    "maxVoc",
    "trackers",
    "inputA",
    "iscA",
    "chargeA",
    "dischargeA",
    "bankV",
  ],
  battery: ["volts", "ah", "minV", "recommendedA", "maxA", "parallel", "bankV"],
};
const optional = [
  "surgeVA",
  "surgeWatts",
  "surgeSeconds",
  "lengthMm",
  "widthMm",
  "rearImp",
  "rearIsc",
  "iscA",
  "dischargeA",
];
export function validateModel(raw) {
  const { kind } = raw;
  check(Object.hasOwn(fields, kind), "Invalid model category.");
  const specs = {};
  for (const k of fields[kind]) {
    if (optional.includes(k) && raw.specs?.[k] == null) continue;
    specs[k] =
      k === "vocPct"
        ? amount(raw.specs?.[k], -1, -0.01)
        : amount(
            raw.specs?.[k],
            0.01,
            100000,
            ["parallel", "trackers"].includes(k),
          );
  }
  const s = specs;
  check(
    kind === "module"
      ? s.vmp < s.voc &&
          s.imp <= s.isc &&
          Math.abs(s.watts - s.vmp * s.imp) < 0.05 * s.watts &&
          (!s.rearImp || (s.rearImp >= s.imp && s.rearIsc >= s.rearImp))
      : kind === "inverter"
        ? s.mpptMin < s.mpptMax &&
          s.mpptMax <= s.maxVoc &&
          s.watts <= s.va &&
          (s.surgeVA >= s.va || s.surgeWatts >= s.watts) &&
          s.trackers <= 10
        : s.minV <= s.volts && s.recommendedA <= s.maxA && s.parallel <= 100,
    "Inconsistent electrical ratings.",
  );
  return {
    kind,
    name: label(raw.name),
    source: link(raw.source),
    specs,
    ready: true,
  };
}
export const seed = [];
const add = (kind, name, source, specs, ready = true) =>
  seed.push({
    key: name,
    name,
    kind,
    source,
    specs,
    ready,
    revision: "2026-12-25",
  });
const vicFields = {
  battery: ["volts", "ah"],
  inverter: ["bankV", "va", "chargeA", "transferA"],
  controller: ["maxVoc", "chargeA"],
  module: ["lengthMm", "widthMm", "watts", "vmp", "imp", "voc", "isc"],
  fuse: ["amps", "volts"],
};
for (const [kind, rows] of Object.entries(reference)) {
  const source =
    kind === "module"
      ? "https://www.victronenergy.com/upload/documents/Datasheet-BlueSolar-Monocrystalline-Panels-IT.pdf"
      : kind === "fuse"
        ? "https://www.victronenergy.com/upload/documents/Datasheet-Midi,-Mega-and-ANL-fuses,-and-fuse-holders-EN-.pdf"
        : "https://latam.victronenergy.com/wp-content/uploads/2026/01/Pricelist-Victron-2026-Q1-USD-C.pdf";
  for (const [sku, ...values] of rows)
    add(
      kind,
      "Victron " + sku,
      source,
      Object.fromEntries(vicFields[kind].map((k, i) => [k, values[i]])),
      false,
    );
}
function panels(file, suffix, vocPct, lengthMm, widthMm, rows) {
  for (const [watts, vmp, imp, voc, isc, rearImp, rearIsc] of rows)
    add(
      "module",
      "Jinko JKM" + watts + "N-" + suffix,
      "https://www.jinkosolar.com/uploads/" + file + ".pdf",
      {
        watts,
        vmp,
        imp,
        voc,
        isc,
        vocPct,
        lengthMm,
        widthMm,
        rearImp,
        rearIsc,
      },
    );
}
panels("JKM575-600N-72HL4-BDV-F9-EN", "72HL4-BDV", -0.25, 2278, 1134, [
  [575, 43.73, 13.15, 52.3, 13.89, 14.44, 15.19],
  [580, 43.88, 13.22, 52.5, 13.95, 14.57, 15.25],
  [585, 44.02, 13.29, 52.7, 14.01, 14.58, 15.31],
  [590, 44.17, 13.36, 52.9, 14.07, 14.64, 15.37],
  [595, 44.31, 13.43, 53.1, 14.13, 14.72, 15.43],
  [600, 44.45, 13.5, 53.3, 14.19, 14.78, 15.49],
]);
panels("6aac905e/JKM650-670N-66QL6-BDV-F4-EN", "66QL6-BDV", -0.24, 2382, 1134, [
  [650, 42.57, 15.27, 50.26, 15.98, 17.04, 17.8],
  [655, 42.7, 15.34, 50.44, 16.04, 17.1, 17.87],
  [660, 42.78, 15.43, 50.5, 16.14, 17.21, 17.98],
  [665, 42.85, 15.52, 50.55, 16.24, 17.32, 18.09],
  [670, 42.92, 15.61, 50.6, 16.34, 17.42, 18.2],
]);
panels("JKM420-440N-54HL4R-B-F3-EN", "54HL4R-B", -0.25, undefined, undefined, [
  [420, 32.16, 13.06, 38.74, 13.51],
  [425, 32.37, 13.13, 38.95, 13.58],
  [430, 32.58, 13.2, 39.16, 13.65],
  [435, 32.78, 13.27, 39.36, 13.72],
  [440, 32.99, 13.34, 39.57, 13.8],
]);
add(
  "inverter",
  "Growatt SPF 6000 ES Plus",
  "https://au.growatt.com/upload/file/SPF_6000_ES_Plus.pdf",
  {
    watts: 6000,
    va: 6000,
    surgeVA: 12000,
    pvWatts: 8000,
    mpptMin: 120,
    mpptMax: 450,
    maxVoc: 500,
    trackers: 2,
    inputA: 16,
    chargeA: 100,
    bankV: 48,
  },
);
seed.at(-1).market = {
  price: 545000,
  date: "2026-12-25",
  source:
    "https://www.thrillhouse.com.ng/shop/alternative-energy/inverters/hybrid-inverters/growatt-6kw-48vdc-spf-6000-es-8000w/",
};
for (const [i, watts] of [7000, 7600, 8000, 10000, 12000].entries()) {
  const chargeA = [175, 185, 185, 220, 250][i];
  add(
    "inverter",
    "Deye SUN-" + watts / 1000 + "K-SG06LP1-EU-CM3",
    "https://www.deyeinverter.com/deyeinverter/2026/05/08/BDatasheetSUN-7-12K-SG06LP1-EU-CM320260508en.pdf",
    {
      watts,
      va: Math.round(watts * 1.1),
      surgeWatts: 2 * watts,
      surgeSeconds: 10,
      pvWatts: watts * 1.6,
      mpptMin: 150,
      mpptMax: 425,
      maxVoc: 500,
      trackers: 3,
      inputA: 18,
      iscA: 27,
      chargeA,
      dischargeA: chargeA,
      bankV: 48,
    },
  );
}
add(
  "battery",
  "Deye SE-G5.1 Pro-B",
  "https://deyeess.com/wp-content/uploads/2025/12/Datasheet_SE-G5.1-Pro-B-250918.pdf",
  {
    volts: 51.2,
    ah: 100,
    minV: 43.2,
    recommendedA: 50,
    maxA: 100,
    parallel: 32,
    bankV: 48,
  },
);
// STC ratings in manufacturer table order, excluding NOCT columns.
function moduleRange(name, source, vocPct, lengthMm, rows) {
  for (const [watts, vmp, imp, voc, isc] of rows)
    add("module", name(watts), source, {
      watts,
      vmp,
      imp,
      voc,
      isc,
      vocPct,
      lengthMm,
      widthMm: 1134,
    });
}
moduleRange(
  (w) => `Canadian Solar CS6W-${w}MS`,
  "https://static.csisolar.com/wp-content/uploads/sites/2/2020/06/02130028/CS-Datasheet-HiKu6_CS6W-MS_v2.2_AU-30mm-frame.pdf#page=2",
  -0.26,
  2261,
  [
    [530, 40.9, 12.96, 48.8, 13.8],
    [535, 41.1, 13.02, 49, 13.85],
    [540, 41.3, 13.08, 49.2, 13.9],
    [545, 41.5, 13.14, 49.4, 13.95],
    [550, 41.7, 13.2, 49.6, 14],
    [555, 41.9, 13.25, 49.8, 14.05],
  ],
);
moduleRange(
  (w) => `LONGi LR5-72HPH-${w}M`,
  "https://static.longi.com/Hi_MO_5m_LR_5_72_HPH_540_560_M_35_35_and_15_G2_V16_b8597c604e.pdf#page=2",
  -0.265,
  2278,
  [
    [540, 41.65, 12.97, 49.5, 13.85],
    [545, 41.8, 13.04, 49.65, 13.92],
    [550, 41.95, 13.12, 49.8, 13.98],
    [555, 42.1, 13.19, 49.95, 14.04],
    [560, 42.25, 13.26, 50.1, 14.1],
  ],
);
moduleRange(
  (w) => `JA Solar JAM72S30-${w}/MR/1500V`,
  "https://www.jasolar.com/uploadfile/2023/0525/20230525053534178.pdf#page=2",
  -0.275,
  2278,
  [
    [530, 41.31, 12.83, 49.3, 13.72],
    [535, 41.47, 12.9, 49.45, 13.79],
    [540, 41.64, 12.97, 49.6, 13.86],
    [545, 41.8, 13.04, 49.75, 13.93],
    [550, 41.96, 13.11, 49.9, 14],
    [555, 42.11, 13.18, 50.02, 14.07],
  ],
);
// Cap load VA at rated watts for preliminary sizing. Grid export VA
// and short-duration peak VA are not continuous load ratings.
for (const [code, watts, pvWatts] of [
  [4836, 3600, 5400],
  [4840, 4000, 6000],
  [4846, 4600, 7000],
  [4860, 6000, 9000],
]) {
  add(
    "inverter",
    `SRNE HESP${code}S100-H`,
    "https://www.srnesolar.com/userfiles/files/2025/06/17/SRNE_HESP%20series%20EU_48V_3.6~6kW_230V_Single%20phase_Solar%20Hybrid%20Inverter_User%20Manual_V2.7%5B20250526%5D.pdf#page=57",
    {
      watts,
      va: watts,
      surgeVA: watts * 2,
      pvWatts,
      mpptMin: 120,
      mpptMax: 450,
      maxVoc: 500,
      trackers: 2,
      inputA: 16,
      iscA: 27,
      chargeA: 100,
      bankV: 48,
    },
  );
}
add(
  "battery",
  "Dyness DL5.0C",
  "https://www.dyness.com/Public/Uploads/uploadfile/files/20241023/DynessDL5.0CdatasheetEN.pdf#page=2",
  {
    volts: 51.2,
    ah: 100,
    minV: 44.8,
    recommendedA: 50,
    maxA: 100,
    parallel: 50,
    bankV: 48,
  },
);
add(
  "battery",
  "Pylontech US5000",
  "https://en.pylontech.com.cn/profile/upload/2024/09/25/RESS-Installation%20Manual-US5000%20US5000-B%205PMPA08-00219_V1.0_20240925124144A058.pdf#page=11",
  {
    volts: 48,
    ah: 100,
    minV: 43.5,
    recommendedA: 80,
    maxA: 100,
    parallel: 16,
    bankV: 48,
  },
);

// Reference only. Do not substitute a timed peak for a continuous limit
// or a charge-controller output rating for a tracker input limit.
add(
  "battery",
  "Felicity Solar LPBF48100-S",
  "https://www.felicitysolar.com/u_file/2311/16/file/LPBF-SSpecifications.pdf#page=4",
  { volts: 51.2, minV: 48, recommendedA: 50, parallel: 6 },
  false,
);
add(
  "inverter",
  "MUST PV18-5248 PRO",
  "https://www.mustpower.com/product/pv1800-pro-series-26-2kw/",
  { watts: 5200, surgeWatts: 10400, bankV: 48 },
  false,
);
add(
  "optimizer",
  "Huawei SUN2000-600W-P",
  "https://solar.huawei.com/-/media/Solar/attachment/pdf/eu/datasheet/SUN2000-600W-P.pdf",
  { watts: 600 },
  false,
);

export function catalogue(rows, now = Date.now()) {
  const models = new Map(seed.map((m) => [m.key, { ...m }]));
  for (const { id, model_key: key, data } of rows) {
    const old = models.get(key);
    if (data.model)
      models.set(key, { ...old, ...data.model, key, revision: id });
    else if (old)
      Object.assign(
        old,
        data.price ? { price: data.price } : { ...data, revision: id },
      );
  }
  return [...models.values()].map((m) => ({
    ...m,
    stale: !!m.market && now - Date.parse(m.market.date) > 30 * 86400000,
  }));
}
