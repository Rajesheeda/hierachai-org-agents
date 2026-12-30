// Fictional sample organisation and the rules that decide who may read what.
//
// Everything in this file is made-up demo data for a hospital that does not exist. It
// has no DOM access, so the page (js/app.js) and the action bridge that other agent
// sites load (bridge/bridge-actions.js) share the same data and the same rules.

/**
 * The sample organisation: people, departments, written reports and public facts.
 */
export class OrgData {
  static ORG_NAME = "Tamarind Grove Community Hospital";

  static NOTE = "Fictional sample organisation for the HierachAI org-hierarchy agent network demo. All people, numbers and reports are made up.";

  /**
   * The reporting line. reportsTo is null only for the top of the organisation.
   */
  static PEOPLE = [
    { id: "ceo", name: "Dr. Meera Raman", title: "Chief Executive Officer", reportsTo: null, department: null },
    { id: "med_dir", name: "Dr. Arjun Pillai", title: "Medical Director", reportsTo: "ceo", department: "medical" },
    { id: "er_lead", name: "Dr. Kavya Rao", title: "Emergency Department Lead", reportsTo: "med_dir", department: "medical" },
    { id: "icu_lead", name: "Dr. Sameer Khan", title: "ICU Lead", reportsTo: "med_dir", department: "medical" },
    { id: "nursing_head", name: "Lakshmi Iyer", title: "Head of Nursing", reportsTo: "ceo", department: "nursing" },
    { id: "ward_a", name: "Priya Das", title: "Charge Nurse, General Ward A", reportsTo: "nursing_head", department: "nursing" },
    { id: "ward_b", name: "Joseph Mathew", title: "Charge Nurse, Maternity Ward B", reportsTo: "nursing_head", department: "nursing" },
    { id: "ops_head", name: "Ravi Shankar", title: "Head of Operations", reportsTo: "ceo", department: "operations" },
    { id: "pharmacy", name: "Anita Joshi", title: "Pharmacy and Stores Lead", reportsTo: "ops_head", department: "operations" },
    { id: "facilities", name: "Imran Sheikh", title: "Facilities and Biomedical Lead", reportsTo: "ops_head", department: "operations" },
  ];

  /**
   * Each department and the person who heads it.
   */
  static DEPARTMENTS = {
    medical: { name: "Medical", headId: "med_dir" },
    nursing: { name: "Nursing", headId: "nursing_head" },
    operations: { name: "Operations", headId: "ops_head" },
  };

  /**
   * Daily written updates, in each person's own words. daysAgo is counted from today, so
   * the demo always looks current. "public" items may be shared with other agent sites;
   * "internal" items stay inside the reporting line.
   */
  static REPORTS = [
    { id: "R091", author: "med_dir", daysAgo: 3, visibility: "internal", text: "Weekly mortality and morbidity review held. No open actions." },
    { id: "R101", author: "er_lead", daysAgo: 1, visibility: "internal", text: "Emergency saw 64 patients yesterday. Average wait to triage 18 minutes. Trolley bays 3 and 4 out of use: their patient monitors are faulty." },
    { id: "R102", author: "er_lead", daysAgo: 0, visibility: "internal", text: "Bay 3 monitor repaired this morning. Bay 4 still waiting for a spare monitor cable from Facilities." },
    { id: "R111", author: "icu_lead", daysAgo: 1, visibility: "internal", text: "ICU at 9 of 12 beds. One ventilator is due for its service on Friday; we can manage with 11 while it is away." },
    { id: "R112", author: "icu_lead", daysAgo: 0, visibility: "public", text: "ICU beds free for transfers today: 3." },
    { id: "R092", author: "nursing_head", daysAgo: 2, visibility: "internal", text: "Recruiting two staff nurses. Interviews are planned for next week." },
    { id: "R121", author: "ward_a", daysAgo: 1, visibility: "internal", text: "Ward A at 28 of 32 beds. Two nurses on leave this week. The float pool covers every shift except Thursday night, which is one nurse short." },
    { id: "R122", author: "ward_a", daysAgo: 0, visibility: "internal", text: "Hand-hygiene audit score this week: 92%." },
    { id: "R131", author: "ward_b", daysAgo: 2, visibility: "internal", text: "Maternity Ward B: 11 deliveries this week. Oxytocin stock is low. Requested from Pharmacy on Monday, not received yet." },
    { id: "R132", author: "ward_b", daysAgo: 0, visibility: "public", text: "Maternity visiting hours this week: 4 pm to 7 pm, one visitor per mother." },
    { id: "R093", author: "ops_head", daysAgo: 2, visibility: "internal", text: "This month's power bill is 6% above last month, mainly from generator test runs." },
    { id: "R141", author: "pharmacy", daysAgo: 1, visibility: "internal", text: "Oxytocin order placed with the supplier. Delivery expected in two days. IV paracetamol stock normal." },
    { id: "R142", author: "pharmacy", daysAgo: 0, visibility: "internal", text: "Monthly expiry check done. 14 items removed from stores." },
    { id: "R151", author: "facilities", daysAgo: 1, visibility: "internal", text: "Spare monitor cable for Emergency bay 4 ordered. It arrives tomorrow." },
    { id: "R152", author: "facilities", daysAgo: 0, visibility: "internal", text: "Backup generator test passed. Lift 2 under maintenance until Wednesday." },
    { id: "R153", author: "facilities", daysAgo: 0, visibility: "public", text: "Visitor parking: Gate 2 is closed for repairs. Please use Gate 1." },
  ];

