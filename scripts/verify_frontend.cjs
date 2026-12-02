const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { randomBytes, randomUUID } = require("node:crypto");
const { mkdir } = require("node:fs/promises");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");

const settings = process.env;
const checks = [];
const screenshots = [];
const sensitive = [];
const origin = new URL(
  settings.LINGUAHUB_FRONTEND_URL || "http://127.0.0.1:5173",
);
origin.searchParams.set("demonstracao", "1");
const evidenceDirectory = settings.LINGUAHUB_SCREENSHOT_DIR;
const root = path.resolve(__dirname, "..");
const viewportWidths = [320, 390, 768, 1024, 1280, 1440];

function student() {
  const id = randomUUID().slice(0, 8);
  const email = `demo-etapa04-${id}@example.org`;
  const password = randomBytes(24).toString("base64url");
  sensitive.push(email, password);
  return { email, password };
}

function loadPlaywright() {
  const directory = settings.LINGUAHUB_PLAYWRIGHT_DIR;
  if (!directory) return require("playwright");
  try {
    return require(directory);
  } catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return require(require.resolve("playwright", { paths: [directory] }));
  }
}

function matching(apiPath) {
  return (url) => url.pathname === `/api${apiPath}`;
}

async function responseAfter(page, apiPath, method, action, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (candidate) =>
        matching(apiPath)(new URL(candidate.url())) &&
        candidate.request().method() === method,
    ),
    action(),
  ]);
  assert.equal(response.status(), status, `${method} ${apiPath}`);
  return response;
}

function dialog(page, name) {
  return page.getByRole("dialog", { name });
}

async function navigate(page, name) {
  await page
    .getByRole("navigation", { name: "Meus estudos" })
    .getByRole("button", { name, exact: true })
    .click();
}

async function verifyLayout(page, name, width) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1024 });
  await page.evaluate(() => document.fonts.ready);
  const dimensions = await page.evaluate(() => ({
    width: window.innerWidth,
    document: document.documentElement.scrollWidth,
    dialog: document.querySelector("dialog[open]")?.getBoundingClientRect()
      .width,
    dialogOverflow: (() => {
      const dialog = document.querySelector("dialog[open]");
      return dialog ? dialog.scrollWidth - dialog.clientWidth : 0;
    })(),
  }));
  assert.ok(
    dimensions.document <= dimensions.width + 1 &&
      (dimensions.dialog ?? 0) <= dimensions.width &&
      dimensions.dialogOverflow <= 1,
    `A largura do documento excedeu a janela em ${name}: ${JSON.stringify(dimensions)}.`,
  );
}

async function capture(page, name, width = 1440, fromTop = true) {
  await verifyLayout(page, name, width);
  if (fromTop) await page.evaluate(() => window.scrollTo(0, 0));
  if (evidenceDirectory) {
    await mkdir(evidenceDirectory, { recursive: true });
    const file = `${name}-${width}.png`;
    await page.screenshot({
      path: path.join(evidenceDirectory, file),
      fullPage: width > 820,
      animations: "disabled",
    });
    screenshots.push(file);
  }
}

async function auditView(page, name, desktop = 1440) {
  for (const width of viewportWidths) {
    await verifyLayout(page, name, width);
  }
  await capture(page, name, 390);
  await capture(page, name, desktop);
}

async function signIn(page, account) {
  await page.getByRole("heading", { name: "Entre na sua conta" }).waitFor();
  await page.getByLabel("E-mail", { exact: true }).fill(account.email);
  await page.getByLabel("Senha", { exact: true }).fill(account.password);
  const response = await responseAfter(page, "/auth/login", "POST", () =>
    page
      .locator("form")
      .getByRole("button", { name: "Entrar", exact: true })
      .click(),
  );
  const session = await response.json();
  assert.ok(session.access_token);
  sensitive.push(session.access_token);
  return session;
}

async function register(page, account) {
  await page.getByRole("button", { name: "Cadastro", exact: true }).click();
  await page.getByLabel("E-mail", { exact: true }).fill(account.email);
  await page.getByLabel("Senha", { exact: true }).fill(account.password);
  await responseAfter(
    page,
    "/auth/register",
    "POST",
    () =>
      page.getByRole("button", { name: "Criar conta", exact: true }).click(),
    201,
  );
  await page.getByText("Sua conta foi criada.", { exact: false }).waitFor();
  return signIn(page, account);
}

