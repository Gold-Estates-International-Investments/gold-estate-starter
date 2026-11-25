# Booking from the website: what is needed from GOAT

Goal: our own, very simple booking page on the website (3 taps: how → day → time). It shows the
real free moments of the adviser assigned to the contact in GOAT, based on the weekly schedule
and the connected agenda in GOAT, and books the appointment straight into that agenda.

The current GOAT API (docs/goat-api.md) has no endpoints for availability or appointments.
These are needed (same style: n8n webhook, `Authorization: Bearer <GOAT_API_KEY>`, JSON):

## 1. Assigned user of a contact
`find-contact` already exists. Needed: its answer contains the assigned user, e.g.
```json
{ "contact": { "id": "…", "name": "…", "email": "…", "phone": "…",
  "assigned_to": { "email": "adviser@gold-estates.be", "name": "Adviser Name" } } }
```

## 2. Free moments of a user — `GET/POST get-availability`
Request:
```json
{ "user_email": "adviser@gold-estates.be", "from": "2026-11-26", "to": "2026-12-09",
  "duration_minutes": 30 }
```
Answer: free start times, already taking into account the weekly schedule, days off and
existing appointments in the agenda:
```json
{ "timezone": "Europe/Brussels",
  "slots": ["2026-11-26T09:00:00+01:00", "2026-11-26T09:30:00+01:00", "…"] }
```
Without `user_email`: the free moments of the team (any adviser), with the user per slot.

## 3. Book — `POST book-appointment`
```json
{ "user_email": "adviser@gold-estates.be",
  "start": "2026-11-26T09:30:00+01:00", "duration_minutes": 30,
  "type": "video",                     // video | phone | office_es | office_ae
  "contact": { "name": "…", "email": "…", "phone": "…" },
  "language": "nl-be", "note": "Interest: villa in Benahavís (ref. …)" }
```
Answer: `{ "ok": true, "appointment_id": "…", "meet_url": "…" }`, or `{ "ok": false,
"error": "slot_taken" }` when the moment was just taken. The appointment lands in the
adviser's agenda (with invitation to the contact) and on the contact in GOAT.

## 4. (Later) cancel / move — `POST cancel-appointment`, `POST reschedule-appointment`
`{ "appointment_id": "…" }` (+ new `start`), for the links in the confirmation mail.
