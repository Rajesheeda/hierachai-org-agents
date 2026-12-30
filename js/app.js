// The page: org chart, "viewing as" switch, the question inbox and the page's own forms.
// The assistant's site actions (site-actions.js) call the same OrgPage methods as the
// page's buttons, so people and agents follow one set of rules.
import { OrgData, OrgRules } from "./org-data.js";

/**
 * Holds the page state and renders it. One instance, exported as App.page.
 */
export class OrgPage {
  static STORAGE_KEY = "hierachai-org-demo-v1";

  constructor() {
    this.store = OrgPage.loadStore();
    this.viewerId = "ceo";
    this.lastNotice = "";
  }

  // ---------- state ----------

  static emptyStore() {
    return { version: 0, nextQuestion: 1, questions: [] };
  }

  /**
   * Questions live in this browser only (localStorage), so the demo survives a reload.
   */
  static loadStore() {
    try {
      const raw = globalThis.localStorage ? localStorage.getItem(OrgPage.STORAGE_KEY) : null;
      const data = raw ? JSON.parse(raw) : null;
      if (data && Array.isArray(data.questions)) {
        return data;
      }
    } catch (error) {
      console.warn("Could not read saved demo questions", error);
    }
    return OrgPage.emptyStore();
  }

  save() {
    try {
      if (globalThis.localStorage) {
        localStorage.setItem(OrgPage.STORAGE_KEY, JSON.stringify(this.store));
      }
    } catch (error) {
      console.warn("Could not save demo questions", error);
    }
  }

  now() {
    return Date.now();
  }

  /**
   * The overview the assistant reads first: who is viewing, what they may see, the
   * reporting line and the open questions. No report text: that comes from the
   * department reads, which apply the permission check.
   */
  getOverview() {
    const now = this.now();
    const visible = OrgRules.visiblePeople(this.viewerId);
    return {
      organisation: OrgData.ORG_NAME,
      note: OrgData.NOTE,
      today: OrgRules.day(new Date(now)),
      viewer: {
        id: this.viewerId,
        name: OrgRules.person(this.viewerId).name,
        title: OrgRules.person(this.viewerId).title,
        mayReadDepartments: OrgRules.visibleDepartments(this.viewerId),
        mayAskPeople: visible.filter((id) => id !== this.viewerId),
      },
      people: OrgData.PEOPLE.map((p) => ({
        id: p.id,
        name: p.name,
        title: p.title,
        reportsTo: p.reportsTo,
        department: p.department,
      })),
      departments: Object.entries(OrgData.DEPARTMENTS).map(([key, d]) => ({
        key,
        name: d.name,
        head: OrgRules.personLabel(d.headId),
      })),
      openQuestions: this.store.questions
        .filter((q) => visible.includes(q.to) && q.status !== "answered")
        .map((q) => OrgRules.questionView(q, now)),
      notSupported: OrgData.NOT_SUPPORTED,
      version: this.store.version,
    };
  }

  readDepartment(key) {
    return OrgRules.departmentReports(this.store, key, this.viewerId, this.now());
  }

  verifySources(ids) {
    return OrgRules.verifySources(this.store, this.viewerId, ids, this.now());
  }

  checkQuestion(args) {
    return OrgRules.checkQuestion(this.viewerId, args, this.now());
  }

  /**
   * Put a question in a team member's inbox on this page. Refuses, without changing
   * anything, when the check fails.
   */
  sendQuestion(args) {
    const check = this.checkQuestion(args);
    if (!check.ok) {
      return check;
    }
    const id = `Q${this.store.nextQuestion}`;
    const question = {
      id,
      from: this.viewerId,
      to: check.to,
      text: check.text,
      askedAt: this.now(),
      dueAt: check.dueAt,
      status: "waiting",
    };
    this.store.questions.push(question);
    this.store.nextQuestion += 1;
    this.store.version += 1;
    this.save();
    this.lastNotice = `Question ${id} sent to ${check.toLabel}. Route: ${check.route}.`;
    this.render();
    return {
      ok: true,
      receipt: OrgRules.questionView(question, this.now()),
      route: check.route,
      note: "The person answers in their own inbox on this page. Agents never answer for a person.",
    };
  }