async function enroll(page, goal, screenshot = true) {
  await page.getByRole("heading", { name: "Seu primeiro idioma" }).waitFor();
  if (screenshot) await auditView(page, "08-onboarding");
  await page.getByLabel("Idioma", { exact: true }).selectOption("de");
  await page
    .getByLabel("Nível autodeclarado", { exact: true })
    .selectOption("A1");
  await page.getByLabel("Objetivo de aprendizagem", { exact: true }).fill(goal);
  await responseAfter(
    page,
    "/study-languages",
    "POST",
    () => page.getByRole("button", { name: "Começar a estudar" }).click(),
    201,
  );
  await page.getByRole("navigation", { name: "Meus estudos" }).waitFor();
}

async function noteWithLostResponse(page) {
  const title = "Nota fictícia · Preposições";
  await navigate(page, "Caderno e dificuldades");
  await page.getByText("Seu caderno está vazio", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Nova anotação" }).click();
  const form = dialog(page, "Nova anotação");
  const submit = form.getByRole("button", { name: "Salvar anotação" });
  await form.getByLabel("Título").fill(title);
  const multiline = `${"Donaudampfschifffahrtsgesellschaft".repeat(6)}\nПривіт! おはようございます。「ação, groß, česky」`;
  await form.getByLabel("Conteúdo").fill(multiline);

  const match = matching("/notes");
  let firstKey;
  let persistedId;
  let firstStatus;
  const loseResponse = async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    firstKey = await route.request().headerValue("idempotency-key");
    const upstream = await route.fetch();
    firstStatus = upstream.status();
    if (firstStatus === 201) persistedId = (await upstream.json()).id;
    await route.abort("failed");
  };
  await page.route(match, loseResponse);
  await submit.click();
  await form.getByRole("alert").waitFor();
  await page.unroute(match, loseResponse);
  assert.equal(firstStatus, 201, "A primeira tentativa chegou ao FastAPI.");
  assert.ok(firstKey && persistedId);
  const retry = await responseAfter(
    page,
    "/notes",
    "POST",
    () => submit.click(),
    201,
  );
  assert.equal(await retry.request().headerValue("idempotency-key"), firstKey);
  assert.equal((await retry.json()).id, persistedId);
  await page.getByText("Anotação salva.", { exact: true }).waitFor();

  const noteButton = page.getByRole("button", {
    name: `Abrir anotação ${title}`,
    exact: true,
  });
  await noteButton.waitFor();
  assert.equal(await noteButton.count(), 1);
  await noteButton.press("Enter");
  const record = dialog(page, "Anotação");
  await record
    .getByText("Привіт! おはようございます。「ação, groß, česky」", {
      exact: false,
    })
    .waitFor();
  await verifyLayout(page, "detalhe do caderno com conteúdo extenso", 320);
  await page.keyboard.press("Escape");
  await record.waitFor({ state: "hidden" });
  assert.equal(
    await noteButton.evaluate((node) => node === document.activeElement),
    true,
  );
  await noteButton.press("Enter");
  await page.getByRole("button", { name: "Editar anotação" }).click();
  const updated = `${title} revisada`;
  const edit = dialog(page, "Editar anotação");
  await edit.getByLabel("Título").fill(updated);
  await responseAfter(page, `/notes/${persistedId}`, "PUT", () =>
    edit.getByRole("button", { name: "Salvar anotação" }).click(),
  );
  await page.getByText("Anotação atualizada.", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: `Abrir anotação ${updated}`, exact: true })
    .waitFor();
  await auditView(page, "03-caderno");
  checks.push(
    "Anotação extensa em vários alfabetos, reenvio com a mesma chave, edição e retorno de foco ao fechar o diálogo",
  );
  return updated;
}

async function createDeck(page, name) {
  await navigate(page, "Flashcards");
  await page.getByRole("button", { name: "Novo baralho", exact: true }).click();
  const form = dialog(page, "Novo baralho");
  await form.getByLabel("Nome do baralho").fill(name);
  const saved = await responseAfter(
    page,
    "/decks",
    "POST",
    () => form.getByRole("button", { name: "Criar baralho" }).click(),
    201,
  );
  await form.waitFor({ state: "hidden" });
  return (await saved.json()).id;
}

