import { expect } from "@playwright/test";
import { test } from "./common.steps.js";
import { When, Then } from "./common.steps.js";
import { DocxValidator } from "../helpers/docx-validator.js";
import { HtmlValidator } from "../helpers/html-validator.js";
import { installDownloadInterceptor } from "../helpers/download-interceptor.js";

const docxValidator = new DocxValidator();
const htmlValidator = new HtmlValidator();

let lastDownloadBuffer = null;
let lastDownloadFilename = null;

const CDN_LIBS = {
  docx: "docx",
  pdf: "pdfMake",
  html: null,
};

When("I export as {string}", async ({ page }, format) => {
  // Check if the required CDN library is available
  const requiredLib = CDN_LIBS[format];
  if (requiredLib) {
    const libAvailable = await page.evaluate(
      (lib) => typeof window[lib] !== "undefined",
      requiredLib
    );
    if (!libAvailable) {
      test.skip();
      return;
    }
  }

  // Install blob interceptor before triggering export
  await installDownloadInterceptor(page);

  // Show dropdown and click format button
  await page.evaluate(() => {
    document.getElementById("formatDropdown").classList.remove("hidden");
  });
  await page.locator(`[data-format="${format}"]`).waitFor({ state: "visible" });

  await page.evaluate((fmt) => {
    document.querySelector(`[data-format="${fmt}"]`).click();
  }, format);

  // Wait for the blob capture to appear
  await page.waitForFunction(() => window.__downloadCaptures.length > 0, {
    timeout: 30_000,
  });

  // Read captured download data
  const capture = await page.evaluate(() => {
    return window.__downloadCaptures[window.__downloadCaptures.length - 1];
  });

  lastDownloadFilename = capture.filename;
  lastDownloadBuffer = Buffer.from(capture.data);
});

Then("the downloaded file should have extension {string}", async ({}, extension) => {
  expect(lastDownloadFilename).toBeTruthy();
  expect(lastDownloadFilename.endsWith(extension)).toBe(true);
});

// --- DOCX assertions ---

Then("the DOCX should have a valid internal structure", async ({}) => {
  const result = await docxValidator.verifyStructure(lastDownloadBuffer);
  expect(result.valid).toBe(true);
});

Then("the DOCX text content should contain {string}", async ({}, expectedText) => {
  const text = await docxValidator.toText(lastDownloadBuffer);
  expect(text).toContain(expectedText);
});

Then("the DOCX should contain numbered paragraphs", async ({}) => {
  const { doc } = await docxValidator.parse(lastDownloadBuffer);
  const paragraphs = docxValidator.getParagraphs(doc);
  const numbered = paragraphs.filter((p) => docxValidator.hasNumbering(p));
  expect(numbered.length).toBeGreaterThan(0);
});

Then("the DOCX numbering should declare a list starting at {int}", async ({}, expectedStart) => {
  const { numbering } = await docxValidator.parse(lastDownloadBuffer);
  const starts = docxValidator.getNumberingStarts(numbering);
  const matched = starts.some((entry) =>
    entry.levels.some((lvl) => String(lvl.start) === String(expectedStart))
  );
  expect(matched).toBe(true);
});

Then("the DOCX numbering should declare a second level", async ({}) => {
  const { numbering } = await docxValidator.parse(lastDownloadBuffer);
  const starts = docxValidator.getNumberingStarts(numbering);
  const hasLevel1 = starts.some((entry) => entry.levels.some((lvl) => lvl.ilvl === "1"));
  expect(hasLevel1).toBe(true);
});

Then(
  "the DOCX should contain {int} list paragraphs at level {int}",
  async ({}, expectedCount, level) => {
    const { doc } = await docxValidator.parse(lastDownloadBuffer);
    const paragraphs = docxValidator.getParagraphs(doc);
    const atLevel = paragraphs.filter(
      (p) =>
        docxValidator.hasNumbering(p) &&
        String(docxValidator.getNumberingInfo(p).level) === String(level)
    );
    expect(atLevel.length).toBe(expectedCount);
  }
);

Then("the DOCX HTML should contain a {string} tag", async ({}, tag) => {
  const { html } = await docxValidator.toHtml(lastDownloadBuffer);
  expect(html).toContain(`<${tag}`);
});

// --- HTML assertions ---

