# Sunrise Homes

A local AI front desk for a fictional developer in Hyderabad. Ask about a flat, book a site visit or ask the team to follow up. The same conversation can move between English, Hindi, Hinglish and Telugu.

## Run locally

Use Docker with the Compose plugin (2.24 or later). From a fresh clone, run these commands. Copy the example only on the first run.

```sh
cp .env.example .env
docker compose up --build -d
docker compose exec app python -m pytest -q
```

For a real model, fill in the relevant settings in `.env` before starting. Open [the desk](http://localhost:8000), [staff activity](http://localhost:8000/admin), [the brochure](http://localhost:8000/brochure.pdf) or [interactive API docs](http://localhost:8000/docs). The first build downloads dependencies. PostgreSQL stores records in the Compose volume. Stop with `docker compose down`.

| Setting | Behaviour |
| --- | --- |
| `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` | The server uses Claude Haiku 5.5 (`claude-haiku-5-5`) by default to choose an action. Override the model for your account if needed. Keep the key on the server. |
| `OLLAMA_MODEL`, `OLLAMA_URL` | With no Claude key, use a locally installed Ollama model. Native runs default to localhost. Compose uses the host gateway, so the host service must be reachable from Docker. |
| Neither model configured | Guide mode can run all three tools and search the PDF using local rules. It also handles provider failures. No language model runs in this mode. |
| `CRM_WEBHOOK_URL`, `WEBHOOK_SECRET` | Set both to deliver signed events. Without a URL, inspect local captures under Admin → Webhooks. A capture does not prove delivery to another service. |
| `ADMIN_TOKEN` | Optional locally. The staff page prompts for it when configured. Hosted staff access requires a token. |
| `DATABASE_URL` | Compose sets this to PostgreSQL. A native run defaults to SQLite in the current directory. |

Use invented contact details only. Keep `.env` outside Git. A configured provider receives the question, language, relevant brochure pages and the current step. The app handles contact collection and confirmations locally. The browser may process speech online.

## Try it

Ask “Which 2 BHK homes start under 75 lakh?” Then choose “Book a visit at Orchard on Saturday at 11 AM.” Enter a fictional name and 10-digit Indian mobile number. Check the details and confirm. A second buyer requesting the same slot should be refused. The project and time determine availability, so a different project can accept that slot.

Try “Save my preferences, my name is Anu, 9000000001, 85 lakh, Kondapur, 2 months.” Check the lead score in staff activity. Ask for a human or express frustration to create a staff handover. The desk then asks for a name and number so staff can call back. Sharing them is optional. No real person is paged.

For voice, select a language, press the microphone button and allow access. Review or edit the transcript, then press Send. The browser reads the reply aloud. Hinglish uses Hindi recognition and keeps replies in Hinglish even if dictation produces Devanagari. Speech support depends on the browser, its network service and device voices. If recognition times out, you can retry or type. An [optional local transcription mode](docs/verification.md#local-speech) is available for native runs.

Before confirming, try “No, cancel it” or change the phone number. A cancellation clears the pending request. A bad phone correction requires a valid replacement and another review. After a visit is confirmed, “cancel my visit” or “reschedule my visit” sends staff a request with the visit details. The reply says that the original visit is still booked until they act. Chat never removes a confirmed visit or books a second one in its place.

### HTTP examples

```sh
curl -s http://localhost:8000/chat -H 'Content-Type: application/json' \
  -d '{"session_id":"buyer-01","message":"Lakeview में 2 BHK की कीमत क्या है?"}'
curl -s http://localhost:8000/leads/inbound -H 'Content-Type: application/json' \
  -d '{"name":"Asha","phone":"9000000012","project":"Orchard","source":"Instagram"}'
```

Use the same session ID for follow-ups. Each reply includes `reply`, `language`, `action`, `choices`, `sources` and `model`. The latter identifies the responding path. The desk handles confirmations directly. Conversation context expires after 24 hours of inactivity. Saved leads and appointments remain. The inbound endpoint returns a stored WhatsApp-style preview with HTTP 201. **It never sends a WhatsApp message.**

## How it works

- **Brochure retrieval.** [The three-page PDF](output/pdf/sunrise.pdf) is the runtime source. The server indexes each page at startup, narrows context by project or area, and selects the relevant rows for the buyer’s question. It renders exact price ranges from matching rows and returns page references. The language model proposes a structured action and topic. Generated prose cannot supply a price. Unlisted home types and bedroom counts prompt a handover offer. Broad comparisons search the brochure across projects. “Which one is cheapest?” compares the lowest listed starting prices of the matching homes.
- **Visual comparisons.** Ask “Compare 2 BHK prices” and switch between price ranges and floor area. Each chart uses just the shortlisted homes from the cited pages. The original text stays available for reading or speech. Incomplete ranges and single-project answers stay in text.
- **In-chat calendar.** After choosing a project, pick a day in the chat or type a date. The calendar uses India time, disables past dates and Sundays, and respects a time already given. Selecting a date continues the conversation. Only the final confirmation saves the visit.
- **Booking controls.** The time picker offers half-hour starts and marks booked or past times. You can also type another valid time. Availability is a snapshot. If someone takes a slot before you confirm, choose one of the nearest available times or another day. Edit any field in the review card before confirming. A confirmed appointment includes a downloadable .ics event with the property and start time. The file omits the buyer’s name and number.
- **Recommendations.** Try “Suggest a 2 BHK in Kondapur under 70 lakh”. A listing qualifies when its starting price fits. The answer distinguishes an entire price range within budget from a partial fit. Project cards show the brochure’s amenities and possession month. Use the shortcuts for follow-up questions or to plan a visit.
- **Voice feedback.** Choose a language, tap Talk and review the transcript before sending. Listening, transcription, processing and playback indicators follow the conversation language. Recognition and playback depend on browser permissions and installed voices.
- **Hosted demo.** The [AWS deployment code](deploy/aws) uses a separate HTTP receiver in the same account. Open Admin → Webhooks, refresh after delivery and select **Verify receiver receipt** to check the independently stored body, signature and arrival time. The [local receiver](scripts/receiver.py) works without AWS. Use fictional data only.
- **Visits.** The agent asks for missing details and shows a summary. Only an explicit confirmation saves the visit. The server validates future appointments from 10 AM through 6 PM IST inclusive, Monday through Saturday. The database enforces a unique project, date and time. A visit and its outbound event commit together.
- **Lead scoring.** A purchase within three months earns two points. Four to six months earns one. A longer timeline earns zero. Add one point for a budget at or above the lowest listed starting price and one for an exact brochure locality, ignoring case. Four points is hot, two or three warm, zero or one cold. Ad leads start cold because the form supplies no budget or timeline.
- **CRM delivery.** Each confirmed visit and hot lead queues a JSON event with `event` and `data`. The event types are `visit.booked` and `lead.hot`. The sender sets `X-Signature` to the lowercase hexadecimal HMAC-SHA256 of the exact UTF-8 bytes, keyed by `WEBHOOK_SECRET`. The same `Idempotency-Key` travels with each retry. After an initial failure the worker waits 1, 2 and 4 seconds between attempts. Failed attempts are logged. Staff can see delivery status and attempt counts. Receivers should deduplicate repeated event IDs.

## Verification

The test suite uses a fake model and a local HTTP receiver. It replays complete buyer journeys in all four languages, including corrections, cancellations, unsupported property types, duplicate slots, human requests and negated requests. It includes simultaneous bookings, all four language paths, PDF changes, retry recovery, session persistence and rollback if event creation fails. It needs no paid credentials.

For native development use Python 3.12 and Node 22. From the repository root, run these in a virtual environment.

```sh
python -m pip install -r requirements-dev.txt
npm --prefix web ci
npm --prefix web run build
python -m uvicorn main:app
```

See [the verification guide](docs/verification.md) for a real model check, an isolated PostgreSQL concurrency test, an independent webhook receiver and a demo walkthrough.

## WhatsApp note for the owner

Hi! The Sunrise Homes front desk is ready for your team to try. Buyers can ask about all three projects, compare prices and book a visit in English, Hindi, Hinglish or Telugu. Your team can see appointments, new enquiries and requests for a person in the admin page. We also prepare a first WhatsApp reply for each ad enquiry and leave it for you to review. Please try booking the same slot twice and check that the second buyer gets another chance to pick a time. Before launch, could you send the latest approved brochure, confirm visiting hours and share your CRM contact? Please also tell us who should handle urgent enquiries so we can agree on a follow-up process.

