const dateKey = (d = Date.now()) => new Date(d + 19800000).toISOString().slice(0, 10);
const offset = (date: string, n: number) => new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
class TestingInputError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "ProjectInputError";
  }
}
function requireThat(condition: unknown, msg: string): asserts condition {
  if (!condition) throw new TestingInputError(msg);
}

export type PanelKey =
  | "physical"
  | "chemical"
  | "biological"
  | "toxic"
  | "monthly_comprehensive"
  | "radioactive"
  | "acute_dermatological"
  | "sub_acute_dermatological"
  | "skin_sensitization"
  | "oecd_487"
  | "oecd_473"
  | "oecd_471";

export type ValueType = "numeric" | "descriptive" | "qualitative" | "qualified";
export type ValueState = "reported" | "missing" | "not_tested";
export type PanelStatus = "Draft" | "Submitted" | "Returned" | "Reviewed";
export type ScheduleStatus =
  | "disabled"
  | "scheduled"
  | "due"
  | "overdue"
  | "collected"
  | "submitted"
  | "returned"
  | "reviewed";

export type ParameterDef = {
  id: string;
  label: string;
  defaultUnit: string;
  valueType: ValueType;
  placeholder: string;
};

export type PanelDef = {
  key: PanelKey;
  label: string;
  pdfLabel: string;
  group: "BIS 10500:2012" | "Comprehensive" | "Dermal & Toxicology";
  isLabPanel: boolean;
  isOptional: boolean;
  requiresReportToSubmit: boolean;
  approxM1to4: number;
  approxM5to6: number;
  scheduleSummary: string;
  parameters: ParameterDef[];
};

export const WATER_STREAMS = ["Treated grey water", "Grey water inlet"] as const;

export const OPTIONAL_PANEL_KEYS: PanelKey[] = ["oecd_487", "oecd_473", "oecd_471"];

