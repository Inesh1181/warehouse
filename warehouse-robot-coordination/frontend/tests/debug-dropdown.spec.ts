import { test, expect } from "@playwright/test";

test("debug: robot count select dropdown on mobile", async ({ page }) => {
  await page.goto("/coordination-engine");
  await page.waitForLoadState("networkidle");

  const robotCountSelect = page.locator(".ant-select").nth(1);
  await expect(robotCountSelect).toBeVisible();

  console.log("Before click - select visible:", await robotCountSelect.isVisible());

  await robotCountSelect.click();
  console.log("After click");

  // Wait a bit for dropdown to open
  await page.waitForTimeout(1000);

  // Check if dropdown container exists
  const dropdown = page.locator(".ant-select-dropdown");
  const dropdownCount = await dropdown.count();
  console.log("Dropdown count:", dropdownCount);

  if (dropdownCount > 0) {
    const d = dropdown.first();
    console.log("Dropdown visible:", await d.isVisible());
    const box = await d.boundingBox();
    console.log("Dropdown box:", JSON.stringify(box));
    const styles = await d.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity };
    });
    console.log("Dropdown styles:", JSON.stringify(styles));
  }

  // Check all option contents
  const options = page.locator(".ant-select-item-option-content");
  const optionCount = await options.count();
  console.log("Option count:", optionCount);

  for (let i = 0; i < optionCount; i++) {
    const opt = options.nth(i);
    const text = await opt.textContent();
    const visible = await opt.isVisible();
    const box = await opt.boundingBox();
    const styles = await opt.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return { display: cs.display, visibility: cs.visibility, opacity: cs.opacity, width: cs.width, height: cs.height };
    });
    console.log(`Option[${i}] text="${text}" visible=${visible} box=${JSON.stringify(box)} styles=${JSON.stringify(styles)}`);
  }

  // Check select-open class on the select
  const selectClasses = await robotCountSelect.evaluate((el) => el.className);
  console.log("Select classes:", selectClasses);
});
