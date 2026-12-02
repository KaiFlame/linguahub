const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { join } = require("node:path");

const env = process.env;
const folder = env.LINGUAHUB_TUTOR_SCREENSHOTS;
const origin = new URL(env.LINGUAHUB_TUTOR_UI);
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
    const nav = page.getByRole("navigation", { name: "Meus estudos" });
    await mkdir(folder, { recursive: true });
    await page.goto(origin.toString());
    await page
      .getByLabel("E-mail", { exact: true })
      .fill(env.LINGUAHUB_TUTOR_EMAIL);
    await page
      .getByLabel("Senha", { exact: true })
      .fill(env.LINGUAHUB_TUTOR_PASSWORD);
    await page
      .locator("form")
      .getByRole("button", { name: "Entrar", exact: true })
      .click();
    await nav.getByRole("button", { name: "Meus idiomas" }).click();
    await page
      .getByRole("button", { name: "Biblioteca gramatical", exact: true })
      .click();
    const library = page.getByRole("dialog", { name: "Biblioteca gramatical" });
    await library
      .getByRole("button", { name: "Uso de mit com dativo", exact: true })
      .click();
    await library.getByRole("link", { name: /Grimm Grammar/ }).waitFor();
    await page.screenshot({ path: join(folder, "biblioteca-1440.png") });
    await library.getByRole("button", { name: "Fechar" }).click();
    await nav.getByRole("button", { name: "Caderno e dificuldades" }).click();
    await page.getByRole("tab", { name: "Histórico de erros" }).click();
    await page
      .getByRole("button", { name: "Ver detalhes", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Explicar com IA", exact: true })
      .click();
    const tutor = page.getByRole("dialog", { name: "Tutor contextual" });
    const inference = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/tutor" &&
        response.request().method() === "POST",
      { timeout: 100000 },
    );
    await tutor
      .getByRole("button", { name: "Consultar fontes e explicar" })
      .click();
    const response = await inference;
    const answer = await response.json();
    assert.equal(response.status(), 200, JSON.stringify(answer));
    assert.equal(answer.status, "answered", JSON.stringify(answer));
    await tutor.getByRole("heading", { name: "Fontes recuperadas" }).waitFor();
    assert.match(answer.explanation, /dativ/i);
    assert.match(answer.explanation, /\bdem\b/i);
    assert.match(answer.example, /\bmit (dem|der|den)\b/i);
    assert.ok(
      answer.citations.some((citation) => citation.section === "cas_07"),
    );
    await page.screenshot({ path: join(folder, "tutor-1440.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await tutor.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    );
    await tutor
      .getByRole("heading", { name: "Explicação", exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(folder, "tutor-390.png") });
    await tutor.getByRole("button", { name: "Preparar anotação" }).click();
    const saved = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/notes" &&
        response.request().method() === "POST",
    );
    await tutor.getByRole("button", { name: "Salvar anotação" }).click();
    assert.equal((await saved).status(), 201);
    await tutor.getByRole("button", { name: "Preparar flashcard" }).click();
    const deck = page.getByRole("dialog", { name: "Novo baralho" });
    await deck.getByLabel("Nome do baralho").fill("Tutor · dados fictícios");
    const deckCreated = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/decks" &&
        response.request().method() === "POST",
    );
    await deck.getByRole("button", { name: "Criar baralho" }).click();
    const deckResponse = await deckCreated;
    assert.equal(deckResponse.status(), 201, await deckResponse.text());
    const card = page.getByRole("dialog", { name: "Criar cartão" });
    await card.waitFor();
    assert.match(
      await card.getByRole("textbox", { name: /^Verso/ }).inputValue(),
      /dativ/i,
    );
    const created = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/flashcards" &&
        response.request().method() === "POST",
    );
    await card
      .getByRole("button", { name: "Criar cartão", exact: true })
      .click();
    assert.equal((await created).status(), 201);
    console.log(
      "OK: biblioteca, tutor real, fontes e duas gravações confirmadas no Chrome.",
    );
  } finally {
    await browser.close();
  }
}

run().catch((failure) => {
  let message = String(failure.stack || failure);
  for (const value of [
    env.LINGUAHUB_TUTOR_EMAIL,
    env.LINGUAHUB_TUTOR_PASSWORD,
  ]) {
    if (value) message = message.replaceAll(value, "[omitido]");
  }
  console.error(message);
  process.exitCode = 1;
});
