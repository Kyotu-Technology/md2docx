import { expect } from "@playwright/test";
import { When, Then } from "./common.steps.js";

When("the preview renders", async ({ page }) => {
  await expect(page.locator("#preview")).not.toBeEmpty({ timeout: 5000 });
});

When("the preview fully renders", async ({ page }) => {
  await expect(page.locator("#preview")).not.toBeEmpty({ timeout: 5000 });
});

// --- Element presence ---

Then("the preview should contain a {string} element", async ({ page }, tag) => {
  const el = page.locator(`#preview ${tag}`).first();
  await expect(el).toBeVisible();
});

Then("the preview should contain an {string} element", async ({ page }, tag) => {
  const el = page.locator(`#preview ${tag}`).first();
  await expect(el).toBeVisible();
});

// --- Element with text ---

Then(
  "the preview should contain an {string} with text {string}",
  async ({ page }, tag, expectedText) => {
    const el = page.locator(`#preview ${tag}`).filter({ hasText: expectedText }).first();
    await expect(el).toBeVisible();
  }
);

Then("the preview should contain text {string}", async ({ page }, expectedText) => {
  const preview = page.locator("#preview");
  await expect(preview).toContainText(expectedText);
});

// --- Child count ---

Then(
  "the {string} should have {int} {string} children",
  async ({ page }, parentTag, count, childTag) => {
    const children = page.locator(`#preview ${parentTag}:not(.checklist) ${childTag}`);
    await expect(children).toHaveCount(count);
  }
);

Then(
  "the {string} should have a {string} attribute equal to {string}",
  async ({ page }, tag, attr, expected) => {
    const el = page.locator(`#preview ${tag}:not(.checklist)`).first();
    await expect(el).toHaveAttribute(attr, expected);
  }
);

Then("the preview should contain {int} {string} elements", async ({ page }, count, tag) => {
  const els = page.locator(`#preview ${tag}:not(.checklist)`);
  await expect(els).toHaveCount(count);
});

Then(
  "the first {string} should have a {string} attribute equal to {string}",
  async ({ page }, tag, attr, expected) => {
    const el = page.locator(`#preview ${tag}:not(.checklist)`).nth(0);
    await expect(el).toHaveAttribute(attr, expected);
  }
);

Then(
  "the second {string} should have a {string} attribute equal to {string}",
  async ({ page }, tag, attr, expected) => {
    const el = page.locator(`#preview ${tag}:not(.checklist)`).nth(1);
    await expect(el).toHaveAttribute(attr, expected);
  }
);

Then(
  "the second {string} should have {int} {string} children",
  async ({ page }, parentTag, count, childTag) => {
    const parent = page.locator(`#preview ${parentTag}:not(.checklist)`).nth(1);
    const children = parent.locator(`> ${childTag}`);
    await expect(children).toHaveCount(count);
  }
);

Then(
  "the top-level {string} should have {int} direct {string} children",
  async ({ page }, parentTag, count, childTag) => {
    const children = page.locator(`#preview > ${parentTag} > ${childTag}`);
    await expect(children).toHaveCount(count);
  }
);

Then(
  "the first top-level {string} should contain a nested {string} with {int} {string} children",
  async ({ page }, outerLi, nestedTag, count, innerLi) => {
    const nested = page.locator(
      `#preview > ol > ${outerLi}:first-child > ${nestedTag} > ${innerLi}`
    );
    await expect(nested).toHaveCount(count);
  }
);

Then(
  "the first top-level {string} of the {string} should contain a nested {string} with {int} {string} children",
  async ({ page }, outerLi, listTag, nestedTag, count, innerLi) => {
    const nested = page.locator(
      `#preview > ${listTag} > ${outerLi}:first-child > ${nestedTag} > ${innerLi}`
    );
    await expect(nested).toHaveCount(count);
  }
);

// --- List style ---

Then("the {string} list-style-type should be {string}", async ({ page }, tag, expectedStyle) => {
  const listEl = page.locator(`#preview ${tag}:not(.checklist)`).first();
  const listStyle = await listEl.evaluate((el) => {
    return window.getComputedStyle(el).listStyleType;
  });
  expect(listStyle).toBe(expectedStyle);
});

Then(
  "the nested {string} list-style-type should be {string}",
  async ({ page }, tag, expectedStyle) => {
    const listEl = page.locator(`#preview ${tag} ${tag}`).first();
    const listStyle = await listEl.evaluate((el) => window.getComputedStyle(el).listStyleType);
    expect(listStyle).toBe(expectedStyle);
  }
);

// --- Checklist ---

Then("the preview should contain a checklist with {int} items", async ({ page }, count) => {
  const items = page.locator("#preview .checklist > li");
  await expect(items).toHaveCount(count);
});

Then("the first checklist item should show a checked checkbox", async ({ page }) => {
  const firstItem = page.locator("#preview .checklist > li").first();
  const text = await firstItem.textContent();
  expect(text).toContain("\u2611"); // ☑
});

Then("the second checklist item should show an unchecked checkbox", async ({ page }) => {
  const secondItem = page.locator("#preview .checklist > li").nth(1);
  const text = await secondItem.textContent();
  expect(text).toContain("\u2610"); // ☐
});

// --- Element content ---

Then("the {string} element should contain text {string}", async ({ page }, tag, expectedText) => {
  const el = page.locator(`#preview ${tag}`).filter({ hasText: expectedText }).first();
  await expect(el).toBeVisible();
});

Then(
  "the {string} element should contain a {string} element",
  async ({ page }, parentTag, childTag) => {
    const child = page.locator(`#preview ${parentTag} ${childTag}`).first();
    await expect(child).toBeVisible();
  }
);

// --- Negative element assertions ---

Then("the preview paragraph should not contain a {string} element", async ({ page }, tag) => {
  const count = await page.locator(`#preview p ${tag}`).count();
  expect(count).toBe(0);
});

Then("the preview paragraph should not contain an {string} element", async ({ page }, tag) => {
  const count = await page.locator(`#preview p ${tag}`).count();
  expect(count).toBe(0);
});

Then("the preview should not contain a {string} element", async ({ page }, selector) => {
  const count = await page.locator(`#preview ${selector}`).count();
  expect(count).toBe(0);
});

When("the title page toggle is turned off", async ({ page }) => {
  await page.click("#settingsBtn");
  await page.click("#toggleTitlePage");
});

// --- Table ---

Then("the first row should contain {string} cells", async ({ page }, cellTag) => {
  const cells = page.locator(`#preview table tr:first-child ${cellTag}`);
  const count = await cells.count();
  expect(count).toBeGreaterThan(0);
});

Then("the table should have {int} columns", async ({ page }, expectedCols) => {
  const cells = page.locator("#preview table tr:first-child th, #preview table tr:first-child td");
  await expect(cells).toHaveCount(expectedCols);
});

Then("row {int} should have {int} cells", async ({ page }, rowNum, expectedCells) => {
  const cells = page.locator(
    `#preview table tr:nth-child(${rowNum}) td, #preview table tr:nth-child(${rowNum}) th`
  );
  await expect(cells).toHaveCount(expectedCells);
});

Then("the preview should contain a link with href {string}", async ({ page }, href) => {
  const link = page.locator(`#preview a[href="${href}"]`);
  await expect(link).toHaveCount(1);
});

When("I click the preview link with href {string}", async ({ page }, href) => {
  await page.locator(`#preview a[href="${href}"]`).click();
  await page.waitForTimeout(200);
});
