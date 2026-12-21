"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  Beaker,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Download,
  FileText,
  FlaskConical,
  LockKeyhole,
  Plus,
  Printer,
  Search,
  Settings,
  TriangleAlert,
} from "lucide-react";
import { short, stamp, type Person, type Row } from "./model";
import {clientFetch,isNativeApp} from '../lib/client-runtime';
import { DEFAULT_MAX_UPLOAD_BYTES, DEFAULT_MAX_UPLOAD_MB } from "../lib/upload-config";
import {PrivateDownload} from './private-media';
import {
  computeFilteredSummary,
  defaultOptionalTestsMap,
  defaultUnitsMap,
  OPTIONAL_PANEL_KEYS,
  PANEL_MAP,
  parseParameterReading,
  TATA_PANELS,
  WATER_STREAMS,
  type PanelKey,
  type PanelResult,
  type ScheduleItem,
  type TestingPayload,
  type ValueState,
  type WaterSample,
} from "./testing-model";

type Props = {
  demo: boolean;
  me: Person;
  people: Person[];
  today: string;
  projectStart: string;
  projectVersion: number;
  legacyTests: Row[];
  onOpenLegacy: (r: Row) => void;
  notify: (msg: string) => void;
};

type ReadingDraft = {
  parameterId: string;
  valueState: ValueState;
  reportedValue: string;
  unit: string;
  method: string;
  detectionLimit: string;
};

const uuid = () =>
  typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "10000000-4000-4000-8000-100000000000".replace(/[018]/g, (c) =>
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
      );

function Pill({ s }: { s: string }) {
  const tone =
    s === "Reviewed" || s === "reviewed"
      ? "teal"
      : s === "Returned" || s === "returned" || s === "overdue"
        ? "red"
        : s === "Submitted" || s === "submitted" || s === "due"
          ? "orange"
          : "muted";
  return <span className={"pill " + tone}>{s}</span>;
}

