# Hosur women’s hostel project

This private prototype has one project workspace and an isolated demonstration. People sign in with an email and password. Access is by invitation only. The bootstrap command links the first manager to the project owner. Managers invite everyone else by email and role through a single-use link that expires. Each request checks the person’s active membership on the server. Only the project owner can open the demo. On a developer’s own machine, **Open local demo** opens it without a password. Keep evaluation access private.

## Walkthrough

1. Choose **Open local demo** (or Settings → Switch to demo as the owner) and select Nisha. On My shift, tap Check in. The demo site is a sample location with a 100 m radius, so away from Hosur the attempt shows *Outside the site*. Use **Request manager review**, then record a daily shift report and log a sample. Use synthetic data. Submit leave for a free future date.
2. Switch to the project manager. On Attendance, approve or decline the pending exception with a reason. A pending exception never changes the shift. Open Needs attention, review each new record, and approve or return the report. A returned submission stays in history and the technician can resubmit. Approve or reject leave. Review records only after checking evidence.
3. Raise a mock alert as a technician. A manager acknowledges the alert and records a resolution. The inbox refreshes every 15 seconds with an active page outside dialogs. This is not emergency dispatch.
4. Open Documents. Register a tender using its reference and a scan or physical file location. Open a record to print and separately log the actual copy. Multiple copies are tracked.
5. Use the Client role to inspect approved reports, reviewed tests, attendance, alerts and documents. Clients cannot change records. Leave records are excluded.
6. The separate project workspace starts empty. Confirm scope, dates, team access, client disclosure, approved lab arrangements, sampling plan, site emergency escalation and official forms before any operational use. Never use the demo for real records.

## Implementation notes

Use Node 24 and run `npm test`. MySQL stores each workspace as a versioned JSON document. Attachment bytes live in a separate table and are saved in the same transaction as the record. The whole workspace is read per request. This is a pilot architecture. Normalize records and implement pagination, backups, retention, attachment inspection, robust audit and delivery monitoring before production. Only synthetic fixtures are provisioned in demo. Sample dates remain anchored to first initialization. Real users need a validated access plan. The technician web interface needs connectivity.

The manager view counts submitted and approved volumes, while clients see approved reports only. Each operator should record only their shift contribution. Recovery is daily treated volume divided by reported grey inlet, without tank inventory corrections. Black water is logged separately. No limits, statutory classifications, official forms, or bathing release decisions are inferred.
