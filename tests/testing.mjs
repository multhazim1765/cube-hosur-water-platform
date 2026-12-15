import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTestingCsv,
  buildTestingPayload,
  computeScheduleStatus,
  defaultOptionalTestsMap,
  defaultUnitsMap,
  filterTestingForRole,
  generateScheduleItems,
  PANEL_MAP,
  parseParameterReading,
} from "../app/testing-model.ts";

const makePlan = (optionalTests = defaultOptionalTestsMap()) => ({
  id: "plan-1",
  projectName: "project",
  version: 1,
  status: "active",
  pilotStart: "2026-01-01",
  coreMappingConfirmed: true,
  coreMappingLabel: "Core Parameters",
  optionalTests,
  units: defaultUnitsMap(),
  createdBy: "owner",
  confirmedBy: "owner",
  confirmedAt: "2026-01-01T00:00:00Z",
  createdAt: "2026-01-01T00:00:00Z",
});

test("schedule matches PDF counts and month 4 to month 5 switch", () => {
  const plan = makePlan();
  const items = generateScheduleItems(plan);
  const count = (panel, m) => items.filter((x) => x.panelKey === panel && x.projectMonth === m && x.enabled).length;

  // Months 1-4
  for (const m of [1, 2, 3, 4]) {
    assert.equal(count("physical", m), 30);
    assert.equal(count("chemical", m), 12);
    assert.equal(count("biological", m), 12);
    assert.equal(count("toxic", m), 8);
    assert.equal(count("monthly_comprehensive", m), 1);
  }
  // Months 5-6
  for (const m of [5, 6]) {
    assert.equal(count("physical", m), 12);
    assert.equal(count("chemical", m), 4);
    assert.equal(count("biological", m), 4);
    assert.equal(count("toxic", m), 2);
    assert.equal(count("monthly_comprehensive", m), 1);
  }
  // Radioactive: M1, M4, M6
  assert.equal(count("radioactive", 1), 1);
  assert.equal(count("radioactive", 2), 0);
  assert.equal(count("radioactive", 4), 1);
  assert.equal(count("radioactive", 6), 1);
  // Dermal
  assert.equal(count("acute_dermatological", 2), 1);
  assert.equal(count("sub_acute_dermatological", 2), 0);
  assert.equal(count("sub_acute_dermatological", 4), 1);
  assert.equal(count("skin_sensitization", 3), 1);
});

test("disabled optional OECD tests never count as overdue; enabled schedule in M2-4", () => {
  const disabledPlan = makePlan({ oecd_487: false, oecd_473: false, oecd_471: false });
  const disabledItems = generateScheduleItems(disabledPlan);
  const payloadOff = buildTestingPayload(disabledPlan, [disabledPlan], disabledItems, [], "2026-12-31");
  const oecd487Off = payloadOff.summary.byPanel.find((p) => p.panelKey === "oecd_487");
  assert.equal(oecd487Off.enabled, false);
  assert.equal(oecd487Off.overdue, 0);

  const enabledPlan = makePlan({ oecd_487: true, oecd_473: false, oecd_471: true });
  const enabledItems = generateScheduleItems(enabledPlan);
  const payloadOn = buildTestingPayload(enabledPlan, [enabledPlan], enabledItems, [], "2026-12-31");
  const oecd487On = payloadOn.summary.byPanel.find((p) => p.panelKey === "oecd_487");
  assert.equal(oecd487On.enabled, true);
  assert.equal(oecd487On.planned, 3);
  assert.equal(oecd487On.overdue, 3);
});

test("parameter readings keep zero, missing, not_tested, and qualified values distinct", () => {
  const chem = PANEL_MAP.get("chemical");
  const tss = PANEL_MAP.get("physical").parameters.find((p) => p.id === "tss");
  const lead = PANEL_MAP.get("toxic").parameters.find((p) => p.id === "lead");
  const phenolic = chem.parameters.find((p) => p.id === "phenolic_compounds");
  const odour = PANEL_MAP.get("physical").parameters.find((p) => p.id === "odour");

  const zeroReading = parseParameterReading(tss, { valueState: "reported", reportedValue: "0" }, 0);
  assert.equal(zeroReading.valueState, "reported");
  assert.equal(zeroReading.numericValue, 0);
  assert.equal(zeroReading.reportedValue, "0");

  const missingReading = parseParameterReading(tss, { valueState: "missing" }, 0);
  assert.equal(missingReading.valueState, "missing");
  assert.equal(missingReading.numericValue, null);
  assert.equal(missingReading.reportedValue, null);

  const notTestedReading = parseParameterReading(tss, { valueState: "not_tested" }, 0);
  assert.equal(notTestedReading.valueState, "not_tested");
  assert.equal(notTestedReading.numericValue, null);

  const qualReading = parseParameterReading(lead, { valueState: "reported", reportedValue: "<0.05" }, 0);
  assert.equal(qualReading.valueType, "qualified");
  assert.equal(qualReading.qualifier, "<");
  assert.equal(qualReading.numericValue, 0.05);

  const ndReading = parseParameterReading(phenolic, { valueState: "reported", reportedValue: "Not detected" }, 0);
  assert.equal(ndReading.valueType, "qualitative");

  const descReading = parseParameterReading(odour, { valueState: "reported", reportedValue: "Agreeable" }, 0);
  assert.equal(descReading.valueType, "descriptive");
});