export default function TestingPanel({
  demo,
  me,
  people,
  today,
  projectStart,
  projectVersion,
  legacyTests,
  onOpenLegacy,
  notify,
}: Props) {
  const admin = me.role === "Project manager";
  const field = me.role === "Technician";
  const readonly = me.role === "Client";
  const baseUrl = `/api/testing?mode=${demo ? "demo" : "project"}&role=${encodeURIComponent(me.id)}`;

  const [testing, setTesting] = useState<TestingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Filters & sub-tabs
  const [subTab, setSubTab] = useState<"samples" | "schedule" | "legacy">("samples");
  const [monthFilter, setMonthFilter] = useState<string>("");
  const [panelFilter, setPanelFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [streamFilter, setStreamFilter] = useState<string>("");
  const [pointQuery, setPointQuery] = useState("");

  // Modals
  const [modal, setModal] = useState<
    "" | "plan" | "collect" | "enter" | "sample" | "review" | "schedItem"
  >("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (modal) {
      if (!dialogRef.current?.open) dialogRef.current?.showModal();
      dialogRef.current?.scrollTo(0, 0);
    } else if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, [modal]);
  const [activeSample, setActiveSample] = useState<WaterSample | null>(null);
  const [activePanel, setActivePanel] = useState<PanelResult | null>(null);
  const [activeSchedItem, setActiveSchedItem] = useState<ScheduleItem | null>(null);

  // Plan activation state
  const [pilotStart, setPilotStart] = useState(projectStart || today);
  const [coreConfirmed, setCoreConfirmed] = useState(false);
  const [optTests, setOptTests] = useState<Record<string, boolean>>(defaultOptionalTestsMap());
  const [planUnits, setPlanUnits] = useState<Record<string, string>>(defaultUnitsMap());

  // Collect sample state
  const [sampleCode, setSampleCode] = useState("");
  const [collectedDate, setCollectedDate] = useState(today);
  const [collectedTime, setCollectedTime] = useState("09:00");
  const [samplingPoint, setSamplingPoint] = useState("Treated water tank");
  const [waterStream, setWaterStream] = useState<string>(WATER_STREAMS[0]);
  const [isUnscheduled, setIsUnscheduled] = useState(false);
  const [sampleNotes, setSampleNotes] = useState("");
  const [selectedPanels, setSelectedPanels] = useState<Array<{ panelKey: PanelKey; scheduleItemId?: string }>>([]);

  // Enter panel result state
  const [labName, setLabName] = useState("");
  const [reportRef, setReportRef] = useState("");
  const [dispatchedAt, setDispatchedAt] = useState("");
  const [receivedAt, setReceivedAt] = useState("");
  const [transportConditions, setTransportConditions] = useState("");
  const [transportDeviations, setTransportDeviations] = useState("");
  const [linkedSamples, setLinkedSamples] = useState<string[]>([]);
  const [summaryNote, setSummaryNote] = useState("");
  const [readings, setReadings] = useState<ReadingDraft[]>([]);
  const [file, setFile] = useState<File | null>(null);

  // Review modal state
  const [reviewDecision, setReviewDecision] = useState<"Reviewed" | "Returned">("Reviewed");
  const [reviewNotes, setReviewNotes] = useState("");
  const [readingErrors, setReadingErrors] = useState<Record<string, string>>({});
  const planRequestIdRef = useRef<string>("");

  // Schedule item confirmation state
  const [editSchedDate, setEditSchedDate] = useState("");
  const [editDueStart, setEditDueStart] = useState("");
  const [editDueEnd, setEditDueEnd] = useState("");

  const nameOf = (id: string) => people.find((u) => u.id === id)?.name || "Project team";

  async function refresh() {
    try {
      const res = await clientFetch(baseUrl, { cache: "no-store" });
      const data = (await res.json()) as TestingPayload & { error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to load testing data.");
      setTesting(data);
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load water testing module.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- A changed workspace/version intentionally shows loading while its server register refreshes.
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, me.id, projectVersion]);

  async function postJson(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    try {
      const res = await clientFetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Cube": "1" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { testing?: TestingPayload; error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to save.");
      if (data.testing) setTesting(data.testing);
      setModal("");
      notify("Water testing register updated.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  function openPlanModal() {
    const ap = testing?.activePlan;
    planRequestIdRef.current = uuid();
    setPilotStart(ap?.pilotStart || projectStart || today);
    setCoreConfirmed(!!ap?.coreMappingConfirmed);
    setOptTests(ap?.optionalTests || defaultOptionalTestsMap());
    setPlanUnits(ap?.units || defaultUnitsMap());
    setErr("");
    setModal("plan");
  }

  function openCollectModal(schedItem?: ScheduleItem) {
    const seq = (testing?.samples.length || 0) + 1;
    setSampleCode(`HSR-${today.replace(/-/g, "").slice(2)}-${String(seq).padStart(3, "0")}`);
    setCollectedDate(today);
    setCollectedTime("09:00");
    setSamplingPoint("Treated water tank");
    setWaterStream(WATER_STREAMS[0]);
    setIsUnscheduled(!schedItem);
    setSampleNotes("");
    setSelectedPanels(
      schedItem ? [{ panelKey: schedItem.panelKey, scheduleItemId: schedItem.id }] : [{ panelKey: "physical" }],
    );
    setErr("");
    setModal("collect");
  }

  function openEnterModal(s: WaterSample, p: PanelResult) {
    const def = PANEL_MAP.get(p.panelKey);
    const planUnitsMap = testing?.activePlan?.units || defaultUnitsMap();
    setActiveSample(s);
    setActivePanel(p);
    setLabName(p.labName || (def?.isLabPanel ? "" : "Site"));
    setReportRef(p.reportRef || "");
    setDispatchedAt(p.dispatchedAt ? p.dispatchedAt.slice(0, 16) : "");
    setReceivedAt(p.receivedAt ? p.receivedAt.slice(0, 16) : "");
    setTransportConditions(p.transportConditions || "");
    setTransportDeviations(p.transportDeviations || "");
    setLinkedSamples(p.linkedSampleIds || []);
    setSummaryNote(p.summaryNote || "");
    setFile(null);
    setReadings(
      (def?.parameters || []).map((param) => {
        const existing = p.readings.find((r) => r.parameterId === param.id);
        return {
          parameterId: param.id,
          valueState: existing?.reportedValue !== null && existing?.reportedValue !== undefined ? existing.valueState : existing?.valueState === "not_tested" ? "not_tested" : "reported",
          reportedValue: existing?.reportedValue ?? "",
          unit: existing?.unit ?? planUnitsMap[param.id] ?? param.defaultUnit,
          method: existing?.method || "",
          detectionLimit: existing?.detectionLimit || "",
        };
      }),
    );
    setErr("");
    setModal("enter");
  }

  async function submitPanel(submitNow: boolean) {
    if (!activePanel) return;
    setErr("");
    setReadingErrors({});
    if (file && file.size > DEFAULT_MAX_UPLOAD_BYTES) {
      setErr(`Attachment exceeds ${DEFAULT_MAX_UPLOAD_MB} MB limit. Compress or split the file before uploading.`);
      return;
    }
    const def = PANEL_MAP.get(activePanel.panelKey);
    if (submitNow && def) {
      const fieldErrs: Record<string, string> = {};
      def.parameters.forEach((param, idx) => {
        const raw = readings.find((r) => r.parameterId === param.id);
        if (raw) {
          try {
            parseParameterReading(param, raw, idx, raw.unit);
          } catch (e) {
            fieldErrs[param.id] = e instanceof Error ? e.message : "Invalid value.";
          }
        }
      });
      if (Object.keys(fieldErrs).length) {
        setReadingErrors(fieldErrs);
        setErr("Fix the highlighted parameter readings before submitting.");
        return;
      }
    }
    setBusy(true);
    try {
      const payload = {
        op: "Save panel",
        clientRequestId: uuid(),
        panelResultId: activePanel.id,
        submitNow,
        labName,
        reportRef,
        dispatchedAt: dispatchedAt ? new Date(dispatchedAt).toISOString() : undefined,
        receivedAt: receivedAt ? new Date(receivedAt).toISOString() : undefined,
        transportConditions,
        transportDeviations,
        linkedSampleIds: linkedSamples,
        summaryNote,
        readings: readings.map((r) => ({
          ...r,
          reportedValue:
            r.valueState === "reported" && !r.reportedValue.trim() && !submitNow ? "" : r.reportedValue,
        })),
      };
      let res: Response;
      if (file) {
        const fd = new FormData();
        fd.set("op", "Save panel");
        fd.set("payload", JSON.stringify(payload));
        fd.set("file", file);
        res = await clientFetch(baseUrl, { method: "POST", headers: { "X-Cube": "1" }, body: fd });
      } else {
        res = await clientFetch(baseUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Cube": "1" },
          body: JSON.stringify(payload),
        });
      }
      const data = (await res.json()) as { testing?: TestingPayload; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save panel result.");
      if (data.testing) setTesting(data.testing);
      setModal("");
      notify(submitNow ? "Panel submitted for manager review." : "Draft saved.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save panel.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <section className="card content">Loading TATA pilot water testing module…</section>;

  const activePlan = testing?.activePlan || null;
  const samples = testing?.samples || [];
  const schedule = testing?.schedule || [];
  const summary = testing?.summary;

  // Filtered samples
  const filteredSamples = samples.filter((s) => {
    if (streamFilter && s.waterStream !== streamFilter) return false;
    if (
      pointQuery.trim() &&
      ![s.sampleCode, s.samplingPoint, s.waterStream, nameOf(s.collectorId)]
        .join(" ")
        .toLowerCase()
        .includes(pointQuery.trim().toLowerCase())
    ) {
      return false;
    }
    const matchingPanels = s.panels.filter((p) => {
      if (panelFilter && p.panelKey !== panelFilter) return false;
      if (statusFilter && p.status.toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (monthFilter && activePlan) {
        const sched = schedule.find((x) => x.id === p.scheduleItemId);
        if (sched && String(sched.projectMonth) !== monthFilter) return false;
      }
      return true;
    });
    return matchingPanels.length > 0;
  });

  const filteredSchedule = schedule.filter((item) => {
    if (monthFilter && String(item.projectMonth) !== monthFilter) return false;
    if (panelFilter && item.panelKey !== panelFilter) return false;
    if (statusFilter && item.status !== statusFilter) return false;
    return true;
  });

  const dueOrOverdue = schedule.filter(
    (item) => item.enabled && (item.status === "overdue" || item.status === "due" || item.status === "returned"),
  );
  const filteredCards = computeFilteredSummary(schedule, monthFilter, panelFilter, "");

  return (
    <div className="stack">
      <div className="notice">
        <LockKeyhole />
        Bathing reuse is on hold. Reviewed test records document laboratory/site work only and do not authorize bathing
        reuse.
      </div>

      {err && (
        <div role="alert" className="notice danger">
          <TriangleAlert />
          {err}
        </div>
      )}

      {/* Plan activation banner for manager if no active plan */}
      {admin && !activePlan && (
        <section className="card content">
          <div className="row">
            <h2>Activate TATA Pilot Testing Plan</h2>
            <button className="primary" onClick={openPlanModal}>
              <Settings />
              Configure & Activate Plan
            </button>
          </div>
          <p>
            Review and confirm the 6-month TATA pilot testing schedule (BIS 10500:2012 Physical/Core, Chemical,
            Biological, Toxic, Radioactive, Monthly Comprehensive, and Dermal & Toxicology) before technicians log
            scheduled samples.
          </p>
        </section>
      )}

      {/* 6-Month Dashboard Summary */}
      {summary && activePlan && (
        <>
          <div className="metrics">
            <button className="card metric" onClick={() => setSubTab("schedule")}>
              <span className="row">
                Planned {monthFilter ? `(M${monthFilter})` : "(6 mo)"}
                <span className="box blue">
                  <CalendarDays size={18} />
                </span>
              </span>
              <b>{filteredCards.planned}</b>
              <small>Plan v{activePlan.version} · Start {short(activePlan.pilotStart, true)}</small>
            </button>
            <button className="card metric" onClick={() => { setSubTab("samples"); setStatusFilter(""); }}>
              <span className="row">
                Collected
                <span className="box purple">
                  <Beaker size={18} />
                </span>
              </span>
              <b>{filteredCards.collected}</b>
              <small>Scheduled slots with samples</small>
            </button>
            <button className="card metric" onClick={() => { setSubTab("samples"); setStatusFilter("Submitted"); }}>
              <span className="row">
                Submitted
                <span className="box orange">
                  <FlaskConical size={18} />
                </span>
              </span>
              <b>{filteredCards.submitted}</b>
              <small>Awaiting manager review</small>
            </button>
            <button className="card metric" onClick={() => { setSubTab("samples"); setStatusFilter("Reviewed"); }}>
              <span className="row">
                Reviewed
                <span className="box teal">
                  <Check size={18} />
                </span>
              </span>
              <b>{filteredCards.reviewed}</b>
              <small>Released to client view</small>
            </button>
            <button className="card metric" onClick={() => { setSubTab("schedule"); setStatusFilter("overdue"); }}>
              <span className="row">
                Overdue
                <span className="box red">
                  <TriangleAlert size={18} />
                </span>
              </span>
              <b>{filteredCards.overdue}</b>
              <small>Past due window (enabled only)</small>
            </button>
          </div>

          {/* Months 1-6 Strip */}
          <div className="schedule">
            {summary.byMonth.map((m) => (
              <button
                key={m.month}
                className="card"
                onClick={() => {
                  setMonthFilter(monthFilter === String(m.month) ? "" : String(m.month));
                }}
              >
                <span className="box blue">M{m.month}</span>
                <span>
                  Month {m.month} ({short(m.start)} – {short(m.end)})
                  <small>
                    {m.reviewed}/{m.planned} reviewed · {m.overdue} overdue
                  </small>
                </span>
              </button>
            ))}
          </div>

          {/* Panel Summary Strip */}
          <div className="schedule">
            {summary.byPanel.map((p) => (
              <button
                key={p.panelKey}
                className="card"
                onClick={() => setPanelFilter(panelFilter === p.panelKey ? "" : p.panelKey)}
              >
                <span className={"box " + (p.enabled ? "purple" : "muted")}>
                  <Building2 size={18} />
                </span>
                <span>
                  {p.label}
                  <small>
                    {p.enabled
                      ? `${p.collected}/${p.planned} collected · ${p.reviewed} reviewed (PDF ~${p.approxTotal})`
                      : "Optional · Disabled"}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Technician Due / Returned Queue */}
      {field && dueOrOverdue.length > 0 && (
        <section className="card queue">
          <div className="row">
            <h2>
              Due & Overdue Tests <em>{dueOrOverdue.length}</em>
            </h2>
            <button className="primary" onClick={() => openCollectModal()}>
              <Plus />
              Unscheduled Sample
            </button>
          </div>
          {dueOrOverdue.slice(0, 6).map((item) => {
            const def = PANEL_MAP.get(item.panelKey);
            return (
              <button key={item.id} className="task" onClick={() => openCollectModal(item)}>
                <span className={"box " + (item.status === "overdue" ? "red" : "orange")}>
                  <FlaskConical size={18} />
                </span>
                <span>
                  <strong>
                    {def?.label || item.panelKey} · Month {item.projectMonth}
                  </strong>
                  <small>
                    Due {short(item.dueStart)} – {short(item.dueEnd)} · Status: {item.status}
                  </small>
                </span>
                <Pill s={item.status || "due"} />
                <ChevronRight size={17} />
              </button>
            );
          })}
        </section>
      )}

      {/* Toolbar & Sub-tabs */}
      <section className="card register">
        <div className="tools">
          <button
            className={subTab === "samples" ? "primary" : "secondary"}
            onClick={() => setSubTab("samples")}
          >
            Samples & Results ({samples.length})
          </button>
          <button
            className={subTab === "schedule" ? "primary" : "secondary"}
            onClick={() => setSubTab("schedule")}
          >
            6-Month Schedule ({schedule.length})
          </button>
          <button
            className={subTab === "legacy" ? "primary" : "secondary"}
            onClick={() => setSubTab("legacy")}
          >
            Legacy Tests ({legacyTests.length})
          </button>

          <div className="space" />

          {!readonly && activePlan && (
            <button className="primary" onClick={() => openCollectModal()}>
              <Plus />
              Collect / Log Sample
            </button>
          )}
          {admin && (
            <button className="secondary" onClick={openPlanModal}>
              <Settings />
              {activePlan ? `Plan v${activePlan.version}` : "Activate Plan"}
            </button>
          )}
          <PrivateDownload className="secondary" href={`${baseUrl}&export=csv`} filename="cube-water-testing.csv">
            <Download size={16} />
            Export CSV
          </PrivateDownload>
          {!isNativeApp()&&<button className="secondary" onClick={() => window.print()}>
            <Printer size={16} />
            Print
          </button>}
        </div>

        {/* Filters */}
        {subTab !== "legacy" && (
          <div className="tools">
            <label className="search">
              <Search size={17} />
              <input
                placeholder="Search sample ID, point, collector"
                value={pointQuery}
                onChange={(e) => setPointQuery(e.target.value)}
              />
            </label>
            <select aria-label="Filter by month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
              <option value="">All months (M1–6)</option>
              {[1, 2, 3, 4, 5, 6].map((m) => (
                <option key={m} value={String(m)}>
                  Month {m}
                </option>
              ))}
            </select>
            <select aria-label="Filter by panel" value={panelFilter} onChange={(e) => setPanelFilter(e.target.value)}>
              <option value="">All panels</option>
              {TATA_PANELS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
            <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {(subTab === "samples"
                ? ["Draft", "Submitted", "Returned", "Reviewed"]
                : ["scheduled", "due", "overdue", "collected", "submitted", "returned", "reviewed", "disabled"]
              ).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {subTab === "samples" && (
              <select aria-label="Filter by stream" value={streamFilter} onChange={(e) => setStreamFilter(e.target.value)}>
                <option value="">All streams</option>
                {WATER_STREAMS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            )}
            {(monthFilter || panelFilter || statusFilter || streamFilter || pointQuery) && (
              <button
                className="link"
                onClick={() => {
                  setMonthFilter("");
                  setPanelFilter("");
                  setStatusFilter("");
                  setStreamFilter("");
                  setPointQuery("");
                }}
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Sub-tab 1: Samples & Panel Results */}
        {subTab === "samples" && (
          <div className="tablewrap">
            {!filteredSamples.length ? (
              <div className="empty">No matching water testing samples yet.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Sample ID</th>
                    <th>Collected (IST)</th>
                    <th>Stream & Point</th>
                    <th>Panels</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredSamples.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => {
                        setActiveSample(s);
                        setModal("sample");
                      }}
                    >
                      <td>
                        <strong>{s.sampleCode}</strong>
                        <small> Plan v{s.planVersion}{s.isUnscheduled ? " · Unscheduled" : ""}</small>
                      </td>
                      <td>
                        {short(s.collectedDate, true)} · {s.collectedTime}
                      </td>
                      <td>
                        {s.waterStream} · {s.samplingPoint}
                      </td>
                      <td>
                        {s.panels.map((p) => PANEL_MAP.get(p.panelKey)?.label || p.panelKey).join(", ")}
                      </td>
                      <td>
                        {s.panels.map((p) => (
                          <React.Fragment key={p.id}>
                            <Pill s={p.status} />{" "}
                          </React.Fragment>
                        ))}
                      </td>
                      <td>
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Sub-tab 2: 6-Month Schedule */}
        {subTab === "schedule" && (
          <div className="tablewrap">
            {!filteredSchedule.length ? (
              <div className="empty">No scheduled items match the current filter.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Panel</th>
                    <th>Scheduled Date</th>
                    <th>Due Window</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredSchedule.slice(0, 120).map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        if (admin) {
                          setActiveSchedItem(item);
                          setEditSchedDate(item.scheduledDate);
                          setEditDueStart(item.dueStart);
                          setEditDueEnd(item.dueEnd);
                          setModal("schedItem");
                        } else if (!readonly && item.enabled && !item.panelResultId) {
                          openCollectModal(item);
                        }
                      }}
                    >
                      <td>Month {item.projectMonth} (#{item.slotIndex})</td>
                      <td>{PANEL_MAP.get(item.panelKey)?.label || item.panelKey}</td>
                      <td>{short(item.scheduledDate, true)}</td>
                      <td>
                        {short(item.dueStart)} – {short(item.dueEnd)}
                      </td>
                      <td>
                        <Pill s={item.status || "scheduled"} />
                      </td>
                      <td>
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Sub-tab 3: Legacy Free-Text Test Records */}
        {subTab === "legacy" && (
          <div className="tablewrap">
            {!legacyTests.length ? (
              <div className="empty">No legacy free-text test records.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Sample ID</th>
                    <th>Test Type</th>
                    <th>Date</th>
                    <th>Recorded by</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {legacyTests.map((r) => (
                    <tr key={r.id} onClick={() => onOpenLegacy(r)}>
                      <td>
                        <FileText size={15} /> {r.sample}
                      </td>
                      <td>{r.stage}</td>
                      <td>{short(r.date, true)}</td>
                      <td>{nameOf(r.by)}</td>
                      <td>
                        <Pill s={r.status} />
                      </td>
                      <td>
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      {/* Modal Dialogs */}
      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setModal("");
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current && !busy) setModal("");
        }}
      >
        {modal && (
          <div className="inside">
            <div className="row">
              <h2>
                {modal === "plan"
                  ? "Configure & Activate TATA Pilot Testing Plan"
                  : modal === "collect"
                    ? "Collect Water Sample"
                    : modal === "enter"
                      ? `Enter Results · ${PANEL_MAP.get(activePanel?.panelKey || "physical")?.label}`
                      : modal === "sample"
                        ? `Sample ${activeSample?.sampleCode}`
                        : modal === "review"
                          ? `${reviewDecision === "Reviewed" ? "Review" : "Return"} Panel Submission`
                          : "Confirm Schedule Dates"}
              </h2>
              <button className="icon" disabled={busy} onClick={() => setModal("")}>
                ✕
              </button>
            </div>

            {err && (
              <div role="alert" className="notice danger">
                {err}
              </div>
            )}

            {/* 1. Plan Activation Modal */}
            {modal === "plan" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postJson({
                    op: "Activate plan",
                    clientRequestId: planRequestIdRef.current || uuid(),
                    pilotStart,
                    coreMappingConfirmed: coreConfirmed,
                    optionalTests: optTests,
                    units: planUnits,
                  });
                }}
              >
                <label>
                  Pilot Start Date (IST)
                  <input type="date" required value={pilotStart} onChange={(e) => setPilotStart(e.target.value)} />
                </label>

                <label className="check">
                  <input
                    type="checkbox"
                    checked={coreConfirmed}
                    onChange={(e) => setCoreConfirmed(e.target.checked)}
                    required
                  />
                  Confirm mapping: “Core Parameters” in schedule → Physical / Core Parameters panel (Colour, Odour, pH,
                  Turbidity, TSS)
                </label>

                <div className="stack">
                  <strong>Optional OECD Toxicology Tests (Months 2, 3, 4)</strong>
                  {OPTIONAL_PANEL_KEYS.map((k) => {
                    const def = PANEL_MAP.get(k)!;
                    return (
                      <label key={k} className="check">
                        <input
                          type="checkbox"
                          checked={!!optTests[k]}
                          onChange={(e) => setOptTests({ ...optTests, [k]: e.target.checked })}
                        />
                        {def.label}
                      </label>
                    );
                  })}
                </div>

                <div className="actions">
                  <button type="button" className="secondary" disabled={busy} onClick={() => setModal("")}>
                    Cancel
                  </button>
                  <button type="submit" className="primary" disabled={busy}>
                    {busy ? "Activating…" : "Confirm & Activate Plan"}
                  </button>
                </div>
              </form>
            )}

            {/* 2. Collect Sample Modal */}
            {modal === "collect" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postJson({
                    op: "Create sample",
                    clientRequestId: uuid(),
                    sampleCode,
                    collectedDate,
                    collectedTime,
                    samplingPoint,
                    waterStream,
                    isUnscheduled,
                    notes: sampleNotes,
                    panels: selectedPanels,
                  });
                }}
              >
                <div className="pair">
                  <label>
                    Sample ID
                    <input required value={sampleCode} onChange={(e) => setSampleCode(e.target.value)} />
                  </label>
                  <label>
                    Sampling Point
                    <input required value={samplingPoint} onChange={(e) => setSamplingPoint(e.target.value)} />
                  </label>
                </div>
                <div className="pair">
                  <label>
                    Collection Date (IST)
                    <input
                      type="date"
                      required
                      max={today}
                      value={collectedDate}
                      onChange={(e) => setCollectedDate(e.target.value)}
                    />
                  </label>
                  <label>
                    Collection Time (IST)
                    <input type="time" required value={collectedTime} onChange={(e) => setCollectedTime(e.target.value)} />
                  </label>
                </div>
                <label>
                  Water Stream
                  <select value={waterStream} onChange={(e) => setWaterStream(e.target.value)}>
                    {WATER_STREAMS.map((w) => (
                      <option key={w}>{w}</option>
                    ))}
                  </select>
                </label>

                <div className="stack">
                  <strong>Panels Requested Under This Sample ID</strong>
                  {TATA_PANELS.map((p) => {
                    const checked = selectedPanels.some((x) => x.panelKey === p.key);
                    return (
                      <label key={p.key} className="check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedPanels([...selectedPanels, { panelKey: p.key }]);
                            } else {
                              setSelectedPanels(selectedPanels.filter((x) => x.panelKey !== p.key));
                            }
                          }}
                        />
                        {p.label}
                      </label>
                    );
                  })}
                </div>

                <label>
                  Collection Notes (optional)
                  <textarea rows={2} value={sampleNotes} onChange={(e) => setSampleNotes(e.target.value)} />
                </label>

                <div className="actions">
                  <button type="button" className="secondary" disabled={busy} onClick={() => setModal("")}>
                    Cancel
                  </button>
                  <button type="submit" className="primary" disabled={busy || !selectedPanels.length}>
                    {busy ? "Saving…" : "Save Sample Draft"}
                  </button>
                </div>
              </form>
            )}

            {/* 3. Sample Detail Modal */}
            {modal === "sample" && activeSample && (
              <div className="stack">
                <dl>
                  <dt>Sample ID</dt>
                  <dd>{activeSample.sampleCode}</dd>
                  <dt>Plan Version</dt>
                  <dd>v{activeSample.planVersion}</dd>
                  <dt>Collected (IST)</dt>
                  <dd>
                    {short(activeSample.collectedDate, true)} · {activeSample.collectedTime}
                  </dd>
                  <dt>Stream & Point</dt>
                  <dd>
                    {activeSample.waterStream} · {activeSample.samplingPoint}
                  </dd>
                  <dt>Collector</dt>
                  <dd>{nameOf(activeSample.collectorId)}</dd>
                </dl>

                {activeSample.panels.map((p) => (
                  <section key={p.id} className="card content">
                    <div className="row">
                      <h3>
                        {PANEL_MAP.get(p.panelKey)?.label || p.panelKey} (Rev {p.revision})
                      </h3>
                      <Pill s={p.status} />
                    </div>
                    {p.isLabPanel && (
                      <small>
                        Lab: {p.labName || "—"} · Report Ref: {p.reportRef || "—"}
                        {p.transportConditions ? ` · Transport: ${p.transportConditions}` : ""}
                        {p.transportDeviations ? ` · Deviations: ${p.transportDeviations}` : ""}
                      </small>
                    )}

                    {p.readings.length > 0 && (
                      <div className="tablewrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Parameter</th>
                              <th>State</th>
                              <th>Value</th>
                              <th>Unit</th>
                              <th>Method / DL</th>
                            </tr>
                          </thead>
                          <tbody>
                            {p.readings.map((r) => (
                              <tr key={r.parameterId}>
                                <td>{r.parameterLabel}</td>
                                <td>{r.valueState}</td>
                                <td>{r.reportedValue ?? "—"}</td>
                                <td>{r.unit || "—"}</td>
                                <td>{[r.method, r.detectionLimit].filter(Boolean).join(" · ") || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {p.summaryNote && <p>{p.summaryNote}</p>}

                    {p.evidence.map((ev) => (
                      <PrivateDownload key={ev.id} href={`${baseUrl}&evidence=${ev.id}`} filename={ev.filename}>
                        <Download size={15} /> {ev.filename} (Rev {ev.revision})
                      </PrivateDownload>
                    ))}

                    {!readonly && p.reviewNotes && (
                      <div className="notice">
                        <strong>Internal review notes:</strong> {p.reviewNotes}
                      </div>
                    )}

                    {p.history && p.history.length > 0 && (
                      <div className="stack" style={{ marginTop: "0.75rem", maxHeight: "220px", overflowY: "auto" }}>
                        <strong>Revision & Review History</strong>
                        {p.history.map((h) => {
                          const tone =
                            h.action === "Reviewed"
                              ? "teal"
                              : h.action === "Returned"
                                ? "red"
                                : h.action === "Submitted" || h.action === "Resubmitted"
                                  ? "orange"
                                  : "muted";
                          return (
                            <div key={h.id} className="card content" style={{ padding: "0.6rem 0.75rem" }}>
                              <div className="row">
                                <span className={"pill " + tone}>
                                  Rev {h.revision} · {h.action}
                                </span>
                                <small>{stamp(h.actorAt)}</small>
                              </div>
                              <small>By {nameOf(h.actorId)}</small>
                              {!readonly && h.notes && <small style={{ display: "block", marginTop: "0.25rem" }}>Reason / Note: {h.notes}</small>}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="actions">
                      {!readonly && (p.status === "Draft" || p.status === "Returned") && (
                        <button className="primary" onClick={() => openEnterModal(activeSample, p)}>
                          {p.status === "Returned" ? "Correct & Resubmit" : "Enter Results / Submit"}
                        </button>
                      )}
                      {admin && p.status === "Submitted" && (
                        <>
                          <button
                            className="primary"
                            onClick={() => {
                              setActivePanel(p);
                              setReviewDecision("Reviewed");
                              setReviewNotes("");
                              setModal("review");
                            }}
                          >
                            Mark Reviewed
                          </button>
                          <button
                            className="secondary"
                            onClick={() => {
                              setActivePanel(p);
                              setReviewDecision("Returned");
                              setReviewNotes("");
                              setModal("review");
                            }}
                          >
                            Return
                          </button>
                        </>
                      )}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {/* 4. Enter Panel Results Modal */}
            {modal === "enter" && activePanel && (
              <div className="stack">
                {activePanel.isLabPanel && (
                  <>
                    <div className="pair">
                      <label>
                        Laboratory Name
                        <input value={labName} onChange={(e) => setLabName(e.target.value)} />
                      </label>
                      <label>
                        Lab Report Reference
                        <input value={reportRef} onChange={(e) => setReportRef(e.target.value)} />
                      </label>
                    </div>
                    <div className="pair">
                      <label>
                        Dispatched At
                        <input
                          type="datetime-local"
                          value={dispatchedAt}
                          onChange={(e) => setDispatchedAt(e.target.value)}
                        />
                      </label>
                      <label>
                        Received At
                        <input
                          type="datetime-local"
                          value={receivedAt}
                          onChange={(e) => setReceivedAt(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="pair">
                      <label>
                        Transport Conditions
                        <input
                          placeholder="e.g. Ice box 4 °C"
                          value={transportConditions}
                          onChange={(e) => setTransportConditions(e.target.value)}
                        />
                      </label>
                      <label>
                        Transport Deviations
                        <input
                          placeholder="None or recorded deviation"
                          value={transportDeviations}
                          onChange={(e) => setTransportDeviations(e.target.value)}
                        />
                      </label>
                    </div>
                  </>
                )}

                {activePanel.panelKey === "monthly_comprehensive" && (
                  <div className="stack">
                    <strong>Link Supporting Samples</strong>
                    {samples
                      .filter((x) => x.id !== activeSample?.id)
                      .map((s) => (
                        <label key={s.id} className="check">
                          <input
                            type="checkbox"
                            checked={linkedSamples.includes(s.id)}
                            onChange={(e) =>
                              setLinkedSamples(
                                e.target.checked ? [...linkedSamples, s.id] : linkedSamples.filter((id) => id !== s.id),
                              )
                            }
                          />
                          {s.sampleCode} ({short(s.collectedDate)})
                        </label>
                      ))}
                  </div>
                )}

                {readings.map((r, idx) => {
                  const def = PANEL_MAP.get(activePanel.panelKey)?.parameters[idx];
                  return (
                    <div key={r.parameterId} className="card content">
                      <strong>{def?.label || r.parameterId}</strong>
                      <div className="pair">
                        <label>
                          State
                          <select
                            value={r.valueState}
                            onChange={(e) => {
                              const next = [...readings];
                              next[idx] = { ...r, valueState: e.target.value as ValueState };
                              setReadings(next);
                            }}
                          >
                            <option value="reported">Reported</option>
                            <option value="missing">Missing</option>
                            <option value="not_tested">Not tested</option>
                          </select>
                        </label>
                        <label>
                          Reported Value
                          <input
                            disabled={r.valueState !== "reported"}
                            placeholder={def?.placeholder || ""}
                            value={r.reportedValue}
                            onChange={(e) => {
                              const next = [...readings];
                              next[idx] = { ...r, reportedValue: e.target.value };
                              setReadings(next);
                            }}
                          />
                        </label>
                      </div>
                      <div className="pair">
                        <label>
                          Unit
                          <input
                            value={r.unit}
                            onChange={(e) => {
                              const next = [...readings];
                              next[idx] = { ...r, unit: e.target.value };
                              setReadings(next);
                            }}
                          />
                        </label>
                        <label>
                          Method / Detection Limit (if on report)
                          <input
                            placeholder="Method"
                            value={r.method}
                            onChange={(e) => {
                              const next = [...readings];
                              next[idx] = { ...r, method: e.target.value };
                              setReadings(next);
                            }}
                          />
                        </label>
                      </div>
                      {readingErrors[r.parameterId] && (
                        <small role="alert" style={{ color: "#b91c1c", display: "block", marginTop: "0.25rem" }}>
                          {readingErrors[r.parameterId]}
                        </small>
                      )}
                    </div>
                  );
                })}

                <label>
                  Summary / Observations
                  <textarea rows={2} value={summaryNote} onChange={(e) => setSummaryNote(e.target.value)} />
                </label>

                <label>
                  Attach Lab Report / Evidence (PDF, JPG, PNG up to 4 MB)
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>

                <div className="actions">
                  <button type="button" className="secondary" disabled={busy} onClick={() => setModal("")}>
                    Cancel
                  </button>
                  <button type="button" className="secondary" disabled={busy} onClick={() => void submitPanel(false)}>
                    Save Draft
                  </button>
                  <button type="button" className="primary" disabled={busy} onClick={() => void submitPanel(true)}>
                    {busy ? "Submitting…" : "Submit for Review"}
                  </button>
                </div>
              </div>
            )}

            {/* 5. Manager Review / Return Modal */}
            {modal === "review" && activePanel && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postJson({
                    op: "Review panel",
                    panelResultId: activePanel.id,
                    decision: reviewDecision,
                    notes: reviewNotes,
                  });
                }}
              >
                <label>
                  {reviewDecision === "Returned" ? "Reason for Return (required)" : "Internal Review Notes (private)"}
                  <textarea
                    rows={3}
                    required={reviewDecision === "Returned"}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                  />
                </label>
                <div className="actions">
                  <button type="button" className="secondary" disabled={busy} onClick={() => setModal("")}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={reviewDecision === "Returned" ? "primary redbtn" : "primary"}
                    disabled={busy}
                  >
                    {busy ? "Saving…" : reviewDecision === "Returned" ? "Return Submission" : "Confirm Reviewed"}
                  </button>
                </div>
              </form>
            )}

            {/* 6. Confirm Schedule Item Dates Modal */}
            {modal === "schedItem" && activeSchedItem && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postJson({
                    op: "Confirm schedule item",
                    itemId: activeSchedItem.id,
                    scheduledDate: editSchedDate,
                    dueStart: editDueStart,
                    dueEnd: editDueEnd,
                  });
                }}
              >
                <label>
                  Scheduled Date (IST)
                  <input type="date" required value={editSchedDate} onChange={(e) => setEditSchedDate(e.target.value)} />
                </label>
                <div className="pair">
                  <label>
                    Due Window Start
                    <input type="date" required value={editDueStart} onChange={(e) => setEditDueStart(e.target.value)} />
                  </label>
                  <label>
                    Due Window End
                    <input type="date" required value={editDueEnd} onChange={(e) => setEditDueEnd(e.target.value)} />
                  </label>
                </div>
                <div className="actions">
                  <button type="button" className="secondary" disabled={busy} onClick={() => setModal("")}>
                    Cancel
                  </button>
                  <button type="submit" className="primary" disabled={busy}>
                    {busy ? "Saving…" : "Confirm Dates"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
