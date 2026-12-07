# GOAT API (n8n webhooks)

**GOAT dashboard (login for the sales team): https://goldestate.salesgoat.ai/** (since 5 Dec 2026;
the old gold-estates.vercel.app is gone).

Source: the Google Doc "GOAT API for GOLD" (shared by Bruno, 25 Nov 2026). Saved here so the
endpoints are at hand. **The API key is never stored in the repository**: it lives in the AI
Studio secret `GOAT_API_KEY`. Each URL below has its own secret/env name (in brackets) so it
can change without a code change.

All calls: header `Authorization: Bearer <GOAT_API_KEY>`; POST bodies are JSON
(`Content-Type: application/json`). Base: `https://n8n.srv1410779.hstgr.cloud/webhook/`.

| Name (env)                     | Method | URL                                                                                         |
| ------------------------------ | ------ | ------------------------------------------------------------------------------------------- |
| `GOAT_ALL_LEADS_URL`           | GET    | `https://n8n.srv1410779.hstgr.cloud/webhook/get-all-leads`                                  |
| `GOAT_ADD_CONTACT_URL`         | POST   | `https://n8n.srv1410779.hstgr.cloud/webhook/add-contact`                                    |
| `GOAT_ADD_CONTACT_NO_USER_URL` | POST   | (URL not given in the doc; same body as add-contact with `assign_to: null` and a `team_id`) |
| `GOAT_FIND_CONTACT_URL`        | POST   | `https://n8n.srv1410779.hstgr.cloud/webhook/find-contact`                                   |
| `GOAT_CALLBACK_URL`            | POST   | `https://n8n.srv1410779.hstgr.cloud/webhook/add-callback`                                   |
| `GOAT_CREATE_USER_URL`         | POST   | `https://n8n.srv1410779.hstgr.cloud/webhook/create-user`                                    |
| `GOAT_TEAMS_URL`               | GET    | `https://n8n.srv1410779.hstgr.cloud/webhook/teams`                                          |
| `GOAT_UPDATE_CONTACT_URL`      | POST   | `https://n8n.srv1410779.hstgr.cloud/webhook/update-contact`                                 |
| `GOAT_GET_USERS_URL`           | GET    | `https://n8n.srv1410779.hstgr.cloud/webhook/get-all-users`                                  |
| `GOAT_UPDATE_USERS_URL`        | POST   | `https://n8n.srv1410779.hstgr.cloud/webhook/update-user`                                    |

## Bodies

**Add / upsert contact** (`add-contact`)

```json
{
  "name": "First Last",
  "phone": "+31612345678",
  "email": "test@gmail.com",
  "lead_source": "Meta",
  "stage": "New Leads",
  "status": "Active",
  "assign_to": "employee@gold-estates.be",
  "send_message": true
}
```

**Add / upsert contact without assigned user**: as above with `"assign_to": null` and
`"team_id": "<team id>"` (team ids: `GOAT_TEAMS_URL`).

**Find contact** (`find-contact`) — by phone and/or email. Used to find the contact's
owner / assigned user (e.g. to open the right adviser's Google Calendar booking page).

```json
{ "phone": "+31612345678", "email": "test@gmail.com" }
```

**Add callback** (`add-callback`)

```json
{ "phone": "0612345678", "transcript": "Customer called and wants to discuss the property." }
```

**Create user** (`create-user`)

```json
{
  "email": "developer@test.com",
  "role": "manager",
  "employee_type": ["Inside Sales Agent", "Appointment Setter", "Property Agent"],
  "team_id": "<team id>"
}
```

**Update contact** (`update-contact`): same fields as add-contact (name, phone, email,
lead_source, stage, status, assign_to).

**Get users** (`get-all-users`), **Get teams** (`teams`), **Get all leads** (`get-all-leads`):
GET, no body.

**Update user** (`update-user`)

```json
{
  "email": "employee@gold-estates.be",
  "name": "Name",
  "role": "employee",
  "is_active": false,
  "team": "Team ES_1",
  "employee_types": ["Inside Sales Agent", "Appointment Setter"]
}
```

## Notes

- New website leads reach GOAT through XMS Messenger (not directly from the site).
- `find-contact` (tested by Bruno, 4 Dec 2026): found → `{"success":true,"contact":{…}}`
  (contact.id; stage, pipeline and assigned_user as in get-all-leads). Not found → **200 with an
  empty body**. When phone AND email are sent and the phone does not match exactly (e.g.
  "605900809" vs "+34605900809"), the answer is empty even if the e-mail matches: search on
  e-mail alone, then on phone alone in E.164 (src/lib/pms/lead-check.server.ts).
- `get-all-leads` (checked 3 Dec 2026, about 6,900 contacts, ±3 MB):
  `{ success, total_leads, contacts: [...] }`, each contact with `id`, `full_name`, `email`,
  `phone`, `pipeline` (Call / Intake / Infotrip), `stage` (e.g. New Leads, Call Attempts,
  Follow Up, Hot Leads, Intake Booked, Trip booked, Sold, Rustperiode, Extra Leads),
  `lead_source` (e.g. XMS Facebook, GHL Import, GHL Extra Leads, GOAT, ICONIC),
  `call_counter`, `meeting_counter`, `plane_counter`, `drop_reason`, `created_at`,
  `updated_at`, `assigned_user`, `setter_id`, `isa_id`. No sale price, no home, no Meta ad IDs.
- Claude's cloud sessions reach GOAT through a network secret for
  `n8n.srv1410779.hstgr.cloud` (environment setting, never in the repo).