  /**
   * Things this demo cannot do, so the agents can say so plainly.
   */
  static NOT_SUPPORTED = [
    "approving payments, leave, rosters or purchases",
    "reading patient medical records",
    "contacting patients or families",
    "sending email, SMS or messaging-app notifications (questions go only to the in-page inbox)",
    "predicting future numbers",
    "data from any real hospital or system (this is fictional sample data)",
  ];

  /**
   * The id of the pseudo-viewer used when another agent site calls this network.
   */
  static EXTERNAL = "external";
}

/**
 * The organisation's rules: the reporting line, permissions, dates and the question check.
 * Functions take the store (questions asked on the page) and the clock as arguments, so the
 * page and the bridge apply the same rules.
 */
export class OrgRules {
  static DAY_MS = 24 * 60 * 60 * 1000;

  static person(id) {
    return OrgData.PEOPLE.find((p) => p.id === id) || null;
  }

  static personIds() {
    return OrgData.PEOPLE.map((p) => p.id);
  }

  /**
   * Everyone who can receive a question: all but the top of the organisation, since
   * questions only travel down.
   */
  static recipientIds() {
    return OrgData.PEOPLE.filter((p) => p.reportsTo).map((p) => p.id);
  }

  /**
   * The person's managers, nearest first.
   */
  static managers(id) {
    const chain = [];
    let current = OrgRules.person(id);
    while (current && current.reportsTo) {
      chain.push(current.reportsTo);
      current = OrgRules.person(current.reportsTo);
    }
    return chain;
  }

  /**
   * True when the viewer is the person or one of the person's managers.
   */
  static inLine(viewerId, personId) {
    return viewerId === personId || OrgRules.managers(personId).includes(viewerId);
  }

  /**
   * Everyone the viewer may read: themselves and everyone below them.
   */
  static visiblePeople(viewerId) {
    return OrgData.PEOPLE.filter((p) => OrgRules.inLine(viewerId, p.id)).map((p) => p.id);
  }

  /**
   * The departments the viewer may read in full.
   */
  static visibleDepartments(viewerId) {
    return Object.keys(OrgData.DEPARTMENTS).filter((key) =>
      OrgRules.inLine(viewerId, OrgData.DEPARTMENTS[key].headId));
  }

  static personLabel(id) {
    const p = OrgRules.person(id);
    return p ? `${p.name} (${p.title})` : id;
  }

  /**
   * A date in the two forms the agents use.
   */
  static day(date) {
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const label = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    return { iso, label };
  }

  static dateTime(ms) {
    return new Date(ms).toLocaleString("en-US", {
      weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });
  }

  static reportDate(report, now) {
    const date = new Date(now - report.daysAgo * OrgRules.DAY_MS);
    return OrgRules.day(date);
  }

  /**
   * One report as the agents and the page read it.
   */
  static reportView(report, now) {
    const author = OrgRules.person(report.author);
    const date = OrgRules.reportDate(report, now);
    return {
      id: report.id,
      author: author.name,
      role: author.title,
      date: date.iso,
      dateLabel: date.label,
      visibility: report.visibility,
      text: report.text,
    };
  }

  /**
   * A question as the agents and the page read it, with its overdue flag and any reply.
   */
  static questionView(q, now) {
    const view = {
      id: q.id,
      from: OrgRules.personLabel(q.from),
      to: OrgRules.personLabel(q.to),
      toId: q.to,
      question: q.text,
      asked: OrgRules.dateTime(q.askedAt),
      due: OrgRules.dateTime(q.dueAt),
      status: q.status === "answered" ? "answered" : (now > q.dueAt ? "overdue" : "waiting"),
    };
    if (q.status === "answered") {
      view.reply = { id: `${q.id}-A`, text: q.answer, answered: OrgRules.dateTime(q.answeredAt) };
    }
    return view;
  }

