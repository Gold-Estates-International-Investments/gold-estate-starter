---
name: xms-messenger
description: Connect this project to XMS Messenger, the central WhatsApp hub of XMS. Use when the user wants this app to send WhatsApp messages or templates, register new leads (which notifies staff on WhatsApp), show WhatsApp conversations, or receive incoming WhatsApp messages. Triggers: "voeg WhatsApp toe", "koppel aan XMS Messenger", "stuur een WhatsApp", "nieuwe lead melden", "toon gesprekken".
---

# XMS Messenger

XMS Messenger is a separate app (the hub) that owns the WhatsApp connection for all XMS projects. It holds the Meta token, receives the Meta webhook and stores every message. **This project never talks to Meta directly**: it calls the hub's REST API with its own project key.

## Golden rules

1. **Server-side only.** The project key is a secret. Call the hub only from server code (TanStack Start `createServerFn` handlers or server routes), never from components or browser code.
2. **Secrets, not code.** Read `XMS_HUB_URL` and `XMS_PROJECT_KEY` from `process.env` inside handlers. Never hardcode them, never commit them, never prefix them with `VITE_`.
3. **No direct Meta / WhatsApp calls, no WhatsApp tokens in this project.**
4. **WhatsApp's 24-hour rule.** Free text only reaches someone who wrote to the business in the last 24h (`contact.serviceWindowEndsAt` is set). Otherwise send an approved template. The hub answers `409 window_closed` when text is not allowed: handle it by offering a template.
5. Phone numbers in E.164 (`+32470123456`). The hub normalizes `0032…` too.

## Setup in this project

1. Client lives at `src/server/xms-messenger.ts` (installed). Do not modify the API calls; extend around it.
2. Wizard at `src/routes/xms-setup.tsx` (installed). The user opens `/xms-setup`, clicks **Verbinden met XMS Messenger**, picks the project in XMS Messenger, and comes back with a new key plus step-by-step instructions for Secrets.
3. The wizard asks for these Secrets (AI Studio: More → Cloud → Secrets):
   - `XMS_HUB_URL` — the hub's base URL, no trailing slash
   - `XMS_PROJECT_KEY` — starts with `xms_`
   - `XMS_FORWARD_SECRET` — only if the app should receive incoming messages
4. Verify: the wizard's **Controleren** button calls the hub with the key and shows the project name.
5. Inbox at `src/routes/whatsapp.tsx` (installed): the project's own WhatsApp inbox. Staff log in with the XMS Messenger password (no extra Secret).

## Common tasks

### A new lead comes in

Call `xms.newLead()` from the server function that handles the form submit, after saving the lead. Always wrapped in try/catch so a hub outage never breaks the form. Send `data.current_location` from `describeVisitor(getRequest(), { timezone, onSiteTimezones })` and form fields such as `interest` in `data` too.

### Send a message

```ts
const convo = await xms.conversation(phone);
if (convo.contact?.serviceWindowEndsAt) await xms.sendText(phone, text, { sentBy: userName });
else await xms.sendTemplate(phone, { name: "welkom_lead_nl", language: "nl", params: [firstName, projectName] });
```

List usable templates with `xms.templates()` (only `status === "APPROVED"`).

### Show the conversation with a lead

`xms.conversation(phone)` returns `{ contact, messages, leads }`, oldest message first. Poll every 5–10 s while the screen is open, or use forwarded events.

### Receive incoming messages in this app (optional)

Create a server route `src/routes/api/xms-events.ts` using `readXmsEvent(request)`; return 401 when it returns null. Ask the user to enter the URL in XMS Messenger → Projecten → Doorsturen, and to put the forward secret in `XMS_FORWARD_SECRET`.

## API reference

All endpoints: base `${XMS_HUB_URL}/api/v1`, header `X-Project-Key`. Errors are `{ "error": { "code", "message" } }`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/project` | Connection test |
| POST | `/leads` | New lead + staff notifications. Body: `name?`, `phone`, `email?`, `source?`, `externalRef?`, `data?`, `notifyStaff?` (default true), `sendWelcome?` |
| POST | `/messages` | Send. Body: `to`, and `text` **or** `template: { name, language, params[] }`, `name?`, `sentBy?` |
| GET | `/messages?since=ISO&limit=100` | Recent messages of the project |
| GET | `/conversations/{phone}` | One conversation |
| GET | `/templates` | WhatsApp templates of the project's account |

Error codes to handle: `unauthorized` (401), `window_closed` (409, use a template), `no_sender` (409), `send_failed` (502), `invalid_body` (400).
