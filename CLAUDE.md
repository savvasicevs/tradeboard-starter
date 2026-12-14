@AGENTS.md

## Deploy
Deploy with `npm run deploy` (Vercel team ssych). Vercel blocks deploys whose commit author is not a team member, so commits must be authored with the team email in `scripts/check-commit-author.mjs`. `npm install` turns on `.githooks/pre-push`, and `predeploy` runs the same check.
