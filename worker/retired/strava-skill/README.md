# strava-skill (retired)

Source of a Cloudflare Worker that ran at `strava-skill.austegard.workers.dev` from 2026-03-22 to 2026-12-31. The Worker and its KV namespace, `strava-skill-tokens`, have been deleted. `worker.js` is the last deployed version, kept as a record.

It was an MCP server that signed a user in to Strava and read their activities for a Claude artifact. The artifact could not reach it: the artifact sandbox blocks requests to other domains, and Claude's API passed along only MCP servers from its connector directory. The app at aeyu.io never used it.

Do not redeploy `worker.js` as it is. It has two security faults:

- `/auth/callback` stores the Strava tokens under whatever `state` value the URL carries. Someone who gets you to approve a login link they made can then read your activities. A fix ties `state` to the browser that started the login, for example with a cookie.
- The callback page inserts the `error` parameter into its HTML without escaping it, so a crafted link can run script on that page.

The Worker also needed `skill-callback.html` at the root of this site, which passed Strava's redirect on to it. That page has been removed.
