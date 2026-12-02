const assert = require("node:assert/strict");

const env = process.env;
const url = new URL(env.COMPANION_UI);
assert.equal(url.hostname, "127.0.0.1");
url.searchParams.set("demonstracao", "1");

function apiResponse(page, method, path) {
  return page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api" + path &&
      response.request().method() === method,
    { timeout: 105000 },
  );
}

async function login(page, account) {
  await page
    .getByLabel("E-mail", { exact: true })
    .fill(env[`COMPANION_${account}_EMAIL`]);
  await page
    .getByLabel("Senha", { exact: true })
    .fill(env[`COMPANION_${account}_PASSWORD`]);
  await page
    .locator("form")
    .getByRole("button", { name: "Entrar", exact: true })
    .click();
}

async function openCompanion(page) {
  await page.getByRole("button", { name: "Companion", exact: true }).click();
  return page.getByRole("dialog", { name: "LinguaHub Companion" });
}

async function online(page) {
  const phrase = "Ich fahre mit dem Zug.";
  const dialog = await openCompanion(page);
  assert.equal(await dialog.getByLabel("Idioma de estudo").inputValue(), "de");
  const field = dialog.getByLabel("Palavra, frase ou dificuldade");
  await page.evaluate(
    (copied) => navigator.clipboard.writeText(copied),
    phrase,
  );
  await field.press(process.platform === "darwin" ? "Meta+v" : "Control+v");
  assert.equal(await field.inputValue(), phrase);
  await dialog.locator("summary").click();
  await dialog
    .getByLabel("Contexto", { exact: true })
    .fill("Por que se usa mit dem e não mit den Zug?");
  await dialog
    .getByLabel("Origem", { exact: true })
    .fill("Livro de demonstração");
  const tutor = apiResponse(page, "POST", "/tutor");
  await dialog.getByRole("button", { name: "Explicar com o tutor" }).click();
  await dialog
    .getByRole("status")
    .filter({ hasText: "Consultando fontes" })
    .waitFor();
  const response = await tutor;
  assert.equal(response.status(), 200);
  const result = await response.json();
  assert.equal(result.status, "answered", JSON.stringify(result));
  const citation = result.citations.find((item) =>
    item.url.includes("cas_07.html"),
  );
  assert.ok(citation);
  assert.ok(!response.request().postDataJSON().include_history);
  assert.ok(
    (await dialog.getByRole("link", { name: /Grimm Grammar/ }).all()).length >
      0,
  );
  assert.equal(
    await dialog
      .locator("a")
      .filter({ hasText: "consultar seção original" })
      .and(dialog.locator("a[href='" + citation.url + "']"))
      .count(),
    1,
  );

  const keys = [];
  let firstId;
  await page.route("**/api/flashcards", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length > 1) return route.continue();
    const saved = await route.fetch();
    assert.equal(saved.status(), 201);
    firstId = (await saved.json()).id;
    await route.abort("failed");
  });
  await dialog.getByRole("button", { name: "Preparar flashcard" }).click();
  const card = page.getByRole("dialog", { name: "Criar cartão" });
  assert.equal(
    await card.getByRole("textbox", { name: /^Frente/ }).inputValue(),
    phrase,
  );
  assert.match(
    await card.getByRole("textbox", { name: /^Verso/ }).inputValue(),
    /dem|dativ/i,
  );
  await card.getByRole("button", { name: "Criar cartão", exact: true }).click();
  await card.getByRole("alert").waitFor();
  const replay = apiResponse(page, "POST", "/flashcards");
  await card.getByRole("button", { name: "Criar cartão", exact: true }).click();
  const replayed = await replay;
  assert.equal(replayed.status(), 201);
  assert.equal((await replayed.json()).id, firstId);
  assert.ok(keys[0] && keys.length === 2 && keys[0] === keys[1]);
  await page.getByText("Cartão criado.", { exact: true }).waitFor();
  console.log(
    "OK: colagem, inferência real, referência e flashcard com reenvio idempotente.",
  );
}

