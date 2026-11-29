import { test, expect } from "@playwright/test";
test.skip(
  process.env.SC27_E2E !== "1",
  "Run with tests/sc27.playwright.config.ts",
);

test.beforeEach(async ({ request }) => {
  await request.post("http://localhost:4051/test/reset");
});

test("public previews show the timing, hide commercial details, and collect only interest", async ({
  page,
  request,
}) => {
  await page.goto("/hovedside/studentconnect2027");
  await expect(
    page.getByRole("heading", { name: "Student Connect 2027", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Mid or late October 2027", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Career marathon" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Case pitch" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("up to ten companies");
  await expect(page.locator("body")).not.toContainText("Companies choose one track");
  await expect(page.locator("body")).not.toContainText("18 500");
  await expect(page.locator("body")).not.toContainText("55 000");
  await page.goto("/hovedside/events");
  await expect(
    page.getByRole("heading", { name: "Student Connect 2027" }),
  ).toBeVisible();
  await page.goto("/event-register/student-connect-2027");
  await expect(
    page.getByText("Registration opens later", { exact: true }),
  ).toBeVisible();
  for (const text of ["Company packages", "First timer", "Essential Pack", "Platinum", "18 500", "27 500", "55 000", "Sponsor pizza", "Career marathon"]) {
    await expect(page.locator("body")).not.toContainText(text);
  }
  await expect(page.locator("body")).not.toContainText("Popcorn");
  await expect(page.locator("body")).not.toContainText("floor plan");
  await page
    .getByRole("textbox", { name: "Company name", exact: true })
    .fill("Example Company");
  await page
    .getByRole("textbox", { name: "E-mail", exact: true })
    .fill("contact@example.test");
  await page.getByRole("checkbox", { name: /I agree to be contacted/ }).check();
  await page.getByRole("button", { name: "Notify me" }).click();
  await expect(page.getByRole("status")).toContainText("We will contact you");
  const result = await request.post(
    "/api/event-register/campaigns/student-connect-2027/applications",
    { multipart: { companyName: "Cannot register yet" } },
  );
  expect(result.status()).toBe(400);
  expect(await result.json()).toMatchObject({
    ok: false,
    error: "This registration is not available.",
  });
  const state = await (
    await request.get("http://localhost:4051/test/state")
  ).json();
  expect(state.student_connect_2027_interest).toHaveLength(1);
  expect(state.event_registration_applications).toHaveLength(0);
  expect(state.event_tickets).toHaveLength(0);
  const ticket = await request.post(
    `/api/events/${state.events[0].id}/public-register`,
    { data: { createAccount: true } },
  );
  expect(ticket.status()).toBe(403);
});

test("mobile preview reflows and interest form supports keyboard navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/event-register/student-connect-2027");
  await expect(
    page.getByRole("heading", { name: "Get contacted when registration opens" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("textbox", { name: "Company name", exact: true })
    .focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("textbox", { name: "E-mail", exact: true }),
  ).toBeFocused();
  await page.screenshot({
    path: "test-results/student-connect-2027-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/hovedside/studentconnect2027");
  await page.screenshot({
    path: "test-results/student-connect-2027-main-desktop.png",
    fullPage: true,
  });
});

test("prepared registration supports bundled pitches, exclusive sponsorship and package-specific extras", async ({
  page,
  request,
}) => {
  await request.post("http://localhost:4051/test/open-sc27");
  await page.goto("/event-register/student-connect-2027");
  await page.getByLabel("First name").fill("Ola");
  await page.getByLabel("Last name").fill("Nordmann");
  await page.getByLabel("E-mail", { exact: true }).fill("ola@example.test");
  await page.getByLabel("Phone number").fill("12345678");
  const next = () =>
    page.getByRole("button", { name: "Next", exact: true }).click();
  await next();
  await page.getByLabel("Company name").fill("Test AS");
  await page.getByLabel("MVA-ID").fill("123456789");
  await page.getByLabel("Country / Region").fill("Norway");
  await page.getByLabel("Address", { exact: true }).fill("Testveien 1");
  await page.getByLabel("City").fill("Oslo");
  await page.getByLabel("Zip / Postal code").fill("0154");
  await next();
  await page.getByLabel("Invoice e-mail").fill("invoice@example.test");
  await next();
  await page.getByLabel("IT / Computer engineer").check();
  await next();
  await page.getByRole("button", { name: /^Essential Pack/ }).click();
  await next();
  await page
    .getByLabel("Career marathon (3 minutes)")
    .selectOption("it-technology");
  await page.getByLabel("Apply for a case pitch").check();
  await page
    .getByLabel("Project title")
    .fill("An exciting engineering project");
  await page
    .getByLabel("Describe the project")
    .fill(
      "Our team will explain an engineering challenge, the work involved and what we learned.",
    );
  await page
    .getByLabel("Extra One extra metre of stand width", { exact: true })
    .fill("1");
  await page
    .getByLabel("Extra Staff with hot lunch, coffee, tea and water", {
      exact: true,
    })
    .fill("1");
  await page
    .getByLabel("Extra Pizza sponsorship — NOK 5,000", { exact: true })
    .fill("1");
  await page
    .getByLabel("Extra Pizza sponsorship — NOK 10,000", { exact: true })
    .fill("1");
  await expect(
    page.getByLabel("Extra Pizza sponsorship — NOK 5,000", { exact: true }),
  ).toHaveValue("0");
  await expect(
    page.getByText(/Additional pitch fee if approved:.*1\s?000/),
  ).toBeVisible();
  await next();
  let submitted = "";
  await page.route(
    "**/api/event-register/campaigns/student-connect-2027/applications",
    async (route) => {
      submitted = route.request().postData() ?? "";
      await route.fulfill({ json: { ok: true, id: "fixture-application" } });
    },
  );
  await page
    .getByRole("button", { name: "Send application", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Thanks, your application is in." }),
  ).toBeVisible();
  expect(submitted).toContain("marathonTrack");
  expect(submitted).toContain("it-technology");
  expect(submitted).toContain("caseDescription");
  expect(submitted).toContain("pendingTotalOre");
  expect(submitted).not.toContain("requestedStandId");
});
