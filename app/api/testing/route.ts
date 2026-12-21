import { randomUUID } from "node:crypto";
import { identify, type Identity } from "../../../lib/access";
import { notifySubscribers } from "../../../lib/realtime";
import { ALLOWED_UPLOAD_MIME_TYPES, maxUploadBytes, maxUploadLabel } from "../../../lib/upload-config";
import { readProject } from "../../../db";
import {
  activateTestingPlan,
  confirmScheduleDates,
  createSampleWithPanels,
  loadTestingData,
  readTestingEvidence,
  reviewPanelResult,
  savePanelResult,
} from "../../../db/testing";
import { client, clientCan, manager, ProjectInputError, requireThat, tech, type Person, type Project } from "../../model";
import { buildTestingCsv, filterTestingForRole, type PanelKey } from "../../testing-model";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };

class AccessError extends Error {
  constructor(message: string, public status = 403) {
    super(message);
  }
}

function member(p: Project, identity: Identity, demo: boolean, role: string | null) {
  if (demo) return p.people.find((x) => x.id === (role || "owner"));
  return identity.local ? p.people[0] : p.people.find((x) => x.uid === identity.userId);
}

async function resolveContext(req: Request) {
  const identity = await identify(req.headers);
  if (!identity) throw new AccessError("Please sign in to open this project.", 401);
  const params = new URL(req.url).searchParams;
  const workspace = await readProject("project");
  if (!workspace && !identity.local) {
    throw new AccessError("This workspace has not been set up yet.");
  }
  const owner = identity.local || workspace?.p.people[0]?.uid === identity.userId;
  const mode = params.get("mode");
  const demo = owner && (mode === "demo" || (identity.local && mode !== "project"));
  const name = demo ? "demo" : "project";
  const current = demo ? await readProject("demo") : workspace;
  if (!current) throw new AccessError("Workspace unavailable.");
  const person = member(current.p, identity, demo, params.get("role"));
  if (!person || !person.active) {
    throw new AccessError("Access unavailable. Ask your project manager to check your team membership.");
  }
  return { identity, name, demo, owner, person, p: current.p, params };
}

function nameLookup(people: Person[]) {
  const map = new Map(people.map((u) => [u.id, u.name]));
  return (id: string) => map.get(id) || "Project team";
}