async function recordErrorAndCard(page, deckId) {
  await navigate(page, "Caderno e dificuldades");
  await page.getByRole("tab", { name: "Histórico de erros" }).click();
  await page
    .getByRole("button", { name: "Registrar erro", exact: true })
    .click();
  const form = dialog(page, "Registrar erro");
  await form
    .getByLabel("Contexto ou enunciado")
    .fill("Demonstração fictícia · exercício de preposições");
  await form.getByLabel("Resposta incorreta").fill("Ich fahre mit den Zug.");
  await form.getByLabel("Correção").fill("Ich fahre mit dem Zug.");
  await form.getByLabel("Origem").fill("Exercício fictício");
  const created = await responseAfter(
    page,
    "/errors",
    "POST",
    () => form.getByRole("button", { name: "Salvar erro" }).click(),
    201,
  );
  const { id } = await created.json();
  const details = dialog(page, "Detalhes do erro");
  const topic = details.getByLabel("Selecionar tópico");
  await topic.selectOption({ label: "Uso de mit com dativo" });
  const topicId = await topic.inputValue();
  await responseAfter(
    page,
    `/errors/${id}/topics/${topicId}`,
    "PUT",
    () => details.getByRole("button", { name: "Associar tópico" }).click(),
    204,
  );
  await details.getByText("Tópico associado.", { exact: true }).waitFor();
  await auditView(page, "04-erro");
  await details
    .getByRole("button", { name: "Criar flashcard", exact: true })
    .click();

  const cardForm = dialog(page, "Criar cartão");
  await cardForm.getByLabel("Baralho", { exact: true }).selectOption(deckId);
  const card = await responseAfter(
    page,
    "/flashcards",
    "POST",
    () =>
      cardForm
        .getByRole("button", { name: "Criar cartão", exact: true })
        .click(),
    201,
  );
  const saved = await card.json();
  assert.equal(saved.error_id, id);
  assert.equal(saved.deck_id, deckId);
  assert.equal(saved.front, "Ich fahre mit den Zug.");
  assert.equal(saved.back, "Ich fahre mit dem Zug.");
  await cardForm.waitFor({ state: "hidden" });
  await page
    .getByText("Ich fahre mit den Zug.", { exact: true })
    .first()
    .waitFor();
  await auditView(page, "05-flashcards");
  checks.push("Erro associado a tópico e vinculado ao flashcard");
  return saved.id;
}

async function review(page, cardId) {
  await navigate(page, "Visão geral");
  await page
    .getByRole("region", { name: "Próxima atividade" })
    .getByRole("button", { name: "Iniciar revisão", exact: true })
    .click();
  await page.getByRole("button", { name: "Revelar resposta" }).press("Enter");
  await page.getByText("Ich fahre mit dem Zug.", { exact: true }).waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const animation = await page
    .locator(".flashcards-revealed-answer")
    .evaluate((node) => getComputedStyle(node).animationDuration);
  assert.ok(Number.parseFloat(animation) < 0.002);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await auditView(page, "06-revisao");
  const rating = page.getByRole("button", { name: /Bom/ });
  const match = matching(`/flashcards/${cardId}/reviews`);
  let submissions = 0;
  let firstReview;
  let firstStatus;
  const count = (request) => {
    if (match(new URL(request.url())) && request.method() === "POST")
      submissions++;
  };
  const loseResponse = async (route) => {
    const upstream = await route.fetch();
    firstStatus = upstream.status();
    if (firstStatus === 201) firstReview = await upstream.json();
    await route.abort("failed");
  };
  page.on("request", count);
  await page.route(match, loseResponse);
  try {
    await rating.evaluate((element) => {
      element.click();
      element.click();
    });
    const feedback = page
      .getByRole("alert")
      .filter({ hasText: /não foi possível conectar/i });
    await feedback.waitFor();
    assert.equal(submissions, 1);
    assert.equal(firstStatus, 201);
    await page.unroute(match, loseResponse);

    const saved = await responseAfter(
      page,
      `/flashcards/${cardId}/reviews`,
      "POST",
      () => feedback.getByRole("button", { name: "Tentar novamente" }).click(),
      201,
    );
    const event = await saved.json();
    assert.equal(event.rating, "good");
    assert.equal(event.flashcard_id, cardId);
    assert.equal(event.event_id, firstReview.event_id);
    assert.equal(event.next_review_at, firstReview.next_review_at);
    await page.getByRole("heading", { name: "Revisão concluída" }).waitFor();
    assert.equal(submissions, 2);
  } finally {
    await page.unroute(match, loseResponse);
    page.off("request", count);
  }
  await page.getByRole("button", { name: "Voltar aos flashcards" }).click();
  checks.push(
    "Revisão revelada pelo teclado, protegida contra clique duplicado e reenviada com o mesmo evento",
  );
}

