// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method the page's own controls use (js/app.js). Permission checks
// live in js/org-data.js and read "who is viewing" from the page, never from the model's
// arguments, so an agent cannot claim a higher role.
import { App } from "./js/app.js";
import { OrgRules } from "./js/org-data.js";

/**
 * Describes the page's operations as actions the agents can call.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.overviewAction());
    actions.register(SiteActions.departmentAction("medical", "Medical (Emergency and ICU)"));
    actions.register(SiteActions.departmentAction("nursing", "Nursing (General Ward A and Maternity Ward B)"));
    actions.register(SiteActions.departmentAction("operations", "Operations (Pharmacy and stores, Facilities and biomedical)"));
    actions.register(SiteActions.verifyAction());
    actions.register(SiteActions.questionAction());
  }

  static empty() {
    return { type: "object", properties: {}, additionalProperties: false };
  }

  static overviewAction() {
    return {
      name: "get_org_overview",
      description: "Read who the page is viewing as, which departments they may read, the people they may ask, the reporting line (ids, names, titles), open questions, today's date and what this demo cannot do. Call it first in every turn. Changes nothing.",
      effect: "read",
      inputSchema: SiteActions.empty(),
      execute: () => App.page.getOverview(),
    };
  }

  static departmentAction(key, label) {
    return {
      name: `read_${key}_reports`,
      description: `Read the ${label} department's written reports and the questions sent to its people, with their replies, as the current viewer may see them. Each item has a source id (such as R101 or Q1-A), author and date. Returns ok false with the reason when the viewer's role may not read this department. Changes nothing.`,
      effect: "read",
      inputSchema: SiteActions.empty(),
      execute: () => App.page.readDepartment(key),
    };
  }

  static verifyAction() {
    return {
      name: "verify_sources",
      description: "Validate a summary before it goes up: check source ids (such as R131 or Q2-A) against the record. Returns for each id whether it exists and the viewer may read it, with its exact text, author and date. Changes nothing.",
      effect: "read",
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
      execute: (args) => App.page.verifySources(args.ids),
    };
  }

  static questionAction() {
    return {
      name: "send_question",
      description: "Send a question down the reporting line to one person below the viewer. It lands in that person's inbox on this page with a due time; only that person can reply. Call it only when the visitor asks to send or ask someone something. Use a person id from website_get_org_overview. The browser asks the visitor to confirm first. Returns the receipt with the question id, or ok false with the reason.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["to", "question"],
        properties: {
          to: {
            type: "string",
            enum: SiteActions.personIds(),
            description: "Person id of the recipient, from website_get_org_overview.",
          },
          question: {
            type: "string",
            minLength: 1,
            maxLength: 500,
            description: "The question in plain words, as the visitor wants it asked.",
          },
          dueInHours: {
            type: "integer",
            minimum: 1,
            maximum: 168,
            description: "Hours until the reply is due. Use 48 if the visitor gave none.",
          },
        },
      },
      execute: (args) => App.page.sendQuestion(args),
    };
  }

  static personIds() {
    return OrgRules.recipientIds();
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
