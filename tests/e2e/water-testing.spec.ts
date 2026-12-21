import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const SHOT_DIR = path.resolve("CUBE_Browser_Screenshots");
mkdirSync(SHOT_DIR, { recursive: true });

const PASS = "QaTestPass!2026";
const MGR_EMAIL = "qa-manager@cube.test";
const TECH_EMAIL = "qa-tech@cube.test";
const CLIENT_EMAIL = "qa-client@cube.test";
const DUMMY_PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

async function loginAs(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/");
  await expect(page.getByText("Water management")).toBeVisible();
}

test("Full E2E Water Testing Workflow across Manager, Technician, Client + Responsive Viewports", async ({ browser }) => {
  const mgrCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const techCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const clientCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });

  const mgr = await mgrCtx.newPage();
  const tech = await techCtx.newPage();
  const client = await clientCtx.newPage();

  try {
    // 01-06. Manager Login -> Water Testing -> Configure & Activate Plan v1 (Core + all 3 optional OECD)
    await loginAs(mgr, MGR_EMAIL);
    await mgr.screenshot({ path: path.join(SHOT_DIR, "01_manager_dashboard.png"), fullPage: true });
    await mgr.getByRole("button", { name: "Water testing" }).click();
    await expect(mgr.getByText("Activate TATA Pilot Testing Plan")).toBeVisible();
    await mgr.getByRole("button", { name: "Configure & Activate Plan" }).click();

    await mgr.locator('input[type="date"]').fill("2026-12-01");
    const checks = mgr.locator('dialog input[type="checkbox"]');
    const count = await checks.count();
    for (let i = 0; i < count; i++) {
      await checks.nth(i).check();
    }
    await mgr.screenshot({ path: path.join(SHOT_DIR, "02_plan_configuration.png") });
    await mgr.getByRole("button", { name: "Confirm & Activate Plan" }).click();
    await expect(mgr.getByRole("button", { name: "Plan v1", exact: true })).toBeVisible();

    // 07. Verify dashboard cards & 6-month schedule + dynamic filters (BUG-007)
    await expect(mgr.locator(".metrics")).toBeVisible();
    await mgr.getByRole("button", { name: /6-Month Schedule/ }).click();
    await mgr.screenshot({ path: path.join(SHOT_DIR, "03_six_month_schedule.png"), fullPage: true });

    await mgr.getByLabel("Filter by month").selectOption("2");
    await mgr.getByLabel("Filter by panel").selectOption("oecd_471");
    await expect(mgr.locator(".metrics .metric b").first()).toHaveText("1");
    await mgr.getByRole("button", { name: "Clear" }).click();

    // 08-11. Technician Login (mobile viewport 390x844) -> Water testing -> Collect sample with 2 panels
    await loginAs(tech, TECH_EMAIL);
    await tech.screenshot({ path: path.join(SHOT_DIR, "04_technician_dashboard_mobile.png"), fullPage: true });
    await tech.getByLabel("Open menu").click();
    await tech.getByRole("button", { name: "Water testing" }).click();
    await tech.getByRole("button", { name: /Collect \/ Log Sample/ }).click();

    await tech.locator("dialog label", { hasText: "Sample ID" }).locator("input").fill("QA-CUBE-001");
    await tech.locator("dialog label", { hasText: "Sampling Point" }).locator("input").fill("Treated Water Outlet");
    await tech.locator("dialog label", { hasText: "Collection Date" }).locator("input").fill("2026-12-21");
    await tech.locator("dialog label", { hasText: "Collection Time" }).locator("input").fill("09:30");
    await tech.locator("dialog label.check", { hasText: "Chemical" }).locator("input").check();
    await tech.locator("dialog label", { hasText: "Collection Notes" }).locator("textarea").fill("CONFIDENTIAL QA TECH NOTE");
    await tech.screenshot({ path: path.join(SHOT_DIR, "05_sample_collection_form.png") });
    await tech.getByRole("button", { name: "Save Sample Draft" }).click();

    // Verify sample created and open it
    await expect(tech.getByText("QA-CUBE-001")).toBeVisible();
    await tech.getByText("QA-CUBE-001").click();
    await tech.locator("dialog section", { hasText: "Physical / Core Parameters" }).getByRole("button", { name: /Enter Results/ }).click();

    // 12-13. Enter invalid values (BUG-002/003/004) & verify inline validation messages
    await tech.locator("dialog .card", { hasText: "pH" }).getByPlaceholder(/7\.2/).fill("72");
    await tech.locator("dialog .card", { hasText: "Turbidity" }).getByPlaceholder(/1\.8/).fill("-2.5");
    await tech.locator("dialog .card", { hasText: "TSS" }).getByPlaceholder(/4/).fill("-8");
    await tech.getByRole("button", { name: "Submit for Review" }).click();
    await expect(tech.getByText("pH must be between 0 and 14.")).toBeVisible();
    await expect(tech.getByText("Turbidity cannot be negative.")).toBeVisible();
    await expect(tech.getByText("TSS cannot be negative.")).toBeVisible();
    await tech.screenshot({ path: path.join(SHOT_DIR, "06_parameter_validation_errors.png") });

    // 14-18. Enter valid synthetic readings + upload PDF + Save Draft + Reload + Submit
    await tech.locator("dialog .card", { hasText: "Colour" }).locator("input").first().fill("Colourless");
    await tech.locator("dialog .card", { hasText: "Odour" }).locator("input").first().fill("No noticeable odour");
    await tech.locator("dialog .card", { hasText: "pH" }).getByPlaceholder(/7\.2/).fill("7.2");
    await tech.locator("dialog .card", { hasText: "Turbidity" }).getByPlaceholder(/1\.8/).fill("2.5");
    await tech.locator("dialog .card", { hasText: "TSS" }).getByPlaceholder(/4/).fill("8");
    await tech.locator('dialog input[type="file"]').setInputFiles({
      name: "QA-LAB-REPORT.pdf",
      mimeType: "application/pdf",
      buffer: DUMMY_PDF,
    });
    await tech.screenshot({ path: path.join(SHOT_DIR, "07_lab_report_upload.png") });
    await tech.getByRole("button", { name: "Save Draft" }).click();
    await expect(tech.getByText("Draft saved.")).toBeVisible();

    await tech.reload();
    await tech.getByLabel("Open menu").click();
    await tech.getByRole("button", { name: "Water testing" }).click();
    await expect(tech.getByText("QA-CUBE-001")).toBeVisible();
    await tech.getByText("QA-CUBE-001").click();
    await tech.locator("dialog section", { hasText: "Physical / Core Parameters" }).getByRole("button", { name: /Enter Results/ }).click();
    await tech.getByRole("button", { name: "Submit for Review" }).click();
    await expect(tech.getByText("Panel submitted for manager review.")).toBeVisible();

    // 19-21. Manager opens submitted report & returns with correction reason
    await mgr.getByRole("button", { name: /Samples & Results/ }).click();
    await mgr.getByText("QA-CUBE-001").click();
    await mgr.screenshot({ path: path.join(SHOT_DIR, "08_submitted_report_manager.png") });
    await mgr.locator("dialog section", { hasText: "Physical / Core Parameters" }).getByRole("button", { name: "Return" }).click();
    await mgr.locator("dialog textarea").fill("Verify the pH reading against the lab report.");
    await mgr.getByRole("button", { name: "Return Submission" }).click();

    // 22-25. Technician verifies returned reason + revision history -> corrects pH & resubmits
    await tech.reload();
    await tech.getByLabel("Open menu").click();
    await tech.getByRole("button", { name: "Water testing" }).click();
    await tech.getByText("QA-CUBE-001").click();
    await expect(tech.getByText("Verify the pH reading against the lab report.").first()).toBeVisible();
    await expect(tech.getByText("Revision & Review History").first()).toBeVisible();
    await tech.screenshot({ path: path.join(SHOT_DIR, "09_returned_report_and_history.png") });
    await tech.locator("dialog section", { hasText: "Physical / Core Parameters" }).getByRole("button", { name: /Correct & Resubmit/ }).click();
    await tech.locator("dialog .card", { hasText: "pH" }).getByPlaceholder(/7\.2/).fill("7.3");
    await tech.getByRole("button", { name: "Submit for Review" }).click();
    await expect(tech.getByText("Panel submitted for manager review.")).toBeVisible();

    // 26-27. Manager marks corrected Rev 2 as Reviewed
    await mgr.reload();
    await mgr.getByRole("button", { name: "Water testing" }).click();
    await mgr.getByText("QA-CUBE-001").click();
    await expect(mgr.getByText("Rev 2").first()).toBeVisible();
    await mgr.screenshot({ path: path.join(SHOT_DIR, "10_corrected_revision_history.png") });
    await mgr.locator("dialog section", { hasText: "Physical / Core Parameters" }).getByRole("button", { name: "Mark Reviewed" }).click();
    await mgr.locator("dialog textarea").fill("INTERNAL SECRET MANAGER APPROVAL NOTE");
    await mgr.getByRole("button", { name: "Confirm Reviewed" }).click();
    await mgr.getByText("QA-CUBE-001").click();
    await mgr.screenshot({ path: path.join(SHOT_DIR, "11_reviewed_report_manager.png") });

    // 28-31. Client logs in -> sees ONLY Reviewed Physical panel, NO Chemical, NO private notes/reasons (BUG-001)
    await loginAs(client, CLIENT_EMAIL);
    await client.getByRole("button", { name: "Water testing" }).click();
    await expect(client.getByText("QA-CUBE-001")).toBeVisible();
    await client.getByText("QA-CUBE-001").click();
    await expect(client.locator("dialog section", { hasText: "Physical / Core Parameters" })).toBeVisible();
    await expect(client.locator("dialog section", { hasText: "Chemical" })).toHaveCount(0);
    await expect(client.getByText("CONFIDENTIAL QA TECH NOTE")).toHaveCount(0);
    await expect(client.getByText("INTERNAL SECRET MANAGER APPROVAL NOTE")).toHaveCount(0);
    await expect(client.getByText("Verify the pH reading against the lab report.")).toHaveCount(0);
    await client.screenshot({ path: path.join(SHOT_DIR, "12_client_reviewed_only.png") });

    // 32-34. Check authorized CSV export & API privacy directly
    const csvResp = await clientCtx.request.get("http://127.0.0.1:3099/api/testing?export=csv");
    expect(csvResp.status()).toBe(200);
    const csvText = await csvResp.text();
    expect(csvText).toContain("QA-CUBE-001");
    expect(csvText).not.toContain("INTERNAL SECRET");
    expect(csvText).not.toContain("CONFIDENTIAL QA TECH NOTE");
    expect(csvText).not.toContain("chemical");

    // 35. Responsive viewport overflow checks across all 5 requested sizes
    const viewports = [
      { name: "desktop_1920x1080", width: 1920, height: 1080 },
      { name: "laptop_1366x768", width: 1366, height: 768 },
      { name: "tablet_768x1024", width: 768, height: 1024 },
      { name: "android_360x800", width: 360, height: 800 },
      { name: "iphone_390x844", width: 390, height: 844 },
    ];
    for (const vp of viewports) {
      await mgr.setViewportSize({ width: vp.width, height: vp.height });
      await mgr.goto("/");
      await mgr.waitForTimeout(200);
      const menuBtn = mgr.getByLabel("Open menu");
      if (await menuBtn.isVisible()) await menuBtn.click();
      await mgr.getByRole("button", { name: "Water testing" }).click();
      await mgr.waitForTimeout(300);
      const overflow = await mgr.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `Horizontal overflow at ${vp.name}: ${overflow}px`).toBeLessThanOrEqual(4);
      if (vp.name === "android_360x800" || vp.name === "iphone_390x844") {
        await mgr.screenshot({ path: path.join(SHOT_DIR, `13_responsive_${vp.name}.png`), fullPage: true });
      }
    }
  } finally {
    await mgrCtx.close();
    await techCtx.close();
    await clientCtx.close();
  }
});