export const TATA_PANELS: PanelDef[] = [
  {
    key: "physical",
    label: "Physical / Core Parameters",
    pdfLabel: "Physical (Core Parameters)",
    group: "BIS 10500:2012",
    isLabPanel: false,
    isOptional: false,
    requiresReportToSubmit: false,
    approxM1to4: 120,
    approxM5to6: 24,
    scheduleSummary: "M1–4: Daily (~30/mo, 120) · M5–6: 3/wk (~12/mo, 24)",
    parameters: [
      { id: "colour", label: "Colour", defaultUnit: "Hazen", valueType: "descriptive", placeholder: "e.g. 5 or Colourless" },
      { id: "odour", label: "Odour", defaultUnit: "", valueType: "descriptive", placeholder: "e.g. Agreeable" },
      { id: "ph", label: "pH", defaultUnit: "pH units", valueType: "numeric", placeholder: "e.g. 7.2" },
      { id: "turbidity", label: "Turbidity", defaultUnit: "NTU", valueType: "numeric", placeholder: "e.g. 1.8" },
      { id: "tss", label: "TSS", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 4" },
    ],
  },
  {
    key: "chemical",
    label: "Chemical",
    pdfLabel: "Chemical",
    group: "BIS 10500:2012",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 48,
    approxM5to6: 8,
    scheduleSummary: "M1–4: 3/wk (~12/mo, 48) · M5–6: 1/wk (~4/mo, 8)",
    parameters: [
      { id: "bod", label: "BOD", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 4 or <2" },
      { id: "cod", label: "COD", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 18" },
      { id: "tds", label: "TDS", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 310" },
      { id: "oil_grease", label: "Oil & grease", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <1 or Not detected" },
      { id: "chloride", label: "Chloride", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 42" },
      { id: "sulphate", label: "Sulphate", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 28" },
      { id: "nitrates", label: "Nitrates", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 6.5" },
      { id: "total_alkalinity", label: "Total Alkalinity", defaultUnit: "mg/L", valueType: "numeric", placeholder: "e.g. 110" },
      { id: "fluoride", label: "Fluoride", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. 0.4 or <0.1" },
      { id: "phenolic_compounds", label: "Phenolic compounds", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <0.001 or Not detected" },
      { id: "total_ammonia", label: "Total ammonia", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. 0.2 or <0.05" },
    ],
  },
  {
    key: "biological",
    label: "Biological",
    pdfLabel: "Biological",
    group: "BIS 10500:2012",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 48,
    approxM5to6: 8,
    scheduleSummary: "M1–4: 3/wk (~12/mo, 48) · M5–6: 1/wk (~4/mo, 8)",
    parameters: [
      { id: "total_coliforms", label: "Total Coliforms", defaultUnit: "MPN/100mL", valueType: "qualified", placeholder: "e.g. <2 or Not detected" },
      { id: "e_coli", label: "E. coli", defaultUnit: "MPN/100mL", valueType: "qualitative", placeholder: "e.g. Absent or <1" },
    ],
  },
  {
    key: "toxic",
    label: "Toxic substances",
    pdfLabel: "Toxic substances",
    group: "BIS 10500:2012",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 32,
    approxM5to6: 4,
    scheduleSummary: "M1–4: 2/wk (~8/mo, 32) · M5–6: 2/mo (4)",
    parameters: [
      { id: "lead", label: "Lead", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <0.005" },
      { id: "arsenic", label: "Arsenic", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <0.005" },
      { id: "chromium", label: "Chromium", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <0.01" },
      { id: "mercury", label: "Mercury", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <0.001" },
      { id: "cadmium", label: "Cadmium", defaultUnit: "mg/L", valueType: "qualified", placeholder: "e.g. <0.002" },
    ],
  },
  {
    key: "radioactive",
    label: "Radioactive substances",
    pdfLabel: "Radioactive substances",
    group: "BIS 10500:2012",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 2,
    approxM5to6: 1,
    scheduleSummary: "One time in M1, M4, and M6 (3 total)",
    parameters: [
      { id: "alpha_emitters", label: "Alpha emitters", defaultUnit: "Bq/L", valueType: "qualified", placeholder: "e.g. <0.05" },
      { id: "beta_emitters", label: "Beta emitters", defaultUnit: "Bq/L", valueType: "qualified", placeholder: "e.g. <0.1" },
    ],
  },
  {
    key: "monthly_comprehensive",
    label: "Monthly Comprehensive Test",
    pdfLabel: "Monthly Comprehensive Test",
    group: "Comprehensive",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 4,
    approxM5to6: 2,
    scheduleSummary: "Monthly in M1–6 (6 total) · Links supporting samples",
    parameters: [],
  },
  {
    key: "acute_dermatological",
    label: "Acute Dermatological Test",
    pdfLabel: "Acute Dermatological Test",
    group: "Dermal & Toxicology",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 3,
    approxM5to6: 0,
    scheduleSummary: "Monthly in M2, M3, M4 (3 total)",
    parameters: [
      { id: "acute_dermal_result", label: "Acute Dermatological Test", defaultUnit: "", valueType: "qualitative", placeholder: "Lab report finding / observation" },
    ],
  },
  {
    key: "sub_acute_dermatological",
    label: "Sub-Acute Dermatological Test",
    pdfLabel: "Sub-Acute Dermatological Test",
    group: "Dermal & Toxicology",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 1,
    approxM5to6: 0,
    scheduleSummary: "One time in M4 (1 total)",
    parameters: [
      { id: "sub_acute_dermal_result", label: "Sub-Acute Dermatological Test", defaultUnit: "", valueType: "qualitative", placeholder: "Lab report finding / observation" },
    ],
  },
  {
    key: "skin_sensitization",
    label: "Skin Sensitization Test",
    pdfLabel: "Skin Sensitization Test",
    group: "Dermal & Toxicology",
    isLabPanel: true,
    isOptional: false,
    requiresReportToSubmit: true,
    approxM1to4: 3,
    approxM5to6: 0,
    scheduleSummary: "Monthly in M2, M3, M4 (3 total)",
    parameters: [
      { id: "skin_sensitization_result", label: "Skin Sensitization Test", defaultUnit: "", valueType: "qualitative", placeholder: "Lab report finding / observation" },
    ],
  },
  {
    key: "oecd_487",
    label: "In-vitro Micronucleus (OECD 487)",
    pdfLabel: "In-vitro Micronucleus test in mammalian cell (OECD 487)",
    group: "Dermal & Toxicology",
    isLabPanel: true,
    isOptional: true,
    requiresReportToSubmit: true,
    approxM1to4: 3,
    approxM5to6: 0,
    scheduleSummary: "Optional · Monthly in M2, M3, M4 when enabled (3 total)",
    parameters: [
      { id: "oecd_487_result", label: "In-vitro Micronucleus (OECD 487)", defaultUnit: "", valueType: "qualitative", placeholder: "Lab report finding / observation" },
    ],
  },
  {
    key: "oecd_473",
    label: "In-vitro Chromosomal Aberration (OECD 473)",
    pdfLabel: "In-vitro Chromosomal Aberration in mammalian cell (OECD 473)",
    group: "Dermal & Toxicology",
    isLabPanel: true,
    isOptional: true,
    requiresReportToSubmit: true,
    approxM1to4: 3,
    approxM5to6: 0,
    scheduleSummary: "Optional · Monthly in M2, M3, M4 when enabled (3 total)",
    parameters: [
      { id: "oecd_473_result", label: "In-vitro Chromosomal Aberration (OECD 473)", defaultUnit: "", valueType: "qualitative", placeholder: "Lab report finding / observation" },
    ],
  },
  {
    key: "oecd_471",
    label: "Bacterial Reverse Mutation / AMES (OECD 471)",
    pdfLabel: "Bacterial Reverse mutation (AMES) test (OECD 471)",
    group: "Dermal & Toxicology",
    isLabPanel: true,
    isOptional: true,
    requiresReportToSubmit: true,
    approxM1to4: 3,
    approxM5to6: 0,
    scheduleSummary: "Optional · Monthly in M2, M3, M4 when enabled (3 total)",
    parameters: [
      { id: "oecd_471_result", label: "Bacterial Reverse Mutation / AMES (OECD 471)", defaultUnit: "", valueType: "qualitative", placeholder: "Lab report finding / observation" },
    ],
  },
];

export const PANEL_MAP = new Map<PanelKey, PanelDef>(TATA_PANELS.map((p) => [p.key, p]));

export type TestingPlan = {
  id: string;
  projectName: string;
  version: number;
  status: "draft" | "active" | "superseded";
  pilotStart: string;
  coreMappingConfirmed: boolean;
  coreMappingLabel: string;
  optionalTests: Record<string, boolean>;
  units: Record<string, string>;
  createdBy: string;
  confirmedBy?: string;
  confirmedAt?: string;
  createdAt: string;
};

export type ScheduleItem = {
  id: string;
  projectName: string;
  planId: string;
  planVersion: number;
  panelKey: PanelKey;
  projectMonth: number;
  slotIndex: number;
  scheduledDate: string;
  dueStart: string;
  dueEnd: string;
  isOptional: boolean;
  enabled: boolean;
  confirmedBy?: string;
  confirmedAt?: string;
  status?: ScheduleStatus;
  panelResultId?: string;
};

export type ParameterReadingInput = {
  parameterId: string;
  parameterLabel: string;
  valueState: ValueState;
  valueType: ValueType;
  reportedValue: string | null;
  numericValue: number | null;
  unit: string;
  qualifier: string;
  method: string;
  detectionLimit: string;
  sortOrder: number;
};

export type EvidenceItem = {
  id: string;
  panelResultId: string;
  revision: number;
  storageKey: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
};

export type ReviewHistoryItem = {
  id: string;
  panelResultId: string;
  revision: number;
  action: string;
  actorId: string;
  actorAt: string;
  notes?: string;
  snapshot: Record<string, unknown>;
};

export type PanelResult = {
  id: string;
  sampleId: string;
  scheduleItemId?: string;
  planVersion: number;
  panelKey: PanelKey;
  status: PanelStatus;
  revision: number;
  isLabPanel: boolean;
  labName: string;
  reportRef: string;
  dispatchedAt?: string;
  receivedAt?: string;
  transportConditions: string;
  transportDeviations: string;
  linkedSampleIds: string[];
  summaryNote: string;
  submittedBy?: string;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  readings: ParameterReadingInput[];
  evidence: EvidenceItem[];
  history: ReviewHistoryItem[];
};

export type WaterSample = {
  id: string;
  planVersion: number;
  sampleCode: string;
  collectedDate: string;
  collectedTime: string;
  samplingPoint: string;
  waterStream: string;
  collectorId: string;
  isUnscheduled: boolean;
  notes: string;
  createdBy: string;
  createdAt: string;
  panels: PanelResult[];
};

export type TestingPayload = {
  activePlan: TestingPlan | null;
  plans: TestingPlan[];
  schedule: ScheduleItem[];
  samples: WaterSample[];
  summary: {
    byMonth: Array<{
      month: number;
      start: string;
      end: string;
      planned: number;
      collected: number;
      submitted: number;
      reviewed: number;
      overdue: number;
    }>;
    byPanel: Array<{
      panelKey: PanelKey;
      label: string;
      approxTotal: number;
      planned: number;
      collected: number;
      submitted: number;
      reviewed: number;
      overdue: number;
      enabled: boolean;
    }>;
    totals: { planned: number; collected: number; submitted: number; reviewed: number; overdue: number };
  };
  today: string;
  panels: PanelDef[];
};

export function defaultUnitsMap(): Record<string, string> {
  const units: Record<string, string> = {};
  for (const panel of TATA_PANELS) {
    for (const param of panel.parameters) {
      units[param.id] = param.defaultUnit;
    }
  }
  return units;
}

export function defaultOptionalTestsMap(): Record<string, boolean> {
  return { oecd_487: false, oecd_473: false, oecd_471: false };
}

/**
 * Generates the 6-month TATA pilot schedule in IST using 30-day project months
 * so M1–4 match 30 days/month (120 daily physical, 12/mo chemical & biological,
 * 8/mo toxic) and M5–6 match 3/wk physical (24), 1/wk chemical & biological (8), 2/mo toxic (4).
 */
export function generateScheduleItems(plan: TestingPlan): ScheduleItem[] {
  const items: ScheduleItem[] = [];
  const start = plan.pilotStart;
  requireThat(/^\d{4}-\d\d-\d\d$/.test(start) && offset(start, 0) === start, "Invalid pilot start date.");

  const pushItem = (
    panelKey: PanelKey,
    month: number,
    slotIndex: number,
    dayOffsetInMonth: number,
    dueDaysWindow: number,
    isOptional = false,
    enabled = true,
  ) => {
    const monthStart = offset(start, (month - 1) * 30);
    const scheduledDate = offset(monthStart, dayOffsetInMonth);
    const dueStart = scheduledDate;
    const dueEnd = offset(scheduledDate, dueDaysWindow);
    items.push({
      id: `${plan.id}_${panelKey}_m${month}_${slotIndex}`,
      projectName: plan.projectName,
      planId: plan.id,
      planVersion: plan.version,
      panelKey,
      projectMonth: month,
      slotIndex,
      scheduledDate,
      dueStart,
      dueEnd,
      isOptional,
      enabled,
      confirmedBy: plan.confirmedBy,
      confirmedAt: plan.confirmedAt,
    });
  };

  for (let m = 1; m <= 6; m++) {
    const isM1to4 = m <= 4;

    // 1. Physical / Core Parameters
    if (isM1to4) {
      for (let d = 0; d < 30; d++) pushItem("physical", m, d + 1, d, 0);
    } else {
      // 3/week across 4 weeks = 12 per month
      const days3wk = [0, 2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25];
      days3wk.forEach((d, idx) => pushItem("physical", m, idx + 1, d, 1));
    }

    // 2. Chemical & Biological (counted separately)
    if (isM1to4) {
      const days3wk = [0, 2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25];
      days3wk.forEach((d, idx) => {
        pushItem("chemical", m, idx + 1, d, 1);
        pushItem("biological", m, idx + 1, d, 1);
      });
    } else {
      const days1wk = [1, 8, 15, 22];
      days1wk.forEach((d, idx) => {
        pushItem("chemical", m, idx + 1, d, 3);
        pushItem("biological", m, idx + 1, d, 3);
      });
    }

    // 3. Toxic substances
    if (isM1to4) {
      const days2wk = [1, 4, 8, 11, 15, 18, 22, 25];
      days2wk.forEach((d, idx) => pushItem("toxic", m, idx + 1, d, 2));
    } else {
      const days2mo = [6, 20];
      days2mo.forEach((d, idx) => pushItem("toxic", m, idx + 1, d, 4));
    }

    // 4. Monthly Comprehensive Test (M1–6)
    pushItem("monthly_comprehensive", m, 1, 25, 4);

    // 5. Radioactive substances (M1, M4, M6)
    if (m === 1 || m === 4 || m === 6) {
      pushItem("radioactive", m, 1, 14, 6);
    }

    // 6. Dermal & Toxicology (M2, M3, M4; Sub-Acute M4 only)
    if (m >= 2 && m <= 4) {
      pushItem("acute_dermatological", m, 1, 15, 6);
      pushItem("skin_sensitization", m, 1, 16, 6);
      if (m === 4) {
        pushItem("sub_acute_dermatological", m, 1, 18, 6);
      }
      for (const optKey of OPTIONAL_PANEL_KEYS) {
        pushItem(optKey, m, 1, 17, 6, true, !!plan.optionalTests[optKey]);
      }
    }
  }

  return items;
}

/**
 * Parses a raw parameter entry while keeping missing, not_tested, and zero distinct.
 */
export function parseParameterReading(
  def: ParameterDef,
  raw: {
    valueState?: string;
    reportedValue?: string;
    unit?: string;
    qualifier?: string;
    method?: string;
    detectionLimit?: string;
  },
  sortOrder: number,
  confirmedUnit?: string,
): ParameterReadingInput {
  const state = (raw.valueState || "reported") as ValueState;
  requireThat(["reported", "missing", "not_tested"].includes(state), `Invalid state for ${def.label}.`);
  const unit = (raw.unit ?? confirmedUnit ?? def.defaultUnit).trim().slice(0, 48);
  const method = (raw.method || "").trim().slice(0, 160);
  const detectionLimit = (raw.detectionLimit || "").trim().slice(0, 80);

  if (state === "missing" || state === "not_tested") {
    return {
      parameterId: def.id,
      parameterLabel: def.label,
      valueState: state,
      valueType: def.valueType,
      reportedValue: null,
      numericValue: null,
      unit,
      qualifier: "",
      method,
      detectionLimit,
      sortOrder,
    };
  }

  const text = (raw.reportedValue ?? "").trim().slice(0, 255);
  requireThat(text.length > 0, `Enter a value for ${def.label} or mark it Missing / Not tested.`);
  requireThat(!/^(nan|infinity|-infinity|\+infinity)$/i.test(text), `Enter a valid value for ${def.label}.`);

  const NON_NEGATIVE_PARAMS = new Set([
    "ph", "turbidity", "tss", "bod", "cod", "tds", "oil_grease",
    "chloride", "sulphate", "nitrates", "total_alkalinity", "fluoride",
    "phenolic_compounds", "total_ammonia", "total_coliforms",
    "lead", "arsenic", "chromium", "mercury", "cadmium",
    "alpha_emitters", "beta_emitters",
  ]);

  let qualifier = (raw.qualifier || "").trim().slice(0, 32);
  let numericValue: number | null = null;
  let valueType: ValueType = def.valueType;

  const qualMatch = text.match(/^(<=|>=|<|>)\s*(-?\d+(?:\.\d+)?)$/);
  if (qualMatch) {
    const parsedNum = Number(qualMatch[2]);
    requireThat(Number.isFinite(parsedNum), `Enter a valid numeric value for ${def.label}.`);
    if (NON_NEGATIVE_PARAMS.has(def.id)) {
      requireThat(parsedNum >= 0, `${def.label} cannot be negative.`);
    }
    if (def.id === "ph") {
      requireThat(parsedNum >= 0 && parsedNum <= 14, "pH must be between 0 and 14.");
    }
    qualifier = qualifier || qualMatch[1];
    numericValue = parsedNum;
    valueType = "qualified";
  } else if (/^-?\d+(?:\.\d+)?$/.test(text)) {
    const parsedNum = Number(text);
    requireThat(Number.isFinite(parsedNum), `Enter a valid numeric value for ${def.label}.`);
    if (NON_NEGATIVE_PARAMS.has(def.id)) {
      requireThat(parsedNum >= 0, `${def.label} cannot be negative.`);
    }
    if (def.id === "ph") {
      requireThat(parsedNum >= 0 && parsedNum <= 14, "pH must be between 0 and 14.");
    }
    numericValue = parsedNum;
    if (!qualifier) valueType = "numeric";
  } else if (/^(not detected|nd|absent|present|below detection|bdl)$/i.test(text)) {
    if (def.id === "ph") {
      throw new TestingInputError("Enter a numeric pH reading between 0 and 14.");
    }
    qualifier = qualifier || text;
    valueType = "qualitative";
  } else if (def.valueType === "numeric") {
    throw new TestingInputError(`Enter a valid numeric value for ${def.label} (or mark Missing / Not tested).`);
  } else {
    valueType = def.valueType;
  }

  return {
    parameterId: def.id,
    parameterLabel: def.label,
    valueState: "reported",
    valueType,
    reportedValue: text,
    numericValue: numericValue !== null && Number.isFinite(numericValue) ? numericValue : null,
    unit,
    qualifier,
    method,
    detectionLimit,
    sortOrder,
  };
}

export function computeScheduleStatus(
  item: ScheduleItem,
  linkedResult: PanelResult | undefined,
  today = dateKey(),
): ScheduleStatus {
  if (!item.enabled) return "disabled";
  if (linkedResult) {
    if (linkedResult.status === "Reviewed") return "reviewed";
    if (linkedResult.status === "Returned") return "returned";
    if (linkedResult.status === "Submitted") return "submitted";
    return "collected";
  }
  if (today > item.dueEnd) return "overdue";
  if (today >= item.dueStart && today <= item.dueEnd) return "due";
  return "scheduled";
}

export function buildTestingPayload(
  activePlan: TestingPlan | null,
  plans: TestingPlan[],
  scheduleItems: ScheduleItem[],
  samples: WaterSample[],
  today = dateKey(),
): TestingPayload {
  // Index latest panel result per schedule_item_id so each scheduled item is counted ONCE
  const byScheduleId = new Map<string, PanelResult>();
  for (const s of samples) {
    for (const p of s.panels) {
      if (p.scheduleItemId) byScheduleId.set(p.scheduleItemId, p);
    }
  }

  const enrichedSchedule: ScheduleItem[] = scheduleItems.map((item) => {
    const res = byScheduleId.get(item.id);
    return {
      ...item,
      status: computeScheduleStatus(item, res, today),
      panelResultId: res?.id,
    };
  });

  const start = activePlan?.pilotStart || today;
  const byMonth = Array.from({ length: 6 }, (_, i) => {
    const m = i + 1;
    const mStart = offset(start, i * 30);
    const mEnd = offset(start, m * 30 - 1);
    const mItems = enrichedSchedule.filter((x) => x.projectMonth === m && x.enabled);
    return {
      month: m,
      start: mStart,
      end: mEnd,
      planned: mItems.length,
      collected: mItems.filter((x) => ["collected", "submitted", "returned", "reviewed"].includes(x.status!)).length,
      submitted: mItems.filter((x) => x.status === "submitted").length,
      reviewed: mItems.filter((x) => x.status === "reviewed").length,
      overdue: mItems.filter((x) => x.status === "overdue").length,
    };
  });

  const byPanel = TATA_PANELS.map((def) => {
    const pItems = enrichedSchedule.filter((x) => x.panelKey === def.key);
    const enabled = !def.isOptional || !!activePlan?.optionalTests[def.key];
    const activeItems = pItems.filter((x) => x.enabled);
    return {
      panelKey: def.key,
      label: def.label,
      approxTotal: def.approxM1to4 + def.approxM5to6,
      planned: activeItems.length,
      collected: activeItems.filter((x) => ["collected", "submitted", "returned", "reviewed"].includes(x.status!)).length,
      submitted: activeItems.filter((x) => x.status === "submitted").length,
      reviewed: activeItems.filter((x) => x.status === "reviewed").length,
      overdue: activeItems.filter((x) => x.status === "overdue").length,
      enabled,
    };
  });

  const totals = byMonth.reduce(
    (acc, m) => ({
      planned: acc.planned + m.planned,
      collected: acc.collected + m.collected,
      submitted: acc.submitted + m.submitted,
      reviewed: acc.reviewed + m.reviewed,
      overdue: acc.overdue + m.overdue,
    }),
    { planned: 0, collected: 0, submitted: 0, reviewed: 0, overdue: 0 },
  );

  return { activePlan, plans, schedule: enrichedSchedule, samples, summary: { byMonth, byPanel, totals }, today, panels: TATA_PANELS };
}

export function computeFilteredSummary(
  schedule: ScheduleItem[],
  monthFilter: string,
  panelFilter: string,
  statusFilter = "",
) {
  const items = schedule.filter((item) => {
    if (!item.enabled) return false;
    if (monthFilter && String(item.projectMonth) !== monthFilter) return false;
    if (panelFilter && item.panelKey !== panelFilter) return false;
    if (statusFilter && (item.status || "").toLowerCase() !== statusFilter.toLowerCase()) return false;
    return true;
  });
  return {
    planned: items.length,
    collected: items.filter((x) => ["collected", "submitted", "returned", "reviewed"].includes(x.status || "")).length,
    submitted: items.filter((x) => x.status === "submitted").length,
    reviewed: items.filter((x) => x.status === "reviewed").length,
    overdue: items.filter((x) => x.status === "overdue").length,
  };
}

/**
 * Enforces role-based visibility on the testing payload.
 * Client role uses an explicit allowlist: only Reviewed panels, with sample.notes,
 * internal reviewNotes, and non-Reviewed history notes strictly excluded.
 */
export function filterTestingForRole(
  payload: TestingPayload,
  role: string,
  personId: string,
  clientAllowed: boolean,
): TestingPayload {
  if (role === "Project manager") return payload;
  if (role === "Client") {
    if (!clientAllowed) {
      return {
        ...payload,
        schedule: [],
        samples: [],
        summary: {
          byMonth: payload.summary.byMonth.map((m) => ({ ...m, planned: 0, collected: 0, submitted: 0, reviewed: 0, overdue: 0 })),
          byPanel: payload.summary.byPanel.map((p) => ({ ...p, planned: 0, collected: 0, submitted: 0, reviewed: 0, overdue: 0 })),
          totals: { planned: 0, collected: 0, submitted: 0, reviewed: 0, overdue: 0 },
        },
      };
    }
    const reviewedSamples: WaterSample[] = [];
    for (const s of payload.samples) {
      const reviewedPanels: PanelResult[] = s.panels
        .filter((p) => p.status === "Reviewed")
        .map((p) => ({
          id: p.id,
          sampleId: p.sampleId,
          scheduleItemId: p.scheduleItemId,
          planVersion: p.planVersion,
          panelKey: p.panelKey,
          status: p.status,
          revision: p.revision,
          isLabPanel: p.isLabPanel,
          labName: p.labName,
          reportRef: p.reportRef,
          dispatchedAt: p.dispatchedAt,
          receivedAt: p.receivedAt,
          transportConditions: p.transportConditions,
          transportDeviations: "",
          linkedSampleIds: p.linkedSampleIds,
          summaryNote: "",
          submittedBy: p.submittedBy,
          submittedAt: p.submittedAt,
          reviewedBy: p.reviewedBy,
          reviewedAt: p.reviewedAt,
          reviewNotes: undefined,
          createdBy: p.createdBy,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          readings: p.readings,
          evidence: p.evidence,
          history: p.history
            .filter((h) => h.action === "Reviewed")
            .map((h) => ({
              id: h.id,
              panelResultId: h.panelResultId,
              revision: h.revision,
              action: h.action,
              actorId: h.actorId,
              actorAt: h.actorAt,
              notes: undefined,
              snapshot: {},
            })),
        }));
      if (reviewedPanels.length) {
        reviewedSamples.push({
          id: s.id,
          planVersion: s.planVersion,
          sampleCode: s.sampleCode,
          collectedDate: s.collectedDate,
          collectedTime: s.collectedTime,
          samplingPoint: s.samplingPoint,
          waterStream: s.waterStream,
          collectorId: s.collectorId,
          isUnscheduled: s.isUnscheduled,
          notes: "",
          createdBy: s.createdBy,
          createdAt: s.createdAt,
          panels: reviewedPanels,
        });
      }
    }
    return { ...payload, samples: reviewedSamples };
  }
  // Technician: sees all schedule items, plus their own samples or reviewed samples
  const visibleSamples = payload.samples.filter(
    (s) => s.collectorId === personId || s.createdBy === personId || s.panels.some((p) => p.status === "Reviewed"),
  );
  return { ...payload, samples: visibleSamples };
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildTestingCsv(
  payload: TestingPayload,
  personName: (id: string) => string,
  isClient: boolean,
): string {
  const cols = [
    "Sample ID",
    "Plan Version",
    "Collected Date (IST)",
    "Collected Time (IST)",
    "Water Stream",
    "Sampling Point",
    "Collector",
    "Panel",
    "Panel Status",
    "Revision",
    "Lab Name",
    "Report Ref",
    "Parameter ID",
    "Parameter",
    "Value State",
    "Reported Value",
    "Numeric Value",
    "Unit",
    "Qualifier",
    "Method",
    "Detection Limit",
    "Submitted By",
    "Submitted At",
    "Reviewed By",
    "Reviewed At",
  ];
  const lines = [cols.map(csvCell).join(",")];
  for (const s of payload.samples) {
    for (const p of s.panels) {
      if (isClient && p.status !== "Reviewed") continue;
      const panelLabel = PANEL_MAP.get(p.panelKey)?.label || p.panelKey;
      const rows = p.readings.length
        ? p.readings
        : [
            {
              parameterId: "summary",
              parameterLabel: panelLabel,
              valueState: p.summaryNote ? ("reported" as ValueState) : ("missing" as ValueState),
              valueType: "descriptive" as ValueType,
              reportedValue: p.summaryNote || null,
              numericValue: null,
              unit: "",
              qualifier: "",
              method: "",
              detectionLimit: "",
              sortOrder: 0,
            },
          ];
      for (const r of rows) {
        lines.push(
          [
            s.sampleCode,
            p.planVersion,
            s.collectedDate,
            s.collectedTime,
            s.waterStream,
            s.samplingPoint,
            personName(s.collectorId),
            panelLabel,
            p.status,
            p.revision,
            p.labName,
            p.reportRef,
            r.parameterId,
            r.parameterLabel,
            r.valueState,
            r.reportedValue,
            r.numericValue,
            r.unit,
            r.qualifier,
            r.method,
            r.detectionLimit,
            p.submittedBy ? personName(p.submittedBy) : "",
            p.submittedAt || "",
            p.reviewedBy ? personName(p.reviewedBy) : "",
            p.reviewedAt || "",
          ]
            .map(csvCell)
            .join(","),
        );
      }
    }
  }
  return lines.join("\r\n");
}
