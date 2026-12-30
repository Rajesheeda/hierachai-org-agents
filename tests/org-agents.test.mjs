// Checks that the network, the manifest, the page's actions and the permission rules
// work together. Run from the site folder:  node --test "tests/*.test.mjs"
// Uses the real runtime and the real page code, with a scripted model (no LLM calls).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, dispatchToolCall, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import { StubElement } from "./stub_element.mjs";
import { ScriptedModel } from "./scripted_model.mjs";

const NETWORK_NAME = "hierachai_org_network";
const BASE = "http://localhost:8080";
const CALL_BUDGET = 16000;

globalThis.document = StubDocument.fromHtml(await readFile(new URL("../index.html", import.meta.url), "utf8"), `${BASE}/`);
globalThis.Option = StubOption;
const { registerActions } = await import("../site-actions.js");
const { AssistantMount } = await import("../site.js");
const { App } = await import("../js/app.js");
const { OrgData, OrgRules } = await import("../js/org-data.js");
const bridge = await import("../bridge/bridge-actions.js");

async function load() {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  return { config, manifest, network: new AgentNetwork(config, NETWORK_NAME) };
}

const scope = { base: BASE, network: NETWORK_NAME };

async function registry() {
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, scope) });
  return reg;
}

function context(loaded, reg, model, confirm) {
  return {
    network: loaded.network,
    manifest: loaded.manifest,
    actions: reg,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: loaded.network.findFrontMan(),
    history: [],
    llm: model,
    confirmWebsiteActions: confirm,
  };
}

async function toolOf(loaded, ctx, agent, name) {
  const spec = loaded.network.getAgentSpec(agent);
  const table = await buildToolTable(ctx, spec, [], null);
  return table.toolByName.get(`website_${name}`);
}

const approve = async () => true;
const decline = async () => false;

test("network is valid, front agent matches, no demo mode", async () => {
  const loaded = await load();
  assert.deepEqual(validateNetwork(loaded.network).errors, []);
  assert.equal(loaded.network.findFrontMan(), loaded.manifest.networks[0].front_man);
  assert.ok(!JSON.stringify(loaded.config).includes("demo_mode"));
  assert.deepEqual(loaded.manifest.networks[0].sample_queries, loaded.config.metadata.sample_queries);
  assert.equal(loaded.manifest.peer_policy.mode, "closed");
});

test("each department-head agent is scoped to its own department's read only", async () => {
  const loaded = await load();
  const tools = (name) => loaded.network.getAgentSpec(name).tools;
  assert.deepEqual(tools("medical_head_agent"), ["website_read_medical_reports"]);
  assert.deepEqual(tools("nursing_head_agent"), ["website_read_nursing_reports"]);
  assert.deepEqual(tools("operations_head_agent"), ["website_read_operations_reports"]);
  const front = tools("leader_desk_agent");
  for (const dept of ["medical", "nursing", "operations"]) {
    assert.ok(!front.includes(`website_read_${dept}_reports`), "The desk agent must ask the head agents, not read reports itself.");
    assert.ok(front.includes(`${dept}_head_agent`));
  }
});

test("front agent reads the overview through a website tool, within the call budget", async (t) => {
  const loaded = await load();
  const reg = await registry();
  const model = new ScriptedModel([{ tool: "website_get_org_overview", arguments: {} }, { text: "Overview read." }]);
  const ctx = context(loaded, reg, model, approve);
  const result = await runAgent(ctx, ctx.frontMan, "Who is on the team?", null, []);
  assert.ok(model.toolNames(0).includes("website_get_org_overview"));
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.viewer.id, "ceo");
  assert.deepEqual(receipt.result.viewer.mayReadDepartments, ["medical", "nursing", "operations"]);
  assert.match(result.text, /Overview/);
  const sent = model.calls[0];
  const size = sent.messages[0].content.length + JSON.stringify(sent.tools).length;
  t.diagnostic(`One desk-agent call sends ${size} characters.`);
  assert.ok(size <= CALL_BUDGET, `${size} > ${CALL_BUDGET}`);
});

