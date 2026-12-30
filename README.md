# HierachAI Org Agents – an open agentic website

A digital twin of an organisation, published on the open agentic web. Every leadership
role has its own AI agent. A question goes **down** the reporting line, each
department-head agent reads only what its own team wrote, and a **sourced, validated**
summary comes back **up**. The agent network is a public data file that runs in the
visitor's browser, on the visitor's own LLM key.

The demo uses a fictional organisation, *Tamarind Grove Community Hospital*. All people,
numbers and reports are made up.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)
against the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
(MVP Profile 0.3).

## The agent network

| Agent | Role | Tools |
| --- | --- | --- |
| `leader_desk_agent` (front agent) | The desk agent of whoever the page is "viewing as". Sends the question down, validates the answers, sends questions to people. | `medical_head_agent`, `nursing_head_agent`, `operations_head_agent`, `website_get_org_overview`, `website_verify_sources`, `website_send_question` |
| `medical_head_agent` | Medical Director's agent (Emergency, ICU) | `website_read_medical_reports` only |
| `nursing_head_agent` | Head of Nursing's agent (Ward A, Maternity Ward B) | `website_read_nursing_reports` only |
| `operations_head_agent` | Head of Operations' agent (Pharmacy, Facilities) | `website_read_operations_reports` only |

Site actions (`site-actions.js`, wrapping the page's own functions in `js/app.js`):

| Action | Effect | What it does |
| --- | --- | --- |
| `get_org_overview` | read | Who is viewing, which departments they may read, the reporting line, open questions, today's date, what the demo cannot do |
| `read_medical_reports`, `read_nursing_reports`, `read_operations_reports` | read | One department's reports and question replies, each with a source id, author and date. Refused when the viewer's role may not read that department. |
| `verify_sources` | read | Checks cited source ids against the record and returns their exact text. Used to validate a summary before it goes up. |
| `send_question` | irreversible | Sends a question to someone below the viewer, with a due time. The browser asks the visitor to confirm first. Only the person can reply. |

### Role-based permissions

- **In the network file:** each head agent lists exactly one department read, so the
  runtime offers it no other.
- **In the page code:** `js/org-data.js` decides what a viewer may read from the
  reporting line. The viewer comes from the page's "Viewing as" switch, never from the
  model's arguments, so an agent cannot claim a higher role.
- **For other agent sites:** `bridge/bridge-actions.js` shares the same reads with any
  calling site, but always as an outsider: the reporting line and the reports teams
  marked `public` only. Internal reports and the questions asked on the page never leave
  the page.

## Files

```text
index.html, styles.css, favicon.svg   the page
js/org-data.js                        fictional sample data and the permission rules (no DOM)
js/app.js                             page state, rendering and the page's own forms
site-actions.js                       registers the site actions with the runtime
site.js                               boots the runtime; confirmation dialog for send_question
hierachai_org_network.hocon           network source (HOCON)
hierachai_org_network.network.json    resolved network definition (generated)
agent-manifest.json                   site manifest: network, front agent, router, peer policy, actions
links.json                            peer-network link map (no partners)
agent-mcp.json, .well-known/          discovery files (generated)
bridge/                               action bridge other agent sites load; bridge-actions.js shares public reads
runtime/                              reference browser runtime from the agentic-web repository (Apache 2.0, unchanged)
tests/                                Node tests with the runtime and a scripted model
```

## Network URL

`<site folder>/hierachai_org_network`, for example
`https://<host>/<path>/hierachai_org_network`. Another agent site adds that URL to an
agent's `tools`, and its origin to its own `allowed_peers`. The network then runs in that
site's visitor's browser, on that visitor's model, and gets only the public reads.

## Run it locally

The commands assume a checkout of
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) next to
this folder. From that repository's root:

```shell
node skills/agentify-website/scripts/serve_site.mjs <this folder> --port 8091
```

Open http://127.0.0.1:8091/, expand **⚙ AI model settings**, and connect a provider
(Otari by default; OpenAI, OpenRouter, Groq and others work too). Your messages and the
reports the agents read go to the provider you choose. Your key stays in this browser.
On `localhost` and `127.0.0.1` the runtime also keeps it in a cookie, so use a key with a
low spending limit, and afterwards select **Delete setup** under **Advanced settings** and
close the tab.

`?viewer=nursing_head` (or any person id) opens the page as that person.

## Build and test

```shell
node skills/agentify-website/scripts/build_network.mjs <this folder>/hierachai_org_network.hocon --manifest <this folder>/agent-manifest.json
node --test "<this folder>/tests/*.test.mjs"
node conformance/check_site.mjs http://127.0.0.1:8091/ --local-site
```

## Hosting

Any static host. GitHub Pages sends `Access-Control-Allow-Origin: *` on every file, which
the public agent files need. `.nojekyll` keeps the `.well-known/` folder.

## Limits

- Static site: questions and replies live in this browser's local storage.
- Read actions run without a dialog; only `send_question` asks first.
- The LLM provider must allow browser calls (CORS).
- The network file, instructions included, is public by design.

## License

The site code is © 2026 HierachAI Technologies Pvt Ltd, released under the MIT License
(see `LICENSE`). Third-party code keeps its own licence: `runtime/` and the parts built
from the agentify-website templates (`site.js`, the test stand-ins in `tests/`,
`bridge/action-bridge.html`) come from the agentic-web repository under the Apache
License 2.0; see `runtime/LICENSE.txt`.
