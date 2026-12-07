<!-- VIBE:BEGIN -->
> [!IMPORTANT]
> This project is connected to AI Studio. Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on AI Studio's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to AI Studio and show up in
> the editor, so keep the branch in a working state.
<!-- VIBE:END -->

## Company details

Company facts (offices, Dubai licence and office address, renewal dates) are in
`docs/bedrijfsgegevens.md`. Use them instead of asking again; keep personal data out of it.

## GOAT API

The GOAT (n8n) endpoints are in `docs/goat-api.md`. The key is the secret `GOAT_API_KEY`; never write it in the repo.

## Imports and heavy jobs

Start PMS imports, backfills and other heavy database jobs only at night (22:00-06:59
Brussels) or after agreement with the user: during the day they slow down the PMS and the site.
The PMS import workflow enforces this; split large jobs into smaller parts with pauses.

This also binds Claude sessions (owner's rule, 7 Dec 2026): never start a heavy workflow or
script by hand between 07:00 and 21:59 Brussels, not even to verify a change. That covers
imports, backfills, rewrites, the blog writer, blog refresh, guides, translations, town texts,
Top 3, SEO and the social planner. Schedule it for the night instead (PMS → Planning, or a
scheduled start after 22:00), or run a small test of at most 3 items. A daytime heavy run only
when the owner explicitly asks for that one run.