async function conflict(page, deckId, deckName) {
  await page.getByRole("tab", { name: "Baralhos e cartões" }).click();
  await page.getByRole("button", { name: deckName, exact: true }).click();
  await page
    .getByRole("button", { name: "Excluir baralho", exact: true })
    .click();
  const confirm = dialog(page, "Excluir baralho");
  await responseAfter(
    page,
    `/decks/${deckId}`,
    "DELETE",
    () => confirm.getByRole("button", { name: "Confirmar exclusão" }).click(),
    409,
  );
  await confirm.getByRole("alert").waitFor();
  await confirm.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.getByRole("button", { name: deckName, exact: true }).waitFor();
  checks.push(
    "Conflito de integridade 409 exibido ao excluir baralho com cartão",
  );
}

async function progress(page) {
  const heading = page.getByRole("heading", { name: "Progresso", exact: true });
  const match = matching("/progress");
  const fail = (route) => route.abort("failed");
  await page.route(match, fail);
  await navigate(page, "Progresso");
  await heading.waitFor();
  const error = page
    .getByRole("alert")
    .filter({ hasText: /não foi possível conectar/i });
  await error.waitFor();
  await page.unroute(match, fail);
  const before = await responseAfter(page, "/progress", "GET", () =>
    error.getByRole("button", { name: "Tentar novamente" }).click(),
  );
  assert.equal((await before.json()).activities.reviews, 1);
  await page
    .getByRole("button", { name: "Registrar sessão", exact: true })
    .click();
  const form = dialog(page, "Registrar sessão de estudo");
  await form.getByLabel("Origem").fill("Leitura fictícia fora do LinguaHub");
  await form.getByLabel("Atividade").fill("Leitura de uma página em alemão");
  await form.getByLabel(/Duração/).fill("17");
  await form.getByLabel("Modalidade").selectOption("external");
  const summaryReady = page.waitForResponse(
    (response) =>
      match(new URL(response.url())) &&
      response.request().method() === "GET" &&
      response.status() === 200,
  );
  const session = await responseAfter(
    page,
    "/study-sessions",
    "POST",
    () =>
      form
        .locator("form")
        .getByRole("button", { name: /Salvar|Registrar sessão/ })
        .click(),
    201,
  );
  assert.equal((await session.json()).kind, "external");
  const summary = await (await summaryReady).json();
  assert.equal(summary.activities.sessions, 1);
  await page
    .getByText("Leitura fictícia fora do LinguaHub", { exact: true })
    .first()
    .waitFor();
  await auditView(page, "07-progresso");
  checks.push(
    "Falha de rede e nova tentativa, sessão externa registrada e indicadores atualizados",
  );
}

function restartTestStack() {
  const project = settings.LINGUAHUB_COMPOSE_PROJECT;
  const envFile = settings.LINGUAHUB_COMPOSE_ENV_FILE;
  if (!project && !envFile) return false;
  assert.match(
    project ?? "",
    /^linguahub-ui-[a-f0-9]{12}$/,
    "Projeto Compose de teste isolado requerido.",
  );
  assert.ok(envFile, "Aponte para o .env descartável do Compose.");
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      project,
      "--env-file",
      envFile,
      "restart",
      "database",
      "backend",
    ],
    {
      cwd: root,
      stdio: "ignore",
      timeout: 30000,
    },
  );
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      project,
      "--env-file",
      envFile,
      "up",
      "-d",
      "--wait",
      "--no-recreate",
      "backend",
      "frontend",
    ],
    {
      cwd: root,
      stdio: "ignore",
      timeout: 50000,
    },
  );
  return true;
}

async function waitForProxy(page) {
  const health = new URL("/api/health", origin).toString();
  const deadline = Date.now() + 15000;
  do {
    const response = await page.request
      .get(health, { timeout: 2000 })
      .catch(() => null);
    if (response?.ok()) return;
    await delay(300);
  } while (Date.now() < deadline);
  throw new Error(
    "O proxy do frontend não voltou a encaminhar a API após o reinício.",
  );
}

