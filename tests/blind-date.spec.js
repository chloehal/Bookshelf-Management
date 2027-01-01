import { test, expect } from "@playwright/test";
import { fixture } from "./fixtures.js";

async function setup(page, change = () => {}) {
  const data = structuredClone(fixture),
    writes = [];
  data.loans = [];
  change(data);
  await page.route("**/api/**", (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      name = url.pathname.split("/").pop();
    if (req.method() !== "GET") {
      const body = req.postDataJSON();
      writes.push({ name, body });
      const book = data.books.find((b) => b.id === body.book_id);
      data.current.push({
        ...book,
        id: 50,
        book_id: book.id,
        current_page: 0,
        started_at: "2027-01-02",
      });
      return route.fulfill({ json: { success: true } });
    }
    const json = {
      "books.php": data.books,
      "loans.php": data.loans,
      "challenge.php": null,
      "plan.php": data.plan,
    };
    return route.fulfill({
      json:
        name in json
          ? json[name]
          : url.searchParams.get("action") === "heatmap"
            ? data.log
            : data.current,
    });
  });
  await page.goto("/#/quiz");
  return { data, writes };
}
const main = (page) => page.locator("main");

test("déballer, remballer une seule fois, puis commencer la lecture", async ({
  page,
}) => {
  const { writes } = await setup(page);
  await expect(page.getByRole("button", { name: /Une parenthèse/ })).toBeDisabled();
  await page.getByRole("button", { name: /Surprends-moi/ }).click();
  const parcels = page.getByRole("button", { name: /Déballer le paquet/ });
  await expect(parcels).toHaveCount(2);
  for (const title of ["La Vie devant soi", "Les Villes invisibles"])
    await expect(main(page).getByText(title)).toHaveCount(0);

  await parcels.first().click();
  const heading = main(page).getByRole("heading", { level: 2 });
  await expect(heading).toBeFocused();
  const first = await heading.textContent();
  await page.getByRole("button", { name: "Le remballer" }).click();
  await expect(parcels).toHaveCount(1);
  await parcels.click();
  await expect(heading).not.toHaveText(first);
  await expect(page.getByRole("button", { name: "Le remballer" })).toHaveCount(
    0,
  );
  const second = await heading.textContent();
  await page.getByRole("button", { name: "Commencer la lecture" }).click();
  await expect(page).toHaveURL(/#\/reading$/);
  await expect(main(page).getByRole("heading", { name: second })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0].body.action).toBe("start");
});

test("une pile vide l’explique", async ({ page }) => {
  await setup(page, (data) => data.books.forEach((b) => (b.is_read = true)));
  await expect(page.getByText("Ta pile à lire est vide.")).toBeVisible();
});

for (const width of [320, 1280]) {
  test(`les paquets tiennent dans l’écran à ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await setup(page);
    const fits = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await page.getByRole("button", { name: /Surprends-moi/ }).click();
    expect(await fits()).toBe(true);
    await page.getByRole("button", { name: "Déballer le paquet 1" }).click();
    await expect(
      page.getByRole("button", { name: "Commencer la lecture" }),
    ).toBeVisible();
    await page.waitForTimeout(1300);
    expect(await fits()).toBe(true);
  });
}