test("a head agent is offered only its own department's tool and reads it", async () => {
  const loaded = await load();
  const reg = await registry();
  const model = new ScriptedModel([{ tool: "website_read_nursing_reports", arguments: {} }, { text: "- Ward A one nurse short Thursday night [R121]" }]);
  const ctx = context(loaded, reg, model, approve);
  await runAgent(ctx, "nursing_head_agent", "Any staffing gaps?", null, []);
  const offered = model.toolNames(0).filter((n) => n.startsWith("website_"));
  assert.deepEqual(offered, ["website_read_nursing_reports"]);
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.result.ok, true);
  assert.ok(receipt.result.reports.some((r) => r.id === "R121"));
  assert.ok(!receipt.result.reports.some((r) => r.id === "R101"), "Nursing read leaked a Medical report.");
});

test("role-based permissions follow the reporting line, set by the page not the model", () => {
  const page = App.page;
  page.setViewer("ceo");
  for (const key of ["medical", "nursing", "operations"]) {
    assert.equal(page.readDepartment(key).ok, true);
  }
  page.setViewer("nursing_head");
  const refused = page.readDepartment("medical");
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /outside the viewer's reporting line/);
  assert.equal(page.readDepartment("nursing").ok, true);
  page.setViewer("ward_a");
  assert.equal(page.readDepartment("nursing").ok, false, "A charge nurse cannot read the whole department.");
  page.setViewer("ceo");
});

test("an outside agent site sees only public items, through the bridge", async () => {
  const defs = [];
  bridge.registerActions({ register: (d) => defs.push(d) });
  assert.deepEqual(defs.map((d) => d.name).sort(), ["get_org_overview", "read_medical_reports", "read_nursing_reports", "read_operations_reports", "verify_sources"].sort());
  for (const d of defs) {
    assert.equal(d.effect, "read");
    assert.equal(d.availability, "bridge");
  }
  const all = [];
  for (const d of defs.filter((x) => x.name.startsWith("read_"))) {
    const result = await d.execute({});
    assert.equal(result.ok, true);
    assert.equal(result.questions, undefined, "Questions must not leave the page.");
    all.push(...result.reports);
  }
  assert.ok(all.length > 0);
  assert.ok(all.every((r) => r.visibility === "public"), "An internal report reached an outside site.");
  const verify = defs.find((d) => d.name === "verify_sources");
  const checked = await verify.execute({ ids: ["R112", "R131"] });
  assert.deepEqual(checked.notConfirmed, ["R131"]);
});

test("verify_sources confirms real, permitted ids only", () => {
  const page = App.page;
  page.setViewer("ceo");
  let result = page.verifySources(["R131", "r141", "R999"]);
  assert.equal(result.confirmed, 2);
  assert.deepEqual(result.notConfirmed, ["R999"]);
  page.setViewer("nursing_head");
  result = page.verifySources(["R131", "R101"]);
  assert.deepEqual(result.notConfirmed, ["R101"]);
  page.setViewer("ceo");
});

test("send_question is hidden without a confirmation handler, and a decline changes nothing", async () => {
  const loaded = await load();
  const reg = await registry();
  const model = new ScriptedModel([]);
  assert.equal(await toolOf(loaded, context(loaded, reg, model, undefined), "leader_desk_agent", "send_question"), undefined);
  const ctx = context(loaded, reg, model, decline);
  const entry = await toolOf(loaded, ctx, "leader_desk_agent", "send_question");
  assert.ok(entry);
  const before = JSON.stringify(App.page.store);
  const receipt = await dispatchToolCall(ctx, entry, { to: "ward_b", question: "Is oxytocin stock enough for the weekend?", dueInHours: 24 }, null, []);
  assert.equal(receipt.status, "cancelled");
  assert.equal(JSON.stringify(App.page.store), before);
});

