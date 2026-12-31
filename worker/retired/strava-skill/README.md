# strava-skill (retired)

A Cloudflare Worker that let a Claude artifact (a small web app inside a Claude chat) sign a user in to Strava and read their activities. It was an MCP server, the kind of service Claude calls for tools. The experiment failed in March 2026 because artifacts could not reach the Worker: their sandbox blocked requests to other domains, and Claude's API passed along only MCP servers from its connector directory.

`worker.js` is the last deployed version, kept as a record. It ran at `strava-skill.austegard.workers.dev` from 2026-03-22 to 2026-12-31, when the Worker and `strava-skill-tokens`, the key-value store for its login tokens, were deleted. The Participation Awards app on aeyu.io signs in through a different Worker, in [`worker/`](../../).

Do not redeploy `worker.js` as it is. It has two security faults:

- `/auth/callback` stores the Strava tokens under the `state` value in the URL, and anyone who knows that value can use them. Someone who gets you to approve a login link they made can therefore read your activities. To fix it, tie `state` to the browser that started the login, for example with a cookie.
- The callback page inserts the `error` parameter into its HTML, so a crafted link can run script on that page. To fix it, escape the value.

To run, the Worker needs a KV binding named `TOKENS`, the secrets `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET`, and a page at `https://aeyu.io/skill-callback.html` that forwards Strava's `code` and `state` to `/auth/callback`. That page is in this repository's git history, last present in commit `008ba35`.