async function seedDashboard(page, token, deckId) {
  const headers = { Authorization: `Bearer ${token}` };
  const write = async (apiPath, data) => {
    const response = await page.request.post(
      new URL(`/api${apiPath}`, origin).toString(),
      {
        headers: { ...headers, "Idempotency-Key": randomUUID() },
        data,
      },
    );
    assert.equal(response.status(), 201, `Carga fictícia ${apiPath}`);
  };
  for (const [daysAgo, duration] of [
    [14, 23],
    [5, 24],
    [4, 41],
    [3, 33],
    [2, 48],
    [1, 29],
  ]) {
    const startedAt = new Date();
    startedAt.setDate(startedAt.getDate() - daysAgo);
    startedAt.setHours(12, 0, 0, 0);
    await write("/study-sessions", {
      language_code: "de",
      source: "Demonstração · leitura guiada",
      activity: "Prática fictícia de alemão",
      studied_at: startedAt.toISOString(),
      duration_minutes: duration,
      kind: "internal",
    });
  }
  await write("/errors", {
    language_code: "de",
    context: "Outro exercício fictício · uso do dativo",
    incorrect_answer: "Ich fahre mit den Zug.",
    correction: "Ich fahre mit dem Zug.",
    source: "Demonstração · prática de alemão",
    classification: "grammar",
  });
  await write("/flashcards", {
    deck_id: deckId,
    front: "Guten Morgen!",
    back: "Bom dia!",
    context: "Exemplo fictício de saudação.",
  });
  await write("/flashcards", {
    deck_id: deckId,
    front: "Wie viel kostet das?",
    back: "Quanto custa isso?",
    context: "Exemplo fictício de uma compra em viagem.",
  });
}

async function logout(page) {
  await page.getByRole("button", { name: "Perfil", exact: true }).click();
  await dialog(page, "Seu perfil").waitFor();
  await verifyLayout(page, "perfil", 320);
  await responseAfter(
    page,
    "/auth/logout",
    "POST",
    () =>
      page.getByRole("button", { name: "Sair da conta", exact: true }).click(),
    204,
  );
  await page.getByRole("heading", { name: "Entre na sua conta" }).waitFor();
}

async function verifySessions(page, first, title) {
  const restarted = restartTestStack();
  if (restarted) await waitForProxy(page);
  await page.reload();
  await signIn(page, first);
  await page.getByRole("navigation", { name: "Meus estudos" }).waitFor();
  await navigate(page, "Caderno e dificuldades");
  await page
    .getByRole("button", { name: `Abrir anotação ${title}`, exact: true })
    .waitFor();
  checks.push(
    restarted
      ? "Nota persistida após reinício real do Compose"
      : "Nota persistida após recarregar e reautenticar",
  );

  const [profile] = await Promise.all([
    page.waitForRequest((request) =>
      matching("/progress")(new URL(request.url())),
    ),
    navigate(page, "Progresso"),
  ]);
  const bearer = await profile.headerValue("authorization");
  assert.ok(bearer?.startsWith("Bearer "));
  sensitive.push(bearer, bearer.slice(7));
  const storageValues = await page.evaluate(() => [
    ...Object.values(window.localStorage),
    ...Object.values(window.sessionStorage),
  ]);
  assert.ok(storageValues.every((value) => !value.includes(bearer.slice(7))));
  assert.ok(!page.url().includes(bearer.slice(7)));

  const revoked = await page.request.post(
    new URL("/api/auth/logout", origin).toString(),
    {
      headers: { Authorization: bearer },
    },
  );
  assert.equal(revoked.status(), 204);
  await navigate(page, "Meus idiomas");
  await page
    .getByText("Sua sessão terminou. Entre novamente para continuar.", {
      exact: true,
    })
    .waitFor();
  checks.push(
    "Sessão revogada pelo servidor provoca 401 e retorna à autenticação",
  );

  const second = student();
  await register(page, second);
  await enroll(page, "Demonstração fictícia · objetivo de outra conta", false);
  await navigate(page, "Caderno e dificuldades");
  await page.getByText("Seu caderno está vazio", { exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: `Abrir anotação ${title}`, exact: true })
      .count(),
    0,
  );
  await logout(page);
  checks.push(
    "Logout confirmado e segunda conta sem dados residuais da primeira",
  );
}

