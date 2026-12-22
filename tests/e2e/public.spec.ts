import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const path of ["/", "/login", "/register", "/forgot-password", "/offline-practice", "/privacy", "/terms"]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`${path} (${scheme}): renders, no horizontal scroll, no WCAG A/AA violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const a11y = await new AxeBuilder({ page: page as never }) /* axe bundles its own playwright-core types */.withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(a11y.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("signed-out visitors cannot open student or admin pages", async ({ page }) => {
  for (const path of ["/app", "/app/practice", "/app/mock", "/app/bank", "/app/progress", "/app/profile", "/update-password", "/admin", "/admin/team", "/admin/students", "/admin/system", "/app/plan", "/app/settings", "/app/challenge", "/app/sheet", "/admin/quality", "/admin/export"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
});

test("password-reset landing rejects a missing code", async ({ page }) => {
  await page.goto("/auth/confirm");
  await expect(page).toHaveURL(/\/login\?error=link/);
});

test("security headers are sent", async ({ request }) => {
  const h = (await request.get("/")).headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
});

test("offline pack can be practised and the answer is queued", async ({ page, context }) => {
  await page.goto("/offline-practice");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect(page.getByText("এই ডিভাইসে কোনো প্যাক নেই")).toBeVisible();
  await page.evaluate(() => new Promise<void>((res, rej) => {
    const r = indexedDB.open("trivuz-offline", 1);
    r.onsuccess = () => {
      const t = r.result.transaction("packs", "readwrite");
      t.objectStore("packs").put({ chapter_id: "c1", name: "পরীক্ষামূলক", number: 1, subject: "টেস্ট", owner: "u1", saved_at: new Date().toISOString(),
        questions: [{ id: "q1", stem: "পানির সংকেত কোনটি?", correct: 1, explanation: "ব্যাখ্যা", options: [{ label: 1, text: "$H_2O$" }, { label: 2, text: "$CO_2$" }] }] });
      t.oncomplete = () => res(); t.onerror = () => rej(t.error);
    };
  }));
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: /পরীক্ষামূলক/ }).click();
  await page.getByRole("button", { name: /খ\./ }).click();
  await expect(page.getByText("ভুল। সঠিক উত্তর: ক")).toBeVisible();
  const queued = await page.evaluate(() => new Promise<number>((res) => {
    const r = indexedDB.open("trivuz-offline", 1);
    r.onsuccess = () => { const g = r.result.transaction("queue").objectStore("queue").count(); g.onsuccess = () => res(g.result); };
  }));
  expect(queued).toBe(1);
});
