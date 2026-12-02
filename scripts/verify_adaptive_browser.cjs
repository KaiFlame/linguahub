const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { join } = require("node:path");

const env = process.env;
const folder = env.ADAPTIVE_SCREENSHOTS;
const origin = new URL(env.ADAPTIVE_UI);
assert.equal(origin.hostname, "127.0.0.1");
origin.searchParams.set("demonstracao", "1");

async function run() {
  const { chromium } = require(env.LINGUAHUB_PLAYWRIGHT_DIR || "playwright");
  const browser = await chromium.launch({
    executablePath: env.LINGUAHUB_BROWSER_PATH,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1024 },
    });
    await mkdir(folder, { recursive: true });
    await page.goto(origin.toString());
    await page.getByLabel("E-mail", { exact: true }).fill(env.ADAPTIVE_EMAIL);
    await page.getByLabel("Senha", { exact: true }).fill(env.ADAPTIVE_PASSWORD);
    await page
      .locator("form")
      .getByRole("button", { name: "Entrar", exact: true })
      .click();
    const trigger = page.getByRole("button", { name: "Abrir meu plano" });
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "Meu plano de aprendizagem",
    });
    await dialog
      .getByRole("heading", { name: "Uso de mit com dativo" })
      .waitFor();
    await page.screenshot({ path: join(folder, "plano-1440.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByRole("button", { name: "Preparar revisão" }).click();
    await dialog.getByRole("heading", { name: "Revisão focada" }).waitFor();
    await dialog.getByRole("button", { name: "Fazer exercício" }).click();
    await dialog.getByRole("radio", { name: "dem", exact: true }).check();
    const attempt = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/adaptive/de/attempts" &&
        response.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Conferir resposta" }).click();
    assert.equal((await attempt).status(), 201);
    await dialog
      .getByRole("status")
      .filter({ hasText: "Resposta correta" })
      .waitFor();
    assert.ok(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth + 1,
      ),
    );
    await page.screenshot({ path: join(folder, "exercicio-390.png") });
    await page.setViewportSize({ width: 320, height: 780 });
    await dialog.getByRole("button", { name: "Perfil e trilha" }).click();
    const memory = dialog
      .locator("summary")
      .filter({ hasText: "Uso de mit com dativo" });
    await memory.focus();
    await page.keyboard.press("Enter");
    await dialog
      .getByText("2 erro(s), 1 acerto(s)", { exact: false })
      .waitFor();
    assert.ok(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth + 1,
      ),
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await memory.scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(folder, "perfil-390.png") });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(
      await trigger.evaluate((button) => button === document.activeElement),
    );
    console.log(
      "OK: plano, exercício, perfil, teclado e larguras 1440/390/320 no Chromium.",
    );
  } finally {
    await browser.close();
  }
}

run().catch((failure) => {
  let message = String(failure.stack || failure);
  for (const value of [env.ADAPTIVE_EMAIL, env.ADAPTIVE_PASSWORD]) {
    if (value) message = message.replaceAll(value, "[omitido]");
  }
  console.error(message);
  process.exitCode = 1;
});