  /**
   * The team member's own reply, typed on the page. Not an agent tool: only people answer.
   */
  answerQuestion(id, text) {
    const q = this.store.questions.find((item) => item.id === id);
    const answer = typeof text === "string" ? text.trim() : "";
    if (!q) {
      return { ok: false, reason: `There is no question ${id}.` };
    }
    if (q.status === "answered") {
      return { ok: false, reason: `${id} is already answered.` };
    }
    if (answer.length < 2) {
      return { ok: false, reason: "Write a reply first." };
    }
    q.status = "answered";
    q.answer = answer.slice(0, 600);
    q.answeredAt = this.now();
    this.store.version += 1;
    this.save();
    this.lastNotice = `${OrgRules.person(q.to).name} replied to ${id}.`;
    this.render();
    return { ok: true };
  }

  setViewer(id) {
    if (!OrgRules.person(id)) {
      return { ok: false, reason: `Unknown person ${id}.` };
    }
    this.viewerId = id;
    this.lastNotice = "";
    this.render();
    return { ok: true };
  }

  resetDemo() {
    this.store = OrgPage.emptyStore();
    this.save();
    this.lastNotice = "Demo questions cleared.";
    this.render();
  }

  // ---------- rendering ----------

  static el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "className") {
        node.className = value;
      } else if (key === "text") {
        node.textContent = value;
      } else {
        node.setAttribute(key, value);
      }
    }
    for (const child of children) {
      if (child) {
        node.append(child);
      }
    }
    return node;
  }

  mount() {
    this.viewerSelect = document.querySelector("#viewer");
    this.chart = document.querySelector("#org-chart");
    this.inbox = document.querySelector("#inbox-list");
    this.askForm = document.querySelector("#ask-form");
    this.askTo = document.querySelector("#ask-to");
    this.askText = document.querySelector("#ask-text");
    this.askHours = document.querySelector("#ask-hours");
    this.askError = document.querySelector("#ask-error");
    this.notice = document.querySelector("#page-notice");
    this.viewerNote = document.querySelector("#viewer-note");

    for (const p of OrgData.PEOPLE) {
      this.viewerSelect.append(OrgPage.el("option", { value: p.id, text: `${p.name} – ${p.title}` }));
    }
    // A link such as ?viewer=nursing_head opens the page as that person.
    const asked = new URLSearchParams(location.search).get("viewer");
    if (asked && OrgRules.person(asked)) {
      this.viewerId = asked;
    }
    this.viewerSelect.value = this.viewerId;
    this.viewerSelect.addEventListener("change", () => this.setViewer(this.viewerSelect.value));
    this.askForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.sendQuestion({
        to: this.askTo.value,
        question: this.askText.value,
        dueInHours: Number(this.askHours.value),
      });
      if (result.ok) {
        this.askText.value = "";
        this.askError.textContent = "";
      } else {
        this.askError.textContent = result.reason;
      }
    });
    document.querySelector("#reset-demo").addEventListener("click", () => this.resetDemo());
    this.render();
  }

  render() {
    if (!this.chart) {
      return;
    }
    const now = this.now();
    const visible = OrgRules.visiblePeople(this.viewerId);
    const viewer = OrgRules.person(this.viewerId);
    this.viewerNote.textContent = `${viewer.name} can read ${visible.length - 1 === 0 ? "only their own reports" : `the reports of ${visible.length - 1} people below them`}. Everything else stays hidden from them and from their agents.`;
    this.notice.textContent = this.lastNotice;
    this.notice.hidden = !this.lastNotice;

    // Org chart, top down.
    this.chart.replaceChildren(this.renderPerson("ceo", visible, now));

    // Ask form: only people below the viewer.
    this.askTo.replaceChildren();
    for (const id of visible.filter((v) => v !== this.viewerId)) {
      this.askTo.append(OrgPage.el("option", { value: id, text: OrgRules.personLabel(id) }));
    }
    const canAsk = this.askTo.options.length > 0;
    this.askForm.querySelector("button").disabled = !canAsk;
    this.askTo.disabled = !canAsk;

    // Inbox: questions to or from people the viewer can see, or sent to the viewer.
    const items = this.store.questions.filter((q) => visible.includes(q.to) || q.to === this.viewerId);
    this.inbox.replaceChildren();
    if (!items.length) {
      this.inbox.append(OrgPage.el("li", { className: "empty", text: "No questions yet. Ask one below, or ask the assistant to send one." }));
    }
    for (const q of items.slice().reverse()) {
      this.inbox.append(this.renderQuestion(q, now));
    }
  }

  renderPerson(id, visible, now) {
    const p = OrgRules.person(id);
    const canRead = visible.includes(id);
    const card = OrgPage.el("div", { className: `person${canRead ? "" : " locked"}${id === this.viewerId ? " me" : ""}` });
    card.append(
      OrgPage.el("p", { className: "person-name", text: p.name }),
      OrgPage.el("p", { className: "person-title", text: p.title }),
    );
    const reports = OrgData.REPORTS.filter((r) => r.author === id);
    if (canRead && reports.length) {
      const latest = reports.slice().sort((a, b) => a.daysAgo - b.daysAgo)[0];
      const view = OrgRules.reportView(latest, now);
      card.append(OrgPage.el("p", { className: "person-report", text: `${view.id} · ${view.dateLabel}: ${view.text}` }));
    } else if (!canRead) {
      card.append(OrgPage.el("p", { className: "person-report", text: "🔒 Outside your reporting line" }));
    }
    const open = this.store.questions.filter((q) => q.to === id && q.status !== "answered").length;
    if (open && canRead) {
      card.append(OrgPage.el("p", { className: "badge", text: `${open} open question${open > 1 ? "s" : ""}` }));
    }
    const node = OrgPage.el("li", {}, card);
    const children = OrgData.PEOPLE.filter((c) => c.reportsTo === id);
    if (children.length) {
      const list = OrgPage.el("ul");
      for (const c of children) {
        list.append(this.renderPerson(c.id, visible, now));
      }
      node.append(list);
    }
    return id === "ceo" ? OrgPage.el("ul", { className: "tree" }, node) : node;
  }

  renderQuestion(q, now) {
    const view = OrgRules.questionView(q, now);
    const item = OrgPage.el("li", { className: `question ${view.status}` });
    item.append(
      OrgPage.el("p", { className: "q-head", text: `${view.id} · ${view.status.toUpperCase()} · due ${view.due}` }),
      OrgPage.el("p", { className: "q-route", text: `From ${view.from} to ${view.to}` }),
      OrgPage.el("p", { className: "q-text", text: view.question }),
    );
    if (view.reply) {
      item.append(OrgPage.el("p", { className: "q-reply", text: `Reply ${view.reply.id} (${view.reply.answered}): ${view.reply.text}` }));
      return item;
    }
    // In the real product each person answers in their own inbox. Here the page lets you
    // play that person, so the demo works in one browser tab.
    const form = OrgPage.el("form", { className: "reply-form" });
    const label = OrgPage.el("label", { for: `reply-${q.id}`, text: `Reply as ${OrgRules.person(q.to).name}` });
    const input = OrgPage.el("input", { id: `reply-${q.id}`, maxlength: "600", autocomplete: "off" });
    const button = OrgPage.el("button", { type: "submit", text: "Send reply" });
    const error = OrgPage.el("span", { className: "form-error", role: "alert" });
    form.append(label, input, button, error);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.answerQuestion(q.id, input.value);
      if (!result.ok) {
        error.textContent = result.reason;
      }
    });
    item.append(form);
    return item;
  }
}

/**
 * The page object, shared by the page, site.js and site-actions.js.
 */
export class App {
  static page = new OrgPage();
}

// Mount only in a browser. Node tests import this module with a DOM stand-in.
if (typeof window !== "undefined" && document.querySelector("#org-chart")) {
  App.page.mount();
}
