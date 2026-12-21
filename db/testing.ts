import { createHash, randomUUID } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { dateKey, offset, ProjectInputError, requireThat } from "../app/model";
import {
  buildTestingPayload,
  defaultOptionalTestsMap,
  defaultUnitsMap,
  generateScheduleItems,
  PANEL_MAP,
  parseParameterReading,
  type EvidenceItem,
  type PanelKey,
  type PanelResult,
  type ParameterReadingInput,
  type ReviewHistoryItem,
  type ScheduleItem,
  type TestingPayload,
  type TestingPlan,
  type WaterSample,
} from "../app/testing-model";
import { pool } from "./index";

const toDateStr = (v: unknown): string => {
  if (!v) return "";
  if (v instanceof Date) return dateKey(v.getTime());
  return String(v).slice(0, 10);
};

const toIsoStr = (v: unknown): string | undefined => {
  if (!v) return undefined;
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : s;
};

const parseJson = <T>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "string") {
    try {
      return JSON.parse(v) as T;
    } catch {
      return fallback;
    }
  }
  return v as T;
};

async function bumpProjectVersion(conn: PoolConnection, projectName: string) {
  await conn.execute("UPDATE projects SET version = version + 1 WHERE name = ?", [projectName]);
}

async function ensureDemoTestingSeed(projectName: string) {
  if (projectName !== "demo") return;
  const [existing] = await pool().execute<(RowDataPacket & { cnt: number })[]>(
    "SELECT COUNT(*) AS cnt FROM testing_plans WHERE project_name = ?",
    [projectName],
  );
  if ((existing[0]?.cnt || 0) > 0) return;

  const today = dateKey();
  const pilotStart = offset(today, -42);
  const now = new Date();
  const planId = "demo-plan-v1";
  const units = defaultUnitsMap();
  const optionalTests = defaultOptionalTestsMap();
  const plan: TestingPlan = {
    id: planId,
    projectName: "demo",
    version: 1,
    status: "active",
    pilotStart,
    coreMappingConfirmed: true,
    coreMappingLabel: "Core Parameters",
    optionalTests,
    units,
    createdBy: "owner",
    confirmedBy: "owner",
    confirmedAt: now.toISOString(),
    createdAt: now.toISOString(),
  };
  const schedule = generateScheduleItems(plan);

  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT IGNORE INTO testing_plans
       (id, project_name, version, status, pilot_start, core_mapping_confirmed, core_mapping_label, optional_tests_json, units_json, created_by, confirmed_by, confirmed_at, created_at)
       VALUES (?, 'demo', 1, 'active', ?, 1, 'Core Parameters', ?, ?, 'owner', 'owner', ?, ?)`,
      [planId, pilotStart, JSON.stringify(optionalTests), JSON.stringify(units), now, now],
    );
    for (const s of schedule) {
      await conn.execute(
        `INSERT IGNORE INTO testing_schedule_items
         (id, project_name, plan_id, plan_version, panel_key, project_month, slot_index, scheduled_date, due_start, due_end, is_optional, enabled, confirmed_by, confirmed_at)
         VALUES (?, 'demo', ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'owner', ?)`,
        [
          s.id,
          planId,
          s.panelKey,
          s.projectMonth,
          s.slotIndex,
          s.scheduledDate,
          s.dueStart,
          s.dueEnd,
          s.isOptional ? 1 : 0,
          s.enabled ? 1 : 0,
          now,
        ],
      );
    }

    // Seed one reviewed sample (Physical + Chemical) and one submitted Physical sample
    const sample1Id = "demo-smp-1";
    const physSlot = schedule.find((x) => x.panelKey === "physical" && x.projectMonth === 2 && x.slotIndex === 1);
    const chemSlot = schedule.find((x) => x.panelKey === "chemical" && x.projectMonth === 2 && x.slotIndex === 1);
    await conn.execute(
      `INSERT IGNORE INTO testing_samples
       (id, project_name, plan_version, sample_code, collected_date, collected_time, sampling_point, water_stream, collector_id, is_unscheduled, notes, created_by, created_at)
       VALUES (?, 'demo', 1, 'TATA-DEMO-001', ?, '09:30', 'Treated outlet tank', 'Treated grey water', 'p2', 0, 'Demo sample with Physical & Chemical panels', 'p2', ?)`,
      [sample1Id, offset(today, -5), now],
    );

    const pr1 = "demo-pr-1";
    await conn.execute(
      `INSERT IGNORE INTO testing_panel_results
       (id, project_name, sample_id, schedule_item_id, plan_version, panel_key, status, revision, is_lab_panel, lab_name, report_ref, summary_note, submitted_by, submitted_at, reviewed_by, reviewed_at, review_notes, created_by, created_at, updated_at)
       VALUES (?, 'demo', ?, ?, 1, 'physical', 'Reviewed', 1, 0, 'Site', '', 'On-site physical check', 'p2', ?, 'owner', ?, 'Verified against daily log', 'p2', ?, ?)`,
      [pr1, sample1Id, physSlot?.id ?? null, now, now, now, now],
    );
    const physReadings: ParameterReadingInput[] = [
      { parameterId: "colour", parameterLabel: "Colour", valueState: "reported", valueType: "descriptive", reportedValue: "5", numericValue: 5, unit: "Hazen", qualifier: "", method: "", detectionLimit: "", sortOrder: 0 },
      { parameterId: "odour", parameterLabel: "Odour", valueState: "reported", valueType: "descriptive", reportedValue: "Agreeable", numericValue: null, unit: "", qualifier: "", method: "", detectionLimit: "", sortOrder: 1 },
      { parameterId: "ph", parameterLabel: "pH", valueState: "reported", valueType: "numeric", reportedValue: "7.2", numericValue: 7.2, unit: "pH units", qualifier: "", method: "", detectionLimit: "", sortOrder: 2 },
      { parameterId: "turbidity", parameterLabel: "Turbidity", valueState: "reported", valueType: "numeric", reportedValue: "1.6", numericValue: 1.6, unit: "NTU", qualifier: "", method: "", detectionLimit: "", sortOrder: 3 },
      { parameterId: "tss", parameterLabel: "TSS", valueState: "reported", valueType: "numeric", reportedValue: "0", numericValue: 0, unit: "mg/L", qualifier: "", method: "", detectionLimit: "", sortOrder: 4 },
    ];
    for (const r of physReadings) {
      await conn.execute(
        `INSERT IGNORE INTO testing_parameter_readings
         (id, project_name, panel_result_id, revision, parameter_id, parameter_label, value_state, value_type, reported_value, numeric_value, unit, qualifier, method, detection_limit, sort_order)
         VALUES (?, 'demo', ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), pr1, r.parameterId, r.parameterLabel, r.valueState, r.valueType, r.reportedValue, r.numericValue, r.unit, r.qualifier, r.method, r.detectionLimit, r.sortOrder],
      );
    }

    const pr2 = "demo-pr-2";
    await conn.execute(
      `INSERT IGNORE INTO testing_panel_results
       (id, project_name, sample_id, schedule_item_id, plan_version, panel_key, status, revision, is_lab_panel, lab_name, report_ref, dispatched_at, received_at, transport_conditions, transport_deviations, summary_note, submitted_by, submitted_at, reviewed_by, reviewed_at, review_notes, created_by, created_at, updated_at)
       VALUES (?, 'demo', ?, ?, 1, 'chemical', 'Reviewed', 1, 1, 'Hosur NABL Lab (Demo)', 'LAB-DEMO-201', ?, ?, 'Ice box 4 °C', 'None', 'All chemical parameters logged', 'p1', ?, 'owner', ?, 'Internal review OK', 'p1', ?, ?)`,
      [pr2, sample1Id, chemSlot?.id ?? null, now, now, now, now, now, now],
    );
    const chemReadings: ParameterReadingInput[] = [
      { parameterId: "bod", parameterLabel: "BOD", valueState: "reported", valueType: "numeric", reportedValue: "3.2", numericValue: 3.2, unit: "mg/L", qualifier: "", method: "IS 3025 (Part 44)", detectionLimit: "2", sortOrder: 0 },
      { parameterId: "cod", parameterLabel: "COD", valueState: "reported", valueType: "numeric", reportedValue: "16", numericValue: 16, unit: "mg/L", qualifier: "", method: "IS 3025 (Part 58)", detectionLimit: "5", sortOrder: 1 },
      { parameterId: "tds", parameterLabel: "TDS", valueState: "reported", valueType: "numeric", reportedValue: "295", numericValue: 295, unit: "mg/L", qualifier: "", method: "", detectionLimit: "", sortOrder: 2 },
      { parameterId: "oil_grease", parameterLabel: "Oil & grease", valueState: "reported", valueType: "qualified", reportedValue: "<1", numericValue: 1, unit: "mg/L", qualifier: "<", method: "", detectionLimit: "1", sortOrder: 3 },
      { parameterId: "chloride", parameterLabel: "Chloride", valueState: "reported", valueType: "numeric", reportedValue: "38", numericValue: 38, unit: "mg/L", qualifier: "", method: "", detectionLimit: "", sortOrder: 4 },
      { parameterId: "sulphate", parameterLabel: "Sulphate", valueState: "reported", valueType: "numeric", reportedValue: "24", numericValue: 24, unit: "mg/L", qualifier: "", method: "", detectionLimit: "", sortOrder: 5 },
      { parameterId: "nitrates", parameterLabel: "Nitrates", valueState: "reported", valueType: "numeric", reportedValue: "5.4", numericValue: 5.4, unit: "mg/L", qualifier: "", method: "", detectionLimit: "", sortOrder: 6 },
      { parameterId: "total_alkalinity", parameterLabel: "Total Alkalinity", valueState: "reported", valueType: "numeric", reportedValue: "102", numericValue: 102, unit: "mg/L", qualifier: "", method: "", detectionLimit: "", sortOrder: 7 },
      { parameterId: "fluoride", parameterLabel: "Fluoride", valueState: "reported", valueType: "qualified", reportedValue: "<0.1", numericValue: 0.1, unit: "mg/L", qualifier: "<", method: "", detectionLimit: "0.1", sortOrder: 8 },
      { parameterId: "phenolic_compounds", parameterLabel: "Phenolic compounds", valueState: "reported", valueType: "qualitative", reportedValue: "Not detected", numericValue: null, unit: "mg/L", qualifier: "Not detected", method: "", detectionLimit: "0.001", sortOrder: 9 },
      { parameterId: "total_ammonia", parameterLabel: "Total ammonia", valueState: "reported", valueType: "qualified", reportedValue: "<0.05", numericValue: 0.05, unit: "mg/L", qualifier: "<", method: "", detectionLimit: "0.05", sortOrder: 10 },
    ];
    for (const r of chemReadings) {
      await conn.execute(
        `INSERT IGNORE INTO testing_parameter_readings
         (id, project_name, panel_result_id, revision, parameter_id, parameter_label, value_state, value_type, reported_value, numeric_value, unit, qualifier, method, detection_limit, sort_order)
         VALUES (?, 'demo', ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), pr2, r.parameterId, r.parameterLabel, r.valueState, r.valueType, r.reportedValue, r.numericValue, r.unit, r.qualifier, r.method, r.detectionLimit, r.sortOrder],
      );
    }

    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function loadTestingData(projectName: string): Promise<TestingPayload> {
  await ensureDemoTestingSeed(projectName);

  const [planRows] = await pool().execute<RowDataPacket[]>(
    "SELECT * FROM testing_plans WHERE project_name = ? ORDER BY version DESC",
    [projectName],
  );
  const plans: TestingPlan[] = planRows.map((r) => ({
    id: r.id,
    projectName: r.project_name,
    version: Number(r.version),
    status: r.status,
    pilotStart: toDateStr(r.pilot_start),
    coreMappingConfirmed: !!r.core_mapping_confirmed,
    coreMappingLabel: r.core_mapping_label || "Core Parameters",
    optionalTests: parseJson<Record<string, boolean>>(r.optional_tests_json, defaultOptionalTestsMap()),
    units: parseJson<Record<string, string>>(r.units_json, defaultUnitsMap()),
    createdBy: r.created_by,
    confirmedBy: r.confirmed_by || undefined,
    confirmedAt: toIsoStr(r.confirmed_at),
    createdAt: toIsoStr(r.created_at) || "",
  }));

  const activePlan = plans.find((p) => p.status === "active") || plans[0] || null;

  let scheduleItems: ScheduleItem[] = [];
  if (activePlan) {
    const [schedRows] = await pool().execute<RowDataPacket[]>(
      "SELECT * FROM testing_schedule_items WHERE project_name = ? AND plan_id = ? ORDER BY project_month ASC, scheduled_date ASC, slot_index ASC",
      [projectName, activePlan.id],
    );
    scheduleItems = schedRows.map((r) => ({
      id: r.id,
      projectName: r.project_name,
      planId: r.plan_id,
      planVersion: Number(r.plan_version),
      panelKey: r.panel_key as PanelKey,
      projectMonth: Number(r.project_month),
      slotIndex: Number(r.slot_index),
      scheduledDate: toDateStr(r.scheduled_date),
      dueStart: toDateStr(r.due_start),
      dueEnd: toDateStr(r.due_end),
      isOptional: !!r.is_optional,
      enabled: !!r.enabled,
      confirmedBy: r.confirmed_by || undefined,
      confirmedAt: toIsoStr(r.confirmed_at),
    }));
  }

  const [sampleRows] = await pool().execute<RowDataPacket[]>(
    "SELECT * FROM testing_samples WHERE project_name = ? ORDER BY collected_date DESC, created_at DESC",
    [projectName],
  );
  const [panelRows] = await pool().execute<RowDataPacket[]>(
    "SELECT * FROM testing_panel_results WHERE project_name = ? ORDER BY created_at DESC",
    [projectName],
  );
  const [readingRows] = await pool().execute<RowDataPacket[]>(
    "SELECT * FROM testing_parameter_readings WHERE project_name = ? ORDER BY sort_order ASC",
    [projectName],
  );
  const [evidenceRows] = await pool().execute<RowDataPacket[]>(
    "SELECT * FROM testing_evidence WHERE project_name = ? ORDER BY uploaded_at DESC",
    [projectName],
  );
  const [historyRows] = await pool().execute<RowDataPacket[]>(
    "SELECT * FROM testing_review_history WHERE project_name = ? ORDER BY actor_at DESC",
    [projectName],
  );

  const readingsByPanelRev = new Map<string, ParameterReadingInput[]>();
  for (const r of readingRows) {
    const key = `${r.panel_result_id}:${r.revision}`;
    const list = readingsByPanelRev.get(key) || [];
    list.push({
      parameterId: r.parameter_id,
      parameterLabel: r.parameter_label,
      valueState: r.value_state,
      valueType: r.value_type,
      reportedValue: r.reported_value ?? null,
      numericValue: r.numeric_value === null || r.numeric_value === undefined ? null : Number(r.numeric_value),
      unit: r.unit || "",
      qualifier: r.qualifier || "",
      method: r.method || "",
      detectionLimit: r.detection_limit || "",
      sortOrder: Number(r.sort_order),
    });
    readingsByPanelRev.set(key, list);
  }

  const evidenceByPanel = new Map<string, EvidenceItem[]>();
  for (const e of evidenceRows) {
    const list = evidenceByPanel.get(e.panel_result_id) || [];
    list.push({
      id: e.id,
      panelResultId: e.panel_result_id,
      revision: Number(e.revision),
      storageKey: e.storage_key,
      filename: e.filename,
      mimeType: e.mime_type,
      sizeBytes: Number(e.size_bytes),
      uploadedBy: e.uploaded_by,
      uploadedAt: toIsoStr(e.uploaded_at) || "",
    });
    evidenceByPanel.set(e.panel_result_id, list);
  }

  const historyByPanel = new Map<string, ReviewHistoryItem[]>();
  for (const h of historyRows) {
    const list = historyByPanel.get(h.panel_result_id) || [];
    list.push({
      id: h.id,
      panelResultId: h.panel_result_id,
      revision: Number(h.revision),
      action: h.action,
      actorId: h.actor_id,
      actorAt: toIsoStr(h.actor_at) || "",
      notes: h.notes || undefined,
      snapshot: parseJson<Record<string, unknown>>(h.snapshot_json, {}),
    });
    historyByPanel.set(h.panel_result_id, list);
  }

  const panelsBySample = new Map<string, PanelResult[]>();
  for (const r of panelRows) {
    const rev = Number(r.revision);
    const list = panelsBySample.get(r.sample_id) || [];
    list.push({
      id: r.id,
      sampleId: r.sample_id,
      scheduleItemId: r.schedule_item_id || undefined,
      planVersion: Number(r.plan_version),
      panelKey: r.panel_key as PanelKey,
      status: r.status,
      revision: rev,
      isLabPanel: !!r.is_lab_panel,
      labName: r.lab_name || "",
      reportRef: r.report_ref || "",
      dispatchedAt: toIsoStr(r.dispatched_at),
      receivedAt: toIsoStr(r.received_at),
      transportConditions: r.transport_conditions || "",
      transportDeviations: r.transport_deviations || "",
      linkedSampleIds: parseJson<string[]>(r.linked_sample_ids_json, []),
      summaryNote: r.summary_note || "",
      submittedBy: r.submitted_by || undefined,
      submittedAt: toIsoStr(r.submitted_at),
      reviewedBy: r.reviewed_by || undefined,
      reviewedAt: toIsoStr(r.reviewed_at),
      reviewNotes: r.review_notes || undefined,
      createdBy: r.created_by,
      createdAt: toIsoStr(r.created_at) || "",
      updatedAt: toIsoStr(r.updated_at) || "",
      readings: readingsByPanelRev.get(`${r.id}:${rev}`) || [],
      evidence: evidenceByPanel.get(r.id) || [],
      history: historyByPanel.get(r.id) || [],
    });
    panelsBySample.set(r.sample_id, list);
  }

  const samples: WaterSample[] = sampleRows.map((s) => ({
    id: s.id,
    planVersion: Number(s.plan_version),
    sampleCode: s.sample_code,
    collectedDate: toDateStr(s.collected_date),
    collectedTime: s.collected_time,
    samplingPoint: s.sampling_point,
    waterStream: s.water_stream,
    collectorId: s.collector_id,
    isUnscheduled: !!s.is_unscheduled,
    notes: s.notes || "",
    createdBy: s.created_by,
    createdAt: toIsoStr(s.created_at) || "",
    panels: panelsBySample.get(s.id) || [],
  }));

  return buildTestingPayload(activePlan, plans, scheduleItems, samples);
}

export async function activateTestingPlan(
  projectName: string,
  actorId: string,
  input: {
    clientRequestId?: string;
    pilotStart: string;
    coreMappingConfirmed: boolean;
    optionalTests: Record<string, boolean>;
    units: Record<string, string>;
  },
) {
  requireThat(input.coreMappingConfirmed, "Confirm the Core Parameters -> Physical panel mapping before activating the plan.");
  requireThat(/^\d{4}-\d\d-\d\d$/.test(input.pilotStart) && offset(input.pilotStart, 0) === input.pilotStart, "Invalid pilot start date.");

  const units = { ...defaultUnitsMap(), ...input.units };
  const optionalTests = { ...defaultOptionalTestsMap(), ...input.optionalTests };
  const reqId = input.clientRequestId?.trim() || undefined;
  const reqHash = createHash("sha256")
    .update(JSON.stringify({ pilotStart: input.pilotStart, coreMappingConfirmed: true, optionalTests, units }))
    .digest("hex");

  const now = new Date();
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();

    if (reqId) {
      const [dup] = await conn.execute<RowDataPacket[]>(
        "SELECT * FROM testing_plans WHERE project_name = ? AND client_request_id = ?",
        [projectName, reqId],
      );
      if (dup[0]) {
        const existing = dup[0];
        requireThat(
          !existing.request_hash || existing.request_hash === reqHash,
          "This activation request ID was already used with different plan settings.",
        );
        await conn.rollback();
        return {
          id: existing.id as string,
          projectName,
          version: Number(existing.version),
          status: existing.status,
          pilotStart: toDateStr(existing.pilot_start),
          coreMappingConfirmed: !!existing.core_mapping_confirmed,
          coreMappingLabel: existing.core_mapping_label || "Core Parameters",
          optionalTests: parseJson<Record<string, boolean>>(existing.optional_tests_json, defaultOptionalTestsMap()),
          units: parseJson<Record<string, string>>(existing.units_json, defaultUnitsMap()),
          createdBy: existing.created_by as string,
          confirmedBy: existing.confirmed_by || undefined,
          confirmedAt: toIsoStr(existing.confirmed_at),
          createdAt: toIsoStr(existing.created_at) || "",
          duplicate: true,
        };
      }
    }

    const [verRows] = await conn.execute<(RowDataPacket & { maxVer: number | null })[]>(
      "SELECT MAX(version) AS maxVer FROM testing_plans WHERE project_name = ? FOR UPDATE",
      [projectName],
    );
    const nextVersion = (Number(verRows[0]?.maxVer) || 0) + 1;
    await conn.execute("UPDATE testing_plans SET status = 'superseded' WHERE project_name = ? AND status = 'active'", [projectName]);

    const planId = `plan-${randomUUID().slice(0, 8)}`;
    const plan: TestingPlan = {
      id: planId,
      projectName,
      version: nextVersion,
      status: "active",
      pilotStart: input.pilotStart,
      coreMappingConfirmed: true,
      coreMappingLabel: "Core Parameters",
      optionalTests,
      units,
      createdBy: actorId,
      confirmedBy: actorId,
      confirmedAt: now.toISOString(),
      createdAt: now.toISOString(),
    };

    await conn.execute(
      `INSERT INTO testing_plans
       (id, project_name, version, status, pilot_start, core_mapping_confirmed, core_mapping_label, optional_tests_json, units_json, created_by, confirmed_by, confirmed_at, created_at, client_request_id, request_hash)
       VALUES (?, ?, ?, 'active', ?, 1, 'Core Parameters', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [planId, projectName, nextVersion, input.pilotStart, JSON.stringify(optionalTests), JSON.stringify(units), actorId, actorId, now, now, reqId ?? null, reqHash],
    );

    const schedule = generateScheduleItems(plan);
    for (const s of schedule) {
      await conn.execute(
        `INSERT INTO testing_schedule_items
         (id, project_name, plan_id, plan_version, panel_key, project_month, slot_index, scheduled_date, due_start, due_end, is_optional, enabled, confirmed_by, confirmed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.id,
          projectName,
          planId,
          nextVersion,
          s.panelKey,
          s.projectMonth,
          s.slotIndex,
          s.scheduledDate,
          s.dueStart,
          s.dueEnd,
          s.isOptional ? 1 : 0,
          s.enabled ? 1 : 0,
          actorId,
          now,
        ],
      );
    }

    await bumpProjectVersion(conn, projectName);
    await conn.commit();
    return plan;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function confirmScheduleDates(
  projectName: string,
  actorId: string,
  itemId: string,
  scheduledDate: string,
  dueStart: string,
  dueEnd: string,
) {
  requireThat(/^\d{4}-\d\d-\d\d$/.test(scheduledDate) && /^\d{4}-\d\d-\d\d$/.test(dueStart) && /^\d{4}-\d\d-\d\d$/.test(dueEnd), "Invalid schedule dates.");
  requireThat(dueStart <= dueEnd, "Due start date must be on or before due end date.");
  const now = new Date();
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE testing_schedule_items
       SET scheduled_date = ?, due_start = ?, due_end = ?, confirmed_by = ?, confirmed_at = ?
       WHERE id = ? AND project_name = ?`,
      [scheduledDate, dueStart, dueEnd, actorId, now, itemId, projectName],
    );
    await bumpProjectVersion(conn, projectName);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function createSampleWithPanels(
  projectName: string,
  actorId: string,
  input: {
    clientRequestId?: string;
    sampleCode: string;
    collectedDate: string;
    collectedTime: string;
    samplingPoint: string;
    waterStream: string;
    collectorId: string;
    isUnscheduled: boolean;
    notes: string;
    panels: Array<{ panelKey: PanelKey; scheduleItemId?: string }>;
  },
) {
  const sampleCode = input.sampleCode.trim();
  requireThat(sampleCode.length > 0 && sampleCode.length <= 120, "Enter a Sample ID.");
  requireThat(/^\d{4}-\d\d-\d\d$/.test(input.collectedDate), "Invalid collection date.");
  requireThat(/^\d{2}:\d{2}$/.test(input.collectedTime), "Enter collection time (HH:MM).");
  requireThat(input.samplingPoint.trim().length > 0, "Enter a sampling point.");
  requireThat(["Treated grey water", "Grey water inlet"].includes(input.waterStream), "Choose a valid water stream.");
  requireThat(input.panels.length > 0, "Select at least one testing panel for this sample.");

  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    if (input.clientRequestId) {
      const [dup] = await conn.execute<RowDataPacket[]>(
        "SELECT id FROM testing_samples WHERE project_name = ? AND client_request_id = ?",
        [projectName, input.clientRequestId],
      );
      if (dup[0]) {
        await conn.rollback();
        return { sampleId: dup[0].id as string, duplicate: true };
      }
    }

    const [planRows] = await conn.execute<RowDataPacket[]>(
      "SELECT version, units_json FROM testing_plans WHERE project_name = ? AND status = 'active' ORDER BY version DESC LIMIT 1",
      [projectName],
    );
    const planVersion = Number(planRows[0]?.version || 1);
    const planUnits = parseJson<Record<string, string>>(planRows[0]?.units_json, defaultUnitsMap());

    const [existingCode] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM testing_samples WHERE project_name = ? AND sample_code = ?",
      [projectName, sampleCode],
    );
    requireThat(!existingCode[0], `Sample ID "${sampleCode}" already exists. Open the existing sample to add panels.`);

    const now = new Date();
    const sampleId = `smp-${randomUUID().slice(0, 12)}`;
    await conn.execute(
      `INSERT INTO testing_samples
       (id, project_name, plan_version, sample_code, collected_date, collected_time, sampling_point, water_stream, collector_id, is_unscheduled, notes, client_request_id, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sampleId,
        projectName,
        planVersion,
        sampleCode,
        input.collectedDate,
        input.collectedTime,
        input.samplingPoint.trim(),
        input.waterStream,
        input.collectorId,
        input.isUnscheduled ? 1 : 0,
        input.notes.trim(),
        input.clientRequestId || null,
        actorId,
        now,
      ],
    );

    const seenPanels = new Set<string>();
    for (const pReq of input.panels) {
      const def = PANEL_MAP.get(pReq.panelKey);
      requireThat(def, `Unknown panel: ${pReq.panelKey}`);
      requireThat(!seenPanels.has(def.key), `Duplicate panel in sample: ${def.label}`);
      seenPanels.add(def.key);

      if (pReq.scheduleItemId) {
        const [sched] = await conn.execute<RowDataPacket[]>(
          "SELECT id, enabled FROM testing_schedule_items WHERE id = ? AND project_name = ?",
          [pReq.scheduleItemId, projectName],
        );
        requireThat(sched[0] && sched[0].enabled, "Selected schedule slot is unavailable or disabled.");
      }

      const panelResultId = `pr-${randomUUID().slice(0, 12)}`;
      await conn.execute(
        `INSERT INTO testing_panel_results
         (id, project_name, sample_id, schedule_item_id, plan_version, panel_key, status, revision, is_lab_panel, lab_name, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Draft', 1, ?, ?, ?, ?, ?)`,
        [
          panelResultId,
          projectName,
          sampleId,
          pReq.scheduleItemId || null,
          planVersion,
          def.key,
          def.isLabPanel ? 1 : 0,
          def.isLabPanel ? "" : "Site",
          actorId,
          now,
          now,
        ],
      );

      for (let i = 0; i < def.parameters.length; i++) {
        const param = def.parameters[i];
        await conn.execute(
          `INSERT INTO testing_parameter_readings
           (id, project_name, panel_result_id, revision, parameter_id, parameter_label, value_state, value_type, reported_value, numeric_value, unit, qualifier, method, detection_limit, sort_order)
           VALUES (?, ?, ?, 1, ?, ?, 'missing', ?, NULL, NULL, ?, '', '', '', ?)`,
          [randomUUID(), projectName, panelResultId, param.id, param.label, param.valueType, planUnits[param.id] ?? param.defaultUnit, i],
        );
      }

      await conn.execute(
        `INSERT INTO testing_review_history
         (id, project_name, panel_result_id, revision, action, actor_id, actor_at, notes, snapshot_json)
         VALUES (?, ?, ?, 1, 'Draft saved', ?, ?, '', ?)`,
        [randomUUID(), projectName, panelResultId, actorId, now, JSON.stringify({ sampleCode, panelKey: def.key })],
      );
    }

    await bumpProjectVersion(conn, projectName);
    await conn.commit();
    return { sampleId, duplicate: false };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function savePanelResult(
  projectName: string,
  actorId: string,
  isAdmin: boolean,
  input: {
    clientRequestId?: string;
    panelResultId: string;
    submitNow: boolean;
    labName?: string;
    reportRef?: string;
    dispatchedAt?: string;
    receivedAt?: string;
    transportConditions?: string;
    transportDeviations?: string;
    linkedSampleIds?: string[];
    summaryNote?: string;
    readings: Array<{
      parameterId: string;
      valueState?: string;
      reportedValue?: string;
      unit?: string;
      qualifier?: string;
      method?: string;
      detectionLimit?: string;
    }>;
  },
  attachment?: { key: string; filename: string; mimeType: string; sizeBytes: number; content: Buffer },
) {
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();

    if (input.clientRequestId) {
      const [dup] = await conn.execute<RowDataPacket[]>(
        "SELECT id FROM testing_panel_results WHERE project_name = ? AND client_request_id = ?",
        [projectName, input.clientRequestId],
      );
      if (dup[0]) {
        await conn.rollback();
        return { duplicate: true };
      }
    }

    const [rows] = await conn.execute<RowDataPacket[]>(
      `SELECT pr.*, s.collector_id FROM testing_panel_results pr
       JOIN testing_samples s ON s.id = pr.sample_id
       WHERE pr.id = ? AND pr.project_name = ?`,
      [input.panelResultId, projectName],
    );
    const panel = rows[0];
    requireThat(panel, "Testing panel record not found.");
    requireThat(panel.status === "Draft" || panel.status === "Returned", "Only Draft or Returned panel results can be edited.");
    if (!isAdmin) {
      requireThat(panel.collector_id === actorId || panel.created_by === actorId, "You can only edit your own test entries.");
    }

    const def = PANEL_MAP.get(panel.panel_key as PanelKey);
    requireThat(def, "Unknown panel definition.");

    const wasReturned = panel.status === "Returned";
    const nextRevision = wasReturned ? Number(panel.revision) + 1 : Number(panel.revision);
    const now = new Date();

    const [planRows] = await conn.execute<RowDataPacket[]>(
      "SELECT units_json FROM testing_plans WHERE project_name = ? AND version = ?",
      [projectName, panel.plan_version],
    );
    const planUnits = parseJson<Record<string, string>>(planRows[0]?.units_json, defaultUnitsMap());

    const parsedReadings: ParameterReadingInput[] = def.parameters.map((param, idx) => {
      const raw = input.readings.find((r) => r.parameterId === param.id) || { parameterId: param.id, valueState: "missing" };
      if (!input.submitNow && (!raw.reportedValue || !raw.reportedValue.trim()) && (!raw.valueState || raw.valueState === "reported")) {
        return parseParameterReading(param, { ...raw, valueState: "missing" }, idx, planUnits[param.id]);
      }
      return parseParameterReading(param, raw, idx, planUnits[param.id]);
    });

    if (attachment) {
      await conn.execute("INSERT INTO attachments (storage_key, project_name, content) VALUES (?, ?, ?)", [
        attachment.key,
        projectName,
        attachment.content,
      ]);
      await conn.execute(
        `INSERT INTO testing_evidence
         (id, project_name, panel_result_id, revision, storage_key, filename, mime_type, size_bytes, uploaded_by, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), projectName, panel.id, nextRevision, attachment.key, attachment.filename, attachment.mimeType, attachment.sizeBytes, actorId, now],
      );
    }

    if (input.submitNow && def.requiresReportToSubmit) {
      const [evCount] = await conn.execute<(RowDataPacket & { cnt: number })[]>(
        "SELECT COUNT(*) AS cnt FROM testing_evidence WHERE project_name = ? AND panel_result_id = ?",
        [projectName, panel.id],
      );
      requireThat((evCount[0]?.cnt || 0) > 0, "Attach the laboratory report before submitting this lab panel for review.");
    }

    if (input.submitNow && def.isLabPanel) {
      requireThat((input.labName || "").trim().length > 0, "Enter the laboratory name.");
    }

    if (!wasReturned) {
      await conn.execute(
        "DELETE FROM testing_parameter_readings WHERE project_name = ? AND panel_result_id = ? AND revision = ?",
        [projectName, panel.id, nextRevision],
      );
    }

    for (const r of parsedReadings) {
      await conn.execute(
        `INSERT INTO testing_parameter_readings
         (id, project_name, panel_result_id, revision, parameter_id, parameter_label, value_state, value_type, reported_value, numeric_value, unit, qualifier, method, detection_limit, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          projectName,
          panel.id,
          nextRevision,
          r.parameterId,
          r.parameterLabel,
          r.valueState,
          r.valueType,
          r.reportedValue,
          r.numericValue,
          r.unit,
          r.qualifier,
          r.method,
          r.detectionLimit,
          r.sortOrder,
        ],
      );
    }

    const nextStatus = input.submitNow ? "Submitted" : "Draft";
    const dispatched = input.dispatchedAt ? new Date(input.dispatchedAt) : null;
    const received = input.receivedAt ? new Date(input.receivedAt) : null;

    await conn.execute(
      `UPDATE testing_panel_results
       SET status = ?, revision = ?, lab_name = ?, report_ref = ?, dispatched_at = ?, received_at = ?,
           transport_conditions = ?, transport_deviations = ?, linked_sample_ids_json = ?, summary_note = ?,
           submitted_by = ?, submitted_at = ?, client_request_id = ?, updated_at = ?
       WHERE id = ? AND project_name = ?`,
      [
        nextStatus,
        nextRevision,
        (input.labName ?? panel.lab_name ?? "").trim(),
        (input.reportRef ?? panel.report_ref ?? "").trim(),
        dispatched && Number.isFinite(dispatched.getTime()) ? dispatched : null,
        received && Number.isFinite(received.getTime()) ? received : null,
        (input.transportConditions ?? "").trim(),
        (input.transportDeviations ?? "").trim(),
        JSON.stringify(input.linkedSampleIds || []),
        (input.summaryNote ?? "").trim(),
        input.submitNow ? actorId : panel.submitted_by,
        input.submitNow ? now : panel.submitted_at,
        input.clientRequestId || null,
        now,
        panel.id,
        projectName,
      ],
    );

    const histAction = input.submitNow ? (wasReturned ? "Resubmitted" : "Submitted") : "Draft saved";
    await conn.execute(
      `INSERT INTO testing_review_history
       (id, project_name, panel_result_id, revision, action, actor_id, actor_at, notes, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)`,
      [
        randomUUID(),
        projectName,
        panel.id,
        nextRevision,
        histAction,
        actorId,
        now,
        JSON.stringify({
          status: nextStatus,
          labName: input.labName || "",
          reportRef: input.reportRef || "",
          readings: parsedReadings,
        }),
      ],
    );

    await bumpProjectVersion(conn, projectName);
    await conn.commit();
    return { duplicate: false, revision: nextRevision, status: nextStatus };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function reviewPanelResult(
  projectName: string,
  managerId: string,
  panelResultId: string,
  decision: "Reviewed" | "Returned",
  notes: string,
) {
  if (decision === "Returned") {
    requireThat(notes.trim().length > 0, "Enter a reason when returning a test submission.");
  }

  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<RowDataPacket[]>(
      "SELECT * FROM testing_panel_results WHERE id = ? AND project_name = ?",
      [panelResultId, projectName],
    );
    const panel = rows[0];
    requireThat(panel, "Testing panel record not found.");
    requireThat(panel.status === "Submitted", "Only Submitted panel results can be reviewed or returned.");

    const now = new Date();
    await conn.execute(
      `UPDATE testing_panel_results
       SET status = ?, reviewed_by = ?, reviewed_at = ?, review_notes = ?, updated_at = ?
       WHERE id = ? AND project_name = ?`,
      [decision, managerId, now, notes.trim(), now, panelResultId, projectName],
    );

    await conn.execute(
      `INSERT INTO testing_review_history
       (id, project_name, panel_result_id, revision, action, actor_id, actor_at, notes, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        projectName,
        panelResultId,
        panel.revision,
        decision,
        managerId,
        now,
        notes.trim(),
        JSON.stringify({ status: decision, revision: panel.revision }),
      ],
    );

    await bumpProjectVersion(conn, projectName);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

export async function readTestingEvidence(projectName: string, evidenceId: string) {
  const [rows] = await pool().execute<RowDataPacket[]>(
    `SELECT e.filename, e.mime_type, pr.status, a.content
     FROM testing_evidence e
     JOIN testing_panel_results pr ON pr.id = e.panel_result_id
     JOIN attachments a ON a.storage_key = e.storage_key AND a.project_name = e.project_name
     WHERE e.id = ? AND e.project_name = ?`,
    [evidenceId, projectName],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    filename: r.filename as string,
    mimeType: r.mime_type as string,
    panelStatus: r.status as string,
    content: r.content as Buffer,
  };
}