  /**
   * Everything a department has reported that the viewer may read. An outside agent site
   * (viewer "external") gets only the public items.
   */
  static departmentReports(store, key, viewerId, now) {
    const dept = OrgData.DEPARTMENTS[key];
    if (!dept) {
      return { ok: false, reason: `There is no department "${key}".` };
    }
    const external = viewerId === OrgData.EXTERNAL;
    if (!external && !OrgRules.inLine(viewerId, dept.headId)) {
      const viewer = OrgRules.person(viewerId);
      return {
        ok: false,
        reason: `Permission refused: ${viewer ? viewer.title : "this viewer"} cannot read ${dept.name} department reports, because they are outside the viewer's reporting line.`,
      };
    }
    const members = OrgData.PEOPLE.filter((p) => p.department === key);
    const memberIds = members.map((p) => p.id);
    const reports = OrgData.REPORTS
      .filter((r) => memberIds.includes(r.author))
      .filter((r) => !external || r.visibility === "public")
      .map((r) => OrgRules.reportView(r, now));
    const result = {
      ok: true,
      department: dept.name,
      head: OrgRules.personLabel(dept.headId),
      readAs: external ? "an outside agent site (public items only)" : OrgRules.personLabel(viewerId),
      today: OrgRules.day(new Date(now)),
      team: members.map((p) => ({ id: p.id, name: p.name, title: p.title, reportsTo: p.reportsTo })),
      reports,
    };
    if (!external) {
      result.questions = store.questions
        .filter((q) => memberIds.includes(q.to))
        .map((q) => OrgRules.questionView(q, now));
    }
    return result;
  }

  /**
   * Check cited source ids against the record. Only ids the viewer may read are confirmed,
   * with the exact text, so a summary can be validated before it goes up.
   */
  static verifySources(store, viewerId, ids, now) {
    const external = viewerId === OrgData.EXTERNAL;
    const results = [];
    for (const raw of ids) {
      const id = String(raw).trim().toUpperCase();
      const report = OrgData.REPORTS.find((r) => r.id === id);
      if (report) {
        const allowed = external ? report.visibility === "public" : OrgRules.inLine(viewerId, report.author);
        results.push(allowed
          ? { id, found: true, ...OrgRules.reportView(report, now) }
          : { id, found: false, why: "outside the viewer's permissions" });
        continue;
      }
      const reply = external ? null : store.questions.find((q) => `${q.id}-A` === id && q.status === "answered");
      if (reply && OrgRules.inLine(viewerId, reply.to)) {
        results.push({ id, found: true, author: OrgRules.person(reply.to).name, text: reply.answer, date: OrgRules.dateTime(reply.answeredAt) });
        continue;
      }
      results.push({ id, found: false, why: "no such source" });
    }
    return {
      ok: true,
      confirmed: results.filter((r) => r.found).length,
      notConfirmed: results.filter((r) => !r.found).map((r) => r.id),
      sources: results,
    };
  }

  /**
   * The read-only check every question goes through, from the page form or an agent.
   */
  static checkQuestion(viewerId, args, now) {
    const to = OrgRules.person(args.to);
    if (!to) {
      return { ok: false, field: "to", reason: `There is no person with id "${args.to}".` };
    }
    if (args.to === viewerId) {
      return { ok: false, field: "to", reason: "You cannot send a question to yourself." };
    }
    if (!OrgRules.managers(args.to).includes(viewerId)) {
      const viewer = OrgRules.person(viewerId);
      return {
        ok: false,
        field: "to",
        reason: `Questions travel down the reporting line only. ${to.name} does not report to ${viewer ? viewer.name : "the viewer"}.`,
      };
    }
    const text = typeof args.question === "string" ? args.question.trim() : "";
    if (text.length < 5) {
      return { ok: false, field: "question", reason: "Write the question in at least 5 characters." };
    }
    if (text.length > 400) {
      return { ok: false, field: "question", reason: "Keep the question under 400 characters." };
    }
    const hours = args.dueInHours === undefined ? 48 : args.dueInHours;
    if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
      return { ok: false, field: "dueInHours", reason: "The due time must be a whole number of hours from 1 to 168." };
    }
    return {
      ok: true,
      to: to.id,
      toLabel: OrgRules.personLabel(to.id),
      text,
      hours,
      dueAt: now + hours * 60 * 60 * 1000,
      route: [viewerId, ...OrgRules.managers(to.id).filter((m) => OrgRules.managers(viewerId).indexOf(m) === -1 && m !== viewerId).reverse(), to.id]
        .map((id) => OrgRules.person(id).name)
        .join(" → "),
    };
  }
}
