import { expect, test } from "@playwright/test";

test("signed-out visitor sees sign-in only after session check", async ({ page }) => {
  await page.route("**/api/session", async (route) => {
    await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Sign in required." }) });
  });
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("valid session redirects the sign-in page to its school dashboard", async ({ page }) => {
  await page.route("**/api/session", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ tenantSlug: "demo-academy" }) });
  });
  await page.route("**/api/school/v1/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: {} }) });
  });
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/s\/demo-academy\/dashboard/);
});

test("tenant sign-in route also checks session before showing credentials", async ({ page }) => {
  await page.route("**/api/session", async (route) => {
    await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Sign in required." }) });
  });
  await page.route("**/v1/public/institutions**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ slug: "demo-academy", name: "Demo Academy", code: "DA-001", town: "Yaounde", region: "Centre" }] }) });
  });
  await page.goto("/s/demo-academy/sign-in");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("institution finder opens from the sign-in page", async ({ page }) => {
  await page.route("**/api/session", async (route) => {
    await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Sign in required." }) });
  });
  await page.route("**/v1/public/institutions**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: [{ slug: "demo-academy", name: "Demo Academy", code: "DA-001", town: "Yaounde", region: "Centre" }], pagination: { totalPages: 1 } }) });
  });
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Find my institution" }).click();
  await expect(page.getByRole("heading", { name: "Find my institution" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Demo Academy/ })).toBeVisible();
});

test("session service errors keep the visitor on a retryable status page", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/session", async (route) => {
    calls += 1;
    await route.fulfill({ status: calls === 1 ? 503 : 401, contentType: "application/json", body: JSON.stringify({ message: "Try again." }) });
  });
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "We couldn’t check your session." })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});