async function handle(req: Request) {
  const ctx = await resolveContext(req);
  const { name, person, p, params } = ctx;
  const isAdmin = person.role === manager;
  const isClient = person.role === client;
  const isTech = person.role === tech;
  const clientAllowed = clientCan(p, "Test");

  if (req.method === "GET") {
    if (params.has("evidence")) {
      if (isClient && !clientAllowed) return new Response("Unavailable", { status: 403, headers });
      const ev = await readTestingEvidence(name, params.get("evidence")!);
      if (!ev) return new Response("Unavailable", { status: 404, headers });
      if (isClient && ev.panelStatus !== "Reviewed") {
        return new Response("Unavailable", { status: 403, headers });
      }
      return new Response(Uint8Array.from(ev.content), {
        headers: {
          ...headers,
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(ev.filename)}`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const raw = await loadTestingData(name);
    const filtered = filterTestingForRole(raw, person.role, person.id, clientAllowed);

    if (params.get("export") === "csv") {
      if (isClient && !clientAllowed) return new Response("Unavailable", { status: 403, headers });
      const csv = buildTestingCsv(filtered, nameLookup(p.people), isClient);
      return new Response(csv, {
        headers: {
          ...headers,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="tata-water-testing-${name}.csv"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return Response.json(filtered, { headers });
  }

  if (req.method === "POST") {
    requireThat(req.headers.get("X-Cube") === "1", "Unsupported request.");
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host")) {
      throw new AccessError("Cross-site request refused.");
    }
    requireThat(!isClient, "Clients have read-only access.");

    const contentType = req.headers.get("content-type") || "";
    let op = "";
    let body: Record<string, unknown> = {};
    let attachment: { key: string; filename: string; mimeType: string; sizeBytes: number; content: Buffer } | undefined;

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData().catch(() => {
        throw new ProjectInputError("Invalid form data.");
      });
      op = String(fd.get("op") || "");
      const payloadRaw = fd.get("payload");
      if (typeof payloadRaw === "string" && payloadRaw) {
        body = JSON.parse(payloadRaw) as Record<string, unknown>;
      }
      const upload = fd.get("file");
      if (upload && typeof upload !== "string" && upload.size > 0) {
        const limit = maxUploadBytes();
        requireThat(
          upload.size <= limit && (ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(upload.type),
          `Attach a PDF, JPG or PNG up to ${maxUploadLabel()}.`,
        );
        attachment = {
          key: `${name}/test-${randomUUID()}`,
          filename: upload.name.slice(0, 150),
          mimeType: upload.type,
          sizeBytes: upload.size,
          content: Buffer.from(await upload.arrayBuffer()),
        };
      }
    } else {
      body = (await req.json().catch(() => {
        throw new ProjectInputError("Invalid JSON request.");
      })) as Record<string, unknown>;
      op = String(body.op || "");
    }

    let result: unknown = {};
    switch (op) {
      case "Activate plan": {
        requireThat(isAdmin, "Only the project manager can activate the testing plan.");
        result = await activateTestingPlan(name, person.id, {
          clientRequestId: body.clientRequestId ? String(body.clientRequestId) : undefined,
          pilotStart: String(body.pilotStart || ""),
          coreMappingConfirmed: Boolean(body.coreMappingConfirmed),
          optionalTests: (body.optionalTests as Record<string, boolean>) || {},
          units: (body.units as Record<string, string>) || {},
        });
        break;
      }
      case "Confirm schedule item": {
        requireThat(isAdmin, "Only the project manager can confirm schedule dates.");
        await confirmScheduleDates(
          name,
          person.id,
          String(body.itemId || ""),
          String(body.scheduledDate || ""),
          String(body.dueStart || ""),
          String(body.dueEnd || ""),
        );
        break;
      }
      case "Create sample": {
        requireThat(isAdmin || isTech, "Action unavailable for this role.");
        result = await createSampleWithPanels(name, person.id, {
          clientRequestId: body.clientRequestId ? String(body.clientRequestId) : undefined,
          sampleCode: String(body.sampleCode || ""),
          collectedDate: String(body.collectedDate || ""),
          collectedTime: String(body.collectedTime || ""),
          samplingPoint: String(body.samplingPoint || ""),
          waterStream: String(body.waterStream || ""),
          collectorId: isAdmin && body.collectorId ? String(body.collectorId) : person.id,
          isUnscheduled: Boolean(body.isUnscheduled),
          notes: String(body.notes || ""),
          panels: Array.isArray(body.panels)
            ? (body.panels as Array<{ panelKey: PanelKey; scheduleItemId?: string }>)
            : [],
        });
        break;
      }
      case "Save panel": {
        requireThat(isAdmin || isTech, "Action unavailable for this role.");
        result = await savePanelResult(
          name,
          person.id,
          isAdmin,
          {
            clientRequestId: body.clientRequestId ? String(body.clientRequestId) : undefined,
            panelResultId: String(body.panelResultId || ""),
            submitNow: Boolean(body.submitNow),
            labName: body.labName !== undefined ? String(body.labName) : undefined,
            reportRef: body.reportRef !== undefined ? String(body.reportRef) : undefined,
            dispatchedAt: body.dispatchedAt ? String(body.dispatchedAt) : undefined,
            receivedAt: body.receivedAt ? String(body.receivedAt) : undefined,
            transportConditions: body.transportConditions !== undefined ? String(body.transportConditions) : undefined,
            transportDeviations: body.transportDeviations !== undefined ? String(body.transportDeviations) : undefined,
            linkedSampleIds: Array.isArray(body.linkedSampleIds) ? body.linkedSampleIds.map(String) : [],
            summaryNote: body.summaryNote !== undefined ? String(body.summaryNote) : undefined,
            readings: Array.isArray(body.readings) ? (body.readings as Parameters<typeof savePanelResult>[3]["readings"]) : [],
          },
          attachment,
        );
        break;
      }
      case "Review panel": {
        requireThat(isAdmin, "Only the project manager can review or return test submissions.");
        const decision = String(body.decision || "");
        requireThat(decision === "Reviewed" || decision === "Returned", "Invalid review decision.");
        await reviewPanelResult(
          name,
          person.id,
          String(body.panelResultId || ""),
          decision,
          String(body.notes || ""),
        );
        break;
      }
      default:
        throw new ProjectInputError("Unsupported testing operation.");
    }

    notifySubscribers(name);
    const updated = filterTestingForRole(await loadTestingData(name), person.role, person.id, clientAllowed);
    return Response.json({ result, testing: updated }, { headers });
  }

  return new Response("Method not allowed", { status: 405, headers });
}

async function api(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    if (e instanceof AccessError) return Response.json({ error: e.message }, { status: e.status, headers });
    if (e instanceof ProjectInputError || (e instanceof Error && e.name === "ProjectInputError")) return Response.json({ error: e.message }, { status: 400, headers });
    console.error("Testing API failure", e instanceof Error ? e.message : e);
    return Response.json({ error: "Testing storage unavailable. Please retry." }, { status: 503, headers });
  }
}

export { api as GET, api as POST };
