<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Project rules

- Chat answers stream from the `/api/chat` server route (`src/routes/api/chat.ts` → `chat.server.ts`) as one JSON event per line, read by `src/lib/chat-client.ts`; the model call, prompt and `LOVABLE_API_KEY` stay server-side. Why: keys and prompts must never reach the browser, and a server route can stream a response.
- Answer-text cleanup (link removal, holding back unfinished text while streaming) lives in the pure `src/lib/respuesta.ts`, tested in `src/test/respuesta.test.ts`. Why: partial text must never show the no-answer keyword or broken links.
- Privacy masking, high-impact detection and the source notice live as pure functions in `src/lib/privacidad.ts`, tested in `src/test/privacidad.test.ts`. Why: browser and server share one tested set of rules.
- The chat shell is sized and positioned from `useKeyboardViewport` (`src/hooks/use-keyboard-viewport.ts`, based on `window.visualViewport`), with `h-dvh` only as the pre-hydration fallback. Why: iOS does not shrink the page when the on-screen keyboard opens, so CSS units alone leave the composer hidden.
- Per the explicit temporary OpenRouter request, `busqueda.server.ts` keeps Lovable's native search and original citations, while `openrouter.server.ts` generates exclusively with the single exact `:free` slug in `OPENROUTER_MODEL` after verifying zero-priced endpoint tags, with provider allowlisting, zero max prices and no fallback; retain `ERNIE_MODEL` and `MUSE_EMBER_MODEL` for manual restoration only. Why: preserve evidence provenance and prevent paid substitutions without changing NDJSON or UI.