async function verifyExpiration(context, account) {
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  try {
    await page.clock.install();
    await page.goto(origin.toString());
    const session = await signIn(page, account);
    await page.getByRole("navigation", { name: "Meus estudos" }).waitFor();
    const remaining =
      Date.parse(session.expires_at) - (await page.evaluate(() => Date.now()));
    assert.ok(
      remaining > 0,
      "A API precisa fornecer um prazo futuro da sessão.",
    );
    await page.clock.fastForward(remaining + 1000);
    await page
      .getByText("Sua sessão expirou. Entre novamente.", { exact: true })
      .waitFor();
    checks.push(
      "Interface encerrou a sessão no prazo da API com relógio do navegador avançado",
    );
  } finally {
    await page.close();
  }
}

async function verifyChart(page) {
  await verifyLayout(page, "gráfico", 390);
  const chart = page.getByRole("figure", {
    name: "Minutos de estudo nos últimos sete dias",
  });
  const reading = chart.locator("output");
  const week = chart.getByRole("button");
  assert.equal(await week.count(), 7);
  const first = week.nth(1);
  await first.hover();
  await reading.getByText("24 min", { exact: true }).waitFor();
  await page.mouse.move(0, 0);
  await first.press("Enter");
  await first.and(chart.getByRole("button", { pressed: true })).waitFor();
  await reading.getByText("24 min", { exact: true }).waitFor();
  await chart.getByText("192 min no período", { exact: true }).waitFor();
  await page
    .getByRole("region", { name: "Indicadores de estudo" })
    .getByText("215 min", { exact: true })
    .waitFor();
  await page
    .getByRole("list", { name: "Dificuldades recorrentes" })
    .getByText("2 ocorrências", { exact: true })
    .waitFor();
  await capture(page, "grafico-interativo", 390, false);
  const lastAction = page.getByRole("button", { name: "Gerenciar idiomas" });
  await lastAction.focus();
  await lastAction.evaluate((button) =>
    button.scrollIntoView({ block: "end" }),
  );
  assert.ok(
    await lastAction.evaluate((button) => {
      const nav = document.querySelector(".sidebar");
      return (
        nav &&
        button.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top
      );
    }),
    "A navegação inferior deve deixar a última ação visível ao focar.",
  );
}

async function verifyChartTouch(browser, account) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(origin.toString());
    await signIn(page, account);
    const chart = page.getByRole("figure", {
      name: "Minutos de estudo nos últimos sete dias",
    });
    const day = chart.getByRole("button").nth(2);
    await day.tap();
    await day.and(chart.getByRole("button", { pressed: true })).waitFor();
    await chart
      .locator("output")
      .getByText("41 min", { exact: true })
      .waitFor();
    checks.push(
      "Gráfico com escala, 7 valores diários e interação por mouse, toque e teclado",
    );
  } finally {
    await context.close();
  }
}

async function verifyLanguageSwitch(page, noteTitle) {
  await navigate(page, "Meus idiomas");
  await page
    .getByRole("button", { name: "Começar novo idioma", exact: true })
    .click();
  const form = dialog(page, "Começar novo idioma");
  await form.getByLabel("Idioma", { exact: true }).selectOption("fr");
  await form
    .getByLabel("Nível autodeclarado", { exact: true })
    .selectOption("A1");
  await form
    .getByLabel("Objetivo de aprendizagem")
    .fill("Idioma fictício para verificar a troca de contexto");
  await responseAfter(
    page,
    "/study-languages",
    "POST",
    () => form.getByRole("button", { name: "Começar a estudar" }).click(),
    201,
  );
  const selector = page.getByLabel("Idioma ativo", { exact: true });
  await form.waitFor({ state: "hidden" });
  assert.equal(await selector.inputValue(), "fr");
  await selector.selectOption("de");

  const held = Promise.withResolvers();
  const release = Promise.withResolvers();
  const finished = Promise.withResolvers();
  const match = (url) =>
    matching("/notes")(url) && url.searchParams.get("language_code") === "de";
  const holdGerman = async (route) => {
    try {
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      assert.ok(
        (await response.json()).some((note) => note.title === noteTitle),
      );
      held.resolve();
      await release.promise;
      // A troca de idioma pode cancelar o pedido antes da entrega ao navegador.
      await route.fulfill({ response }).catch(() => undefined);
      finished.resolve();
    } catch (error) {
      held.reject(error);
      finished.resolve();
    }
  };
  await page.route(match, holdGerman);
  try {
    await navigate(page, "Caderno e dificuldades");
    await held.promise;
    await selector.selectOption("fr");
    const empty = page.getByText("Seu caderno está vazio", { exact: true });
    await empty.waitFor();
    release.resolve();
    await finished.promise;
    await empty.waitFor();
    assert.equal(await page.getByText(noteTitle, { exact: true }).count(), 0);
  } finally {
    release.resolve();
    await page.unroute(match, holdGerman);
  }
  await selector.selectOption("de");
  await page
    .getByRole("button", { name: `Abrir anotação ${noteTitle}` })
    .waitFor();
  checks.push(
    "Troca entre dois idiomas reais ignorou resposta anterior atrasada e restaurou somente os dados do idioma ativo",
  );
}

