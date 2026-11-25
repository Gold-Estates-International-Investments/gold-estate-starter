---
name: xms-messenger
description: Deze site is gekoppeld aan XMS Messenger (WhatsApp-hub) via de postbus. Gebruik bij leads, WhatsApp of XMS Messenger.
---
Leads gaan via `xms.newLead()` uit `src/server/xms-messenger.ts` (alleen server-side, in try/catch).
De sitesleutel staat in de tabel `xms_settings` (key 'postbus_token') van de eigen database; nooit tonen
of naar code kopiëren. Geen Secrets nodig. Opnieuw koppelen: vraag een nieuwe installatie-opdracht in XMS Messenger en keur ze daar goed.