async function offline(page) {
  await page.setViewportSize({ width: 320, height: 800 });
  const dialog = await openCompanion(page);
  await dialog
    .getByLabel("Palavra, frase ou dificuldade")
    .fill("Ich fahre mit den Zug.");
  await dialog.locator("summary").click();
  await dialog
    .getByLabel("Origem", { exact: true })
    .fill("Livro de demonstração");
  const tutor = apiResponse(page, "POST", "/tutor");
  await dialog.getByRole("button", { name: "Explicar com o tutor" }).click();
  assert.equal((await tutor).status(), 503);
  await dialog.getByRole("alert").waitFor();
  assert.ok(
    await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );

  await dialog.getByRole("button", { name: "Preparar anotação" }).click();
  const note = apiResponse(page, "POST", "/notes");
  await dialog.getByRole("button", { name: "Salvar anotação" }).click();
  assert.equal((await note).status(), 201);
  await dialog.getByText("Anotação salva.", { exact: true }).waitFor();
  assert.ok(
    await dialog
      .getByRole("button", { name: "Preparar anotação" })
      .isDisabled(),
  );

  let externalRequest;
  await page
    .context()
    .route("https://translate.google.com/**", async (route) => {
      externalRequest = route.request();
      await route.fulfill({ body: "Destino externo simulado pelo teste." });
    });
  assert.equal(externalRequest, undefined);
  const opened = page.waitForEvent("popup");
  await dialog
    .getByRole("link", { name: "Abrir Google Tradutor em outra aba" })
    .click();
  const popup = await opened;
  await popup.waitForLoadState();
  assert.equal(popup.url(), "https://translate.google.com/");
  assert.equal(externalRequest.url(), popup.url());
  assert.ok(
    !externalRequest.headers().authorization &&
      !externalRequest.headers().referer,
  );
  assert.equal(await popup.evaluate(() => window.opener), null);
  await popup.close();

  await dialog.getByRole("button", { name: "Registrar dificuldade" }).click();
  await dialog
    .getByRole("textbox", { name: /^Correção/ })
    .fill("Ich fahre mit dem Zug.");
  await dialog
    .getByRole("combobox", { name: /^Classificação/ })
    .selectOption("other");
  const written = apiResponse(page, "POST", "/errors");
  await dialog.getByRole("button", { name: "Salvar erro" }).click();
  assert.equal((await written).status(), 201);
  const error = page.getByRole("dialog", { name: "Detalhes do erro" });
  const diagnosis = error
    .locator("details")
    .filter({ hasText: "Diagnóstico da dificuldade" });
  await diagnosis.locator("summary").click();
  await diagnosis
    .getByRole("button", { name: "Consultar regra", exact: true })
    .click();
  await diagnosis
    .getByText("Gramática · Uso de mit com dativo", { exact: false })
    .waitFor();
  assert.equal(
    await error.getByRole("combobox", { name: /^Classificação/ }).inputValue(),
    "other",
  );
  await diagnosis
    .getByRole("button", { name: "Preencher campos para revisar" })
    .click();
  const classified = page.waitForResponse(
    (res) =>
      res.request().method() === "PATCH" &&
      res.url().endsWith("/classification"),
  );
  await error.getByRole("button", { name: "Salvar classificação" }).click();
  assert.equal((await classified).status(), 200);
  const associated = page.waitForResponse(
    (res) => res.request().method() === "PUT" && res.url().includes("/topics/"),
  );
  await error.getByRole("button", { name: "Associar tópico" }).click();
  assert.equal((await associated).status(), 204);
  await error.getByRole("button", { name: "Fechar" }).click();

  const old = await openCompanion(page);
  await old
    .getByLabel("Palavra, frase ou dificuldade")
    .fill("Rascunho da primeira conta");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await login(page, "SECOND");
  const fresh = await openCompanion(page);
  assert.equal(
    await fresh.getByLabel("Palavra, frase ou dificuldade").inputValue(),
    "",
  );
  console.log(
    "OK: 503, anotação, dificuldade, confirmação diagnóstica, troca de conta e link externo seguro.",
  );
}

async function run() {
  const { chromium } = require(env.LINGUAHUB_PLAYWRIGHT_DIR || "playwright");
  const browser = await chromium.launch({
    executablePath: env.LINGUAHUB_BROWSER_PATH,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: url.origin,
    });
    const page = await context.newPage();
    await page.goto(url.toString());
    await login(page, "FIRST");
    if (env.COMPANION_MODE === "online") await online(page);
    else await offline(page);
  } finally {
    await browser.close();
  }
}

run().catch((failure) => {
  let message = String(failure.stack || failure);
  for (const account of ["FIRST", "SECOND"]) {
    for (const field of ["EMAIL", "PASSWORD"]) {
      const value = env[`COMPANION_${account}_${field}`];
      if (value) message = message.replaceAll(value, "[omitido]");
    }
  }
  console.error(message);
  process.exitCode = 1;
});