async function main() {
  assert.ok(
    ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname),
    "Use a URL local do LinguaHub.",
  );
  const engine = settings.LINGUAHUB_BROWSER || "chromium";
  assert.ok(["chromium", "webkit"].includes(engine));
  const browser = await loadPlaywright()[engine].launch({
    headless: true,
    executablePath:
      engine === "chromium"
        ? settings.LINGUAHUB_BROWSER_PATH || undefined
        : undefined,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1024 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const first = student();
    await page.goto(origin.toString());
    await page.getByRole("heading", { name: "Entre na sua conta" }).waitFor();
    await auditView(page, "01-entrada", 1280);
    const session = await register(page, first);
    const journeyStart = Date.now();
    await enroll(page, "Demonstração fictícia · praticar alemão para viagens");
    await page
      .getByRole("region", { name: "Próxima atividade" })
      .getByRole("button", { name: "Criar primeiro cartão" })
      .click();
    const firstDeck = dialog(page, "Novo baralho");
    await firstDeck
      .getByText("Crie um baralho para guardar seu cartão.")
      .waitFor();
    await page.keyboard.press("Escape");
    await firstDeck.waitFor({ state: "hidden" });
    await navigate(page, "Meus idiomas");
    await page.getByRole("heading", { name: "Currículo de Alemão" }).waitFor();
    await page.getByText("Uso de mit com dativo", { exact: true }).waitFor();
    await page
      .getByRole("heading", { name: "Dimensões de competência" })
      .waitFor();
    await page
      .getByRole("button", { name: "Editar objetivo e nível", exact: true })
      .click();
    const edit = dialog(page, "Editar Alemão");
    await edit
      .getByLabel("Nível autodeclarado", { exact: true })
      .selectOption("A2");
    const language = await responseAfter(
      page,
      "/study-languages/de",
      "PUT",
      () => edit.getByRole("button", { name: "Salvar alterações" }).click(),
    );
    assert.equal((await language.json()).initial_level, "A2");
    await edit.waitFor({ state: "hidden" });
    await auditView(page, "02-idiomas");
    checks.push("Cadastro, login, escolha de alemão e currículo real");
    const title = await noteWithLostResponse(page);
    const deckName = "Baralho fictício · Alemão";
    const deckId = await createDeck(page, deckName);
    const cardId = await recordErrorAndCard(page, deckId);
    await review(page, cardId);
    await conflict(page, deckId, deckName);
    await progress(page);
    const journeySeconds = (Date.now() - journeyStart) / 1000;

    await seedDashboard(page, session.access_token, deckId);
    const overview = await responseAfter(page, "/progress", "GET", () =>
      navigate(page, "Visão geral"),
    );
    assert.equal((await overview.json()).activities.sessions, 7);
    await page
      .getByText("Demonstração fictícia · praticar alemão para viagens")
      .first()
      .waitFor();
    await page.getByRole("region", { name: "Indicadores de estudo" }).waitFor();
    await verifyChart(page);
    await verifyChartTouch(browser, first);
    for (const width of viewportWidths) {
      await capture(page, "dashboard", width);
    }
    checks.push(
      "Telas e diálogos principais sem overflow em 320, 390, 768, 1024, 1280 e 1440 px",
    );
    await verifyLanguageSwitch(page, title);
    await verifySessions(page, first, title);
    await verifyExpiration(context, first);
    console.log(
      JSON.stringify(
        {
          engine,
          browserVersion: browser.version(),
          checks,
          screenshots,
          journeySeconds,
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  const output = sensitive.reduce(
    (message, value) => message.replaceAll(value, "[omitido]"),
    String(error.stack ?? error),
  );
  console.error(output);
  process.exitCode = 1;
});
