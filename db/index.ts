import { createHash, randomBytes } from "node:crypto";
import { createPool, type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import type { Project } from "../app/model";
import { mysqlConfig } from "./config.mjs";

const globalDb = globalThis as typeof globalThis & { cubeMysql?: Pool };

/** The application's shared MySQL pool (also used by Better Auth). */
export function pool() {
  return globalDb.cubeMysql ??= createPool({ ...mysqlConfig(), connectionLimit: 10 });
}

type ProjectRow = RowDataPacket & { version: number; data: string };
type Attachment = { key: string; content: Buffer };
/** Extra statements that must commit atomically with a workspace save. */
type Extra = (connection: PoolConnection) => Promise<void>;

export async function readProject(name: string) {
  const [rows] = await pool().execute<ProjectRow[]>(
    "SELECT version, data FROM projects WHERE name = ?", [name],
  );
  const row = rows[0];
  return row && { p: JSON.parse(row.data) as Project, v: row.version };
}

export async function ensureProject(name: string, project: Project) {
  await pool().execute(
    "INSERT INTO projects (name, version, data) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE name = name",
    [name, JSON.stringify(project)],
  );
}

export async function readVersion(name: string) {
  const [rows] = await pool().execute<(RowDataPacket & { version: number })[]>(
    "SELECT version FROM projects WHERE name = ?", [name],
  );
  return rows[0]?.version;
}

export async function saveProject(name: string, version: number, project: Project, attachment?: Attachment, extra?: Extra) {
  const update = "UPDATE projects SET version = version + 1, data = ? WHERE name = ? AND version = ?";
  const values = [JSON.stringify(project), name, version];
  if (!attachment && !extra) {
    const [result] = await pool().execute<ResultSetHeader>(update, values);
    return result.affectedRows === 1;
  }

  const connection = await pool().getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute<ResultSetHeader>(update, values);
    if (result.affectedRows !== 1) {
      await connection.rollback();
      return false;
    }
    if (attachment) {
      await connection.execute(
        "INSERT INTO attachments (storage_key, project_name, content) VALUES (?, ?, ?)",
        [attachment.key, name, attachment.content],
      );
    }
    if (extra) await extra(connection);
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function readAttachment(name: string, key: string) {
  const [rows] = await pool().execute<(RowDataPacket & { content: Buffer })[]>(
    "SELECT content FROM attachments WHERE project_name = ? AND storage_key = ?", [name, key],
  );
  return rows[0]?.content;
}

// ---------------------------------------------------------------- attendance requests

export type AttendanceRequest = {
  requestId: string; project: string; personId: string; action: string; outcome: string;
  recordId?: string; lat?: number; lng?: number; accuracy?: number; distance?: number; age?: number;
  serverTime: Date; response: Record<string, unknown>;
};
type RequestRow = RowDataPacket & {
  request_id: string; project_name: string; person_id: string; action: string; outcome: string; record_id: string | null;
  latitude: string | null; longitude: string | null; accuracy_m: string | null; distance_m: string | null;
  server_time: Date; response: string;
};
const num = (v: string | null) => (v === null ? undefined : Number(v));

export async function readAttendanceRequest(requestId: string): Promise<AttendanceRequest | undefined> {
  const [rows] = await pool().execute<RequestRow[]>("SELECT * FROM attendance_requests WHERE request_id = ?", [requestId]);
  const r = rows[0];
  if (!r) return undefined;
  return {
    requestId: r.request_id, project: r.project_name, personId: r.person_id, action: r.action, outcome: r.outcome,
    recordId: r.record_id ?? undefined, lat: num(r.latitude), lng: num(r.longitude), accuracy: num(r.accuracy_m),
    distance: num(r.distance_m), serverTime: r.server_time, response: JSON.parse(r.response),
  };
}

/** Inserts the request row; with a connection it joins that transaction. Throws ER_DUP_ENTRY on a repeated id. */
export async function insertAttendanceRequest(a: AttendanceRequest, connection?: PoolConnection) {
  const sql = `INSERT INTO attendance_requests (request_id, project_name, person_id, action, outcome, record_id, latitude, longitude, accuracy_m, distance_m, fix_age_s, server_time, response)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const values = [a.requestId, a.project, a.personId, a.action, a.outcome, a.recordId ?? null,
    a.lat ?? null, a.lng ?? null, a.accuracy ?? null, a.distance ?? null, a.age ?? null, a.serverTime, JSON.stringify(a.response)];
  await (connection ?? pool()).execute(sql, values);
}

// ---------------------------------------------------------------- invitations

export const invitationHours = Number(process.env.CUBE_INVITE_HOURS || 72);
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type Invitation = RowDataPacket & {
  id: string; project_name: string; person_id: string; email: string; role: string; invited_by: string;
  created_at: Date; expires_at: Date; accepted_at: Date | null; accepted_user_id: string | null; revoked_at: Date | null;
};

/** Revokes earlier pending invitations for the person and issues a new single-use token. */
export async function createInvitation(i: { project: string; personId: string; email: string; role: string; invitedBy: string }) {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expires = new Date(now.getTime() + invitationHours * 3600e3);
  const connection = await pool().getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      "UPDATE invitations SET revoked_at = ? WHERE project_name = ? AND person_id = ? AND accepted_at IS NULL AND revoked_at IS NULL",
      [now, i.project, i.personId],
    );
    await connection.execute(
      `INSERT INTO invitations (id, project_name, person_id, email, role, token_hash, invited_by, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), i.project, i.personId, i.email.toLowerCase(), i.role, hashToken(token), i.invitedBy, now, expires],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return { token, expires };
}

export async function revokeInvitations(project: string, personId: string) {
  await pool().execute(
    "UPDATE invitations SET revoked_at = ? WHERE project_name = ? AND person_id = ? AND accepted_at IS NULL AND revoked_at IS NULL",
    [new Date(), project, personId],
  );
}

/** Returns the invitation if it is pending and unexpired. */
export async function findInvitation(token: string) {
  const [rows] = await pool().execute<Invitation[]>("SELECT * FROM invitations WHERE token_hash = ?", [hashToken(token)]);
  const row = rows[0];
  if (!row || row.accepted_at || row.revoked_at || row.expires_at.getTime() <= Date.now()) return undefined;
  return row;
}

/** Atomically claims a pending invitation so that it can be used only once. */
export async function claimInvitation(token: string) {
  const now = new Date();
  const [result] = await pool().execute<ResultSetHeader>(
    "UPDATE invitations SET accepted_at = ? WHERE token_hash = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?",
    [now, hashToken(token), now],
  );
  if (result.affectedRows !== 1) return undefined;
  const [rows] = await pool().execute<Invitation[]>("SELECT * FROM invitations WHERE token_hash = ?", [hashToken(token)]);
  return rows[0];
}

/** Returns a claimed invitation to pending when account creation fails after the claim. */
export async function releaseInvitation(id: string) {
  await pool().execute("UPDATE invitations SET accepted_at = NULL WHERE id = ? AND accepted_user_id IS NULL", [id]);
}

export async function completeInvitation(id: string, userId: string) {
  await pool().execute("UPDATE invitations SET accepted_user_id = ? WHERE id = ?", [userId, id]);
}

/** Pending (unexpired, unused) invitation expiry per person, for the manager's team view. */
export async function pendingInvitations(project: string) {
  const [rows] = await pool().execute<(RowDataPacket & { person_id: string; expires_at: Date })[]>(
    "SELECT person_id, MAX(expires_at) AS expires_at FROM invitations WHERE project_name = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ? GROUP BY person_id",
    [project, new Date()],
  );
  return Object.fromEntries(rows.map((r) => [r.person_id, new Date(r.expires_at).toISOString()]));
}

// ---------------------------------------------------------------- auth users

export async function findAuthUserByEmail(email: string) {
  const [rows] = await pool().execute<(RowDataPacket & { id: string; name: string })[]>(
    "SELECT id, name FROM auth_user WHERE email = ?", [email.toLowerCase()],
  );
  return rows[0];
}

/** Ends every session for a user, e.g. when their membership is removed or their email changes. */
export async function revokeUserSessions(userId: string) {
  await pool().execute("DELETE FROM auth_session WHERE userId = ?", [userId]);
}