test("scheduled item counted once after return/resubmit and client view hides unreviewed & private notes", () => {
  const plan = makePlan();
  const items = generateScheduleItems(plan);
  const slot = items.find((x) => x.panelKey === "physical" && x.projectMonth === 1 && x.slotIndex === 1);

  const sample = {
    id: "smp-1",
    planVersion: 1,
    sampleCode: "HSR-001",
    collectedDate: slot.scheduledDate,
    collectedTime: "09:15",
    samplingPoint: "Outlet 1",
    waterStream: "Treated grey water",
    collectorId: "tech-1",
    isUnscheduled: false,
    notes: "",
    createdBy: "tech-1",
    createdAt: "2026-01-01T03:45:00Z",
    panels: [
      {
        id: "pr-1",
        sampleId: "smp-1",
        scheduleItemId: slot.id,
        planVersion: 1,
        panelKey: "physical",
        status: "Reviewed",
        revision: 2,
        isLabPanel: false,
        labName: "Site",
        reportRef: "",
        transportConditions: "",
        transportDeviations: "",
        linkedSampleIds: [],
        summaryNote: "",
        submittedBy: "tech-1",
        submittedAt: "2026-01-01T04:00:00Z",
        reviewedBy: "owner",
        reviewedAt: "2026-01-01T05:00:00Z",
        reviewNotes: "Private internal manager note",
        createdBy: "tech-1",
        createdAt: "2026-01-01T03:45:00Z",
        updatedAt: "2026-01-01T05:00:00Z",
        readings: [
          {
            parameterId: "ph",
            parameterLabel: "pH",
            valueState: "reported",
            valueType: "numeric",
            reportedValue: "7.2",
            numericValue: 7.2,
            unit: "pH units",
            qualifier: "",
            method: "",
            detectionLimit: "",
            sortOrder: 2,
          },
        ],
        evidence: [],
        history: [{ id: "h1", panelResultId: "pr-1", revision: 1, action: "Returned", actorId: "owner", actorAt: "2026-01-01T04:15:00Z", notes: "Fix pH", snapshot: {} }],
      },
      {
        id: "pr-2",
        sampleId: "smp-1",
        planVersion: 1,
        panelKey: "chemical",
        status: "Submitted",
        revision: 1,
        isLabPanel: true,
        labName: "Lab",
        reportRef: "R-1",
        transportConditions: "",
        transportDeviations: "",
        linkedSampleIds: [],
        summaryNote: "",
        createdBy: "tech-1",
        createdAt: "2026-01-01T03:45:00Z",
        updatedAt: "2026-01-01T04:00:00Z",
        readings: [],
        evidence: [],
        history: [],
      },
    ],
  };

  const payload = buildTestingPayload(plan, [plan], items, [sample], "2026-01-01");
  assert.equal(computeScheduleStatus(slot, sample.panels[0], "2026-01-01"), "reviewed");
  assert.equal(payload.summary.byMonth[0].reviewed, 1);

  const clientView = filterTestingForRole(payload, "Client", "client-1", true);
  assert.equal(clientView.samples[0].panels.length, 1);
  assert.equal(clientView.samples[0].panels[0].panelKey, "physical");
  assert.equal(clientView.samples[0].panels[0].reviewNotes, undefined);
  assert.equal(clientView.samples[0].panels[0].history[0].notes, undefined);

  const csv = buildTestingCsv(clientView, (id) => id, true);
  assert.ok(csv.includes("HSR-001"));
  assert.ok(!csv.includes("chemical"));
  assert.ok(!csv.includes("Private internal manager note"));

  const hiddenClient = filterTestingForRole(payload, "Client", "client-1", false);
  assert.equal(hiddenClient.samples.length, 0);
});
