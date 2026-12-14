# Pull request policy

These rules keep `beta` easy to review when bots open many pull requests.

## For bots and automated tools

1. One open pull request per tool, per theme. Do not open a second pull request
   for the same screen or the same fix.
2. Rebase your branch on `beta` before you ask for review. A pull request that
   conflicts with `beta` is not ready.
3. Keep the change small. If a change touches `App.tsx` only through a page
   file, say which page.
4. Add a line to `.Jules/palette.md` or the matching journal when your task uses
   one. Do not rewrite the whole file.

## For reviewers

1. Merge only when Web CI is green (`tsc --noEmit` and `npm run build`).
2. Do not merge a pull request that is behind `beta`. Ask for a rebase instead.
3. If two pull requests do the same work, merge the better one and close the
   other with a comment that names the merge commit.
4. After 14 days without activity the bot marks a pull request as `stale`. It
   closes after 7 more days. Use the `keep-open` label to stop this.

## Branch names

Use `fix/...`, `feat/...` or `chore/...`. Do not push to `beta` directly;
branch protection requires a pull request.