Then("the HTML should contain a complete document structure", async ({}) => {
  const html = lastDownloadBuffer.toString("utf-8");
  expect(html).toContain("<!DOCTYPE html>");
  expect(html).toContain("<html");
  expect(html).toContain("<head");
  expect(html).toContain("<body");
});

Then("the HTML should contain a {string} tag with text {string}", async ({}, tag, text) => {
  const $ = htmlValidator.parseBuffer(lastDownloadBuffer);
  const el = $(tag).filter((_, el) => $(el).text().includes(text));
  expect(el.length).toBeGreaterThan(0);
});

Then("the HTML should contain a {string} tag", async ({}, tag) => {
  const $ = htmlValidator.parseBuffer(lastDownloadBuffer);
  expect($(tag).length).toBeGreaterThan(0);
});

Then("the HTML should contain an {string} tag", async ({}, tag) => {
  const $ = htmlValidator.parseBuffer(lastDownloadBuffer);
  expect($(tag).length).toBeGreaterThan(0);
});

Then("the HTML should contain {int} {string} elements", async ({}, count, selector) => {
  const $ = htmlValidator.parseBuffer(lastDownloadBuffer);
  expect($(selector).length).toBe(count);
});

Then("the DOCX table header row should be bold", async ({}) => {
  const { doc } = await docxValidator.parse(lastDownloadBuffer);
  const tables = docxValidator.getTables(doc);
  expect(tables.length).toBeGreaterThan(0);
  const rows = tables[0]["w:tr"] || [];
  expect(rows.length).toBeGreaterThan(0);
  const headerCells = rows[0]["w:tc"] || [];
  for (const cell of headerCells) {
    expect(docxValidator.isCellBold(cell)).toBe(true);
  }
});

Then("the DOCX table columns should have proportional widths", async ({}) => {
  const { doc } = await docxValidator.parse(lastDownloadBuffer);
  const tables = docxValidator.getTables(doc);
  expect(tables.length).toBeGreaterThan(0);
  const widths = docxValidator.getTableColumnWidths(tables[0]);
  expect(widths.length).toBeGreaterThan(1);
  const allEqual = widths.every((w) => w === widths[0]);
  expect(allEqual).toBe(false);
});

Then("the DOCX should contain an image with correct aspect ratio", async ({}) => {
  const { doc, zip } = await docxValidator.parse(lastDownloadBuffer);
  const extents = docxValidator.getImageExtents(doc);
  expect(extents.length).toBeGreaterThan(0);

  const { cx, cy } = extents[0];
  const docxRatio = cy / cx;

  const mediaFiles = Object.keys(zip.files).filter(
    (f) => f.startsWith("word/media/") && !zip.files[f].dir
  );
  expect(mediaFiles.length).toBeGreaterThan(0);

  const pngBuffer = await zip.file(mediaFiles[0]).async("nodebuffer");
  expect(pngBuffer.length).toBeGreaterThanOrEqual(24);
  const pngWidth = pngBuffer.readUInt32BE(16);
  const pngHeight = pngBuffer.readUInt32BE(20);
  const pngRatio = pngHeight / pngWidth;

  expect(Math.abs(docxRatio - pngRatio)).toBeLessThan(0.02);
});

// --- Export scope selection ---

When("I open the export dropdown", async ({ page }) => {
  await page.locator("#generateBtn").click();
  await page.locator("#formatDropdown").waitFor({ state: "visible" });
});

Then("the export scope selector should be visible", async ({ page }) => {
  await expect(page.locator("#exportScopeSection")).toBeVisible();
});

Then("the export scope selector should not be visible", async ({ page }) => {
  await expect(page.locator("#exportScopeSection")).toBeHidden();
});

Then("the export scope {string} should be selected by default", async ({ page }, scope) => {
  await expect(page.locator(`input[name="exportScope"][value="${scope}"]`)).toBeChecked();
});

When("I choose the export scope {string}", async ({ page }, scope) => {
  await page.locator(`input[name="exportScope"][value="${scope}"]`).check();
});

Then(
  "the export scope {string} sublabel should contain {string}",
  async ({ page }, scope, text) => {
    const label = page.locator(`input[name="exportScope"][value="${scope}"]`).locator("..");
    await expect(label).toContainText(text);
  }
);

Then("the DOCX text content should not contain {string}", async ({}, expectedText) => {
  const text = await docxValidator.toText(lastDownloadBuffer);
  expect(text).not.toContain(expectedText);
});
