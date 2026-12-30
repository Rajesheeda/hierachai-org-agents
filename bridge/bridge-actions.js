// The reads this site shares with other agent sites, through its action bridge.
// When another site's runtime runs this network, it loads bridge/action-bridge.html in a
// hidden frame on this site's origin, and this module registers the shared reads there.
// They use the same names and inputs as the page's own actions, so the network's
// instructions fit both, but they always read as an outsider: only the reporting line
// and the reports each team marked "public". Internal reports and the questions asked on
// the page never leave the page.
import { OrgData, OrgRules } from "../js/org-data.js";

/**
 * Shares public, outsider-level reads with any calling site.
 */
class BridgeActions {
  /**
   * Every read returns only what the public page could show, so any site may call it.
   */
  static EVERY_SITE = ["*"];

  static NO_QUESTIONS = { questions: [] };

  static registerActions(actions) {
    actions.register(BridgeActions.overviewAction());
    for (const key of Object.keys(OrgData.DEPARTMENTS)) {
      actions.register(BridgeActions.departmentAction(key));
    }
    actions.register(BridgeActions.verifyAction());
  }

  static empty() {
    return { type: "object", properties: {}, additionalProperties: false };
  }

  static overviewAction() {
    return {
      name: "get_org_overview",
      description: "Read the organisation's reporting line (ids, names, titles), today's date and what this demo cannot do, as an outside agent site sees it. The viewer is an outside site: it may read only public items and may not send questions. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: BridgeActions.empty(),
      execute: () => ({
        organisation: OrgData.ORG_NAME,
        note: OrgData.NOTE,
        today: OrgRules.day(new Date()),
        viewer: {
          id: OrgData.EXTERNAL,
          name: "Outside agent site",
          title: "Public access only",
          mayReadDepartments: Object.keys(OrgData.DEPARTMENTS),
          mayAskPeople: [],
          limits: "Only reports marked public. Questions can be sent only from the hospital's own page.",
        },
        people: OrgData.PEOPLE.map((p) => ({ id: p.id, name: p.name, title: p.title, reportsTo: p.reportsTo, department: p.department })),
        departments: Object.entries(OrgData.DEPARTMENTS).map(([k, d]) => ({ key: k, name: d.name, head: OrgRules.personLabel(d.headId) })),
        openQuestions: [],
        notSupported: OrgData.NOT_SUPPORTED,
      }),
    };
  }

  static departmentAction(key) {
    return {
      name: `read_${key}_reports`,
      description: `Read the ${OrgData.DEPARTMENTS[key].name} department's public reports, with source id, author and date, as an outside agent site may see them. Changes nothing.`,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: BridgeActions.empty(),
      execute: () => OrgRules.departmentReports(BridgeActions.NO_QUESTIONS, key, OrgData.EXTERNAL, Date.now()),
    };
  }

  static verifyAction() {
    return {
      name: "verify_sources",
      description: "Check source ids (such as R112) against the public record. Returns for each id whether it exists and is public, with its exact text, author and date. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ids"],
        properties: {
          ids: {
            type: "array",
            minItems: 1,
            maxItems: 40,
            items: { type: "string", minLength: 2, maxLength: 12 },
            description: "Source ids cited in the department answers.",
          },
        },
      },
      execute: (args) => OrgRules.verifySources(BridgeActions.NO_QUESTIONS, OrgData.EXTERNAL, args.ids, Date.now()),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