test("questions that break the rules open no dialog and give the site's reason", async () => {
  const loaded = await load();
  const reg = await registry();
  const ctx = context(loaded, reg, new ScriptedModel([]), AssistantMount.review);
  const entry = await toolOf(loaded, ctx, "leader_desk_agent", "send_question");
  App.page.setViewer("nursing_head");
  const cases = [
    { to: "er_lead", question: "Upward or sideways question" },
    { to: "nursing_head", question: "A question to myself" },
    { to: "ward_a", question: "Hi" },
    { to: "ward_a", question: "Due time too long", dueInHours: 168 * 2 },
  ];
  for (const args of cases) {
    const content = AssistantMount.dialogContent({ action: "send_question", origin: BASE, effect: "irreversible", arguments: args });
    const expected = App.page.checkQuestion(args);
    if (args.dueInHours > 168) {
      // The schema refuses it before the site's check.
      await assert.rejects(dispatchToolCall(ctx, entry, args, null, []), /Invalid arguments/);
      continue;
    }
    assert.ok(content.refusal, JSON.stringify(args));
    assert.equal(content.refusal, expected.reason);
    const dialogs = document.body.children.length;
    await assert.rejects(dispatchToolCall(ctx, entry, args, null, []), { message: content.refusal });
    assert.equal(document.body.children.length, dialogs, "A dialog opened for a refused question.");
  }
  assert.equal(App.page.store.questions.length, 0);
  App.page.setViewer("ceo");
});

test("the dialog shows the recipient, route and due time, and only its confirm button sends", async () => {
  const item = { action: "send_question", origin: BASE, effect: "irreversible", arguments: { to: "ward_b", question: "  Is oxytocin stock enough for the weekend?  ", dueInHours: 24 } };
  const content = AssistantMount.dialogContent(item);
  assert.equal(content.details.To, "Joseph Mathew (Charge Nurse, Maternity Ward B)");
  assert.equal(content.details.Question, "Is oxytocin stock enough for the weekend?");
  assert.equal(content.details.Route, "Dr. Meera Raman → Lakshmi Iyer → Joseph Mathew");
  assert.equal(content.details.Due, "in 24 hours");
  for (const words of Object.values(AssistantMount.DIALOGS.send_question)) {
    assert.ok(!/TODO/.test(words));
  }
  document.provide("#ns-input", [new StubElement("textarea")]);
  const answer = AssistantMount.review([item]);
  const dialog = document.body.children.at(-1);
  assert.equal(dialog.open, true);
  for (const button of dialog.querySelectorAll("button")) {
    if (button.textContent === "Don't send") {
      button.dispatch("click");
    }
  }
  assert.equal(await answer, false);
});

test("an approved question is stored, and the person's reply becomes a checkable source", async () => {
  const loaded = await load();
  const reg = await registry();
  const ctx = context(loaded, reg, new ScriptedModel([]), approve);
  const entry = await toolOf(loaded, ctx, "leader_desk_agent", "send_question");
  App.page.setViewer("ceo");
  const receipt = await dispatchToolCall(ctx, entry, { to: "ward_b", question: "Is oxytocin stock enough for the weekend?", dueInHours: 24 }, null, []);
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.ok, true);
  const id = receipt.result.receipt.id;
  assert.equal(receipt.result.receipt.status, "waiting");
  assert.equal(App.page.getOverview().openQuestions.length, 1);
  assert.equal(App.page.answerQuestion(id, "Yes, 40 vials arrived today.").ok, true);
  const nursing = App.page.readDepartment("nursing");
  const q = nursing.questions.find((x) => x.id === id);
  assert.equal(q.status, "answered");
  assert.equal(q.reply.id, `${id}-A`);
  assert.deepEqual(App.page.verifySources([`${id}-A`]).notConfirmed, []);
  App.page.setViewer("ops_head");
  assert.deepEqual(App.page.verifySources([`${id}-A`]).notConfirmed, [`${id}-A`], "Ops head must not see a nursing reply.");
  App.page.setViewer("ceo");
});

test("sample data is fictional and every report author exists", () => {
  assert.match(OrgData.NOTE, /Fictional/);
  for (const r of OrgData.REPORTS) {
    assert.ok(OrgRules.person(r.author), r.id);
  }
  assert.equal(new Set(OrgData.REPORTS.map((r) => r.id)).size, OrgData.REPORTS.length);
});
