const assert = require("node:assert/strict");
const env = process.env;
const url = new URL(env.WRITING_UI);
assert.equal(url.hostname, "127.0.0.1");
url.searchParams.set("demonstracao", "1");

const sample =
  "Ich fahre mit den Zug. Ich lerne Deutsch, weil ich möchte in Deutschland studieren.";

function post(page, path) {
  return page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api" + path &&
      response.request().method() === "POST",
    { timeout: 110000 },
  );
}

async function login(page, account) {
  await page
    .getByLabel("E-mail", { exact: true })
    .fill(env[`WRITING_${account}_EMAIL`]);
  await page
    .getByLabel("Senha", { exact: true })
    .fill(env[`WRITING_${account}_PASSWORD`]);
  await page
    .locator("form")
    .getByRole("button", { name: "Entrar", exact: true })
    .click();
}

async function openLab(page) {
  await page.getByRole("button", { name: "Companion", exact: true }).click();
  await page
    .getByRole("button", { name: "Abrir laboratório de escrita" })
    .click();
  return page.getByRole("dialog", { name: "Laboratório de escrita" });
}

async function online(page) {
  const lab = await openLab(page);
  assert.equal(await lab.getByLabel("Idioma de estudo").inputValue(), "de");
  await lab.getByRole("textbox", { name: /^Seu texto/ }).fill(sample);
  await lab.getByRole("checkbox", { name: /Considerar meu objetivo/ }).check();
  const completed = post(page, "/writing/review");
  await lab.getByRole("button", { name: "Revisar com o tutor" }).click();
  await lab
    .getByRole("status")
    .filter({ hasText: "Consultando fontes" })
    .waitFor();
  const response = await completed;
  assert.equal(response.status(), 200);
  const review = await response.json();
  console.log(JSON.stringify(review));
  assert.equal(review.original, sample);
  assert.ok(review.context_used);
  assert.match(review.suggested, /mit dem Zug/);
  assert.match(review.suggested, /weil ich in Deutschland studieren möchte/);
  const sections = review.suggestions.flatMap((item) =>
    item.citations.map((source) => source.section),
  );
  assert.ok(sections.includes("cas_07") && sections.includes("con_04"));
  await lab.getByRole("heading", { name: "Texto original" }).waitFor();
  const suggestion = lab
    .locator("article")
    .filter({ hasText: /dem Zug/ })
    .first();
  await suggestion
    .getByRole("link", { name: /Grimm Grammar/ })
    .first()
    .waitFor();

  await suggestion
    .getByRole("button", { name: "Registrar esta dificuldade" })
    .click();
  assert.match(
    await lab.getByRole("textbox", { name: /^Correção/ }).inputValue(),
    /dem Zug/,
  );
  assert.equal(
    await lab
      .getByRole("textbox", { name: /^Contexto ou enunciado/ })
      .inputValue(),
    sample,
  );
  await lab.getByRole("button", { name: "Cancelar" }).click();

  const keys = [];
  let created;
  await page.route("**/api/flashcards", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length > 1) return route.continue();
    const response = await route.fetch();
    assert.equal(response.status(), 201);
    created = (await response.json()).id;
    await route.abort("failed");
  });
  await suggestion
    .getByRole("button", { name: "Preparar flashcard da alteração" })
    .click();
  const card = page.getByRole("dialog", { name: "Criar cartão" });
  assert.match(
    await card.getByRole("textbox", { name: /^Verso/ }).inputValue(),
    /dem Zug/,
  );
  const confirm = card.getByRole("button", {
    name: "Criar cartão",
    exact: true,
  });
  await confirm.click();
  await card.getByRole("alert").waitFor();
  const replay = post(page, "/flashcards");
  await confirm.click();
  const repeated = await replay;
  assert.equal(repeated.status(), 201);
  assert.equal((await repeated.json()).id, created);
  assert.ok(keys[0] && keys.length === 2 && keys[0] === keys[1]);
  await page.getByText("Cartão criado.", { exact: true }).waitFor();
  console.log(
    "OK: revisão real, referências e flashcard confirmado com reenvio idempotente.",
  );
}

async function offline(page) {
  await page.setViewportSize({ width: 320, height: 800 });
  const lab = await openLab(page);
  await lab.getByRole("textbox", { name: /^Seu texto/ }).fill(sample);
  const unavailable = post(page, "/writing/review");
  await lab.getByRole("button", { name: "Revisar com o tutor" }).click();
  assert.equal((await unavailable).status(), 503);
  await lab.getByRole("alert").waitFor();
  assert.ok(
    await lab.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await lab.getByRole("button", { name: "Preparar anotação" }).click();
  const note = post(page, "/notes");
  await lab.getByRole("button", { name: "Salvar anotação" }).click();
  assert.equal((await note).status(), 201);
  await lab.getByText("Anotação salva.", { exact: true }).waitFor();
  await lab
    .getByRole("button", { name: "Registrar dificuldade manual" })
    .click();
  await lab
    .getByRole("textbox", { name: /^Correção/ })
    .fill("Ich fahre mit dem Zug.");
  const error = post(page, "/errors");
  await lab.getByRole("button", { name: "Salvar erro" }).click();
  assert.equal((await error).status(), 201);
  await page
    .getByRole("dialog", { name: "Detalhes do erro" })
    .getByRole("button", { name: "Fechar" })
    .click();
  await page.getByRole("button", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await login(page, "SECOND");
  const fresh = await openLab(page);
  assert.equal(
    await fresh.getByRole("textbox", { name: /^Seu texto/ }).inputValue(),
    "",
  );
  console.log(
    "OK: 503, gravações manuais, largura de 320 px e troca de conta.",
  );
}

async function run() {
  const { chromium } = require(env.LINGUAHUB_PLAYWRIGHT_DIR || "playwright");
  const browser = await chromium.launch({
    executablePath: env.LINGUAHUB_BROWSER_PATH,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
    });
    await page.goto(url.toString());
    await login(page, "FIRST");
    await (process.argv[2] === "online" ? online(page) : offline(page));
  } finally {
    await browser.close();
  }
}

run().catch((failure) => {
  let message = String(failure.stack || failure);
  for (const account of ["FIRST", "SECOND"]) {
    for (const field of ["EMAIL", "PASSWORD"]) {
      const value = env[`WRITING_${account}_${field}`];
      if (value) message = message.replaceAll(value, "[omitido]");
    }
  }
  console.error(message);
  process.exitCode = 1;
});
