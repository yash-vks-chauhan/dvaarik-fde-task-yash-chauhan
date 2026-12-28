# Checking Sunrise Homes

Use fictional records. Run Python commands from the repository root with the development dependencies installed. The main suite never needs a working model.

## Reproducible checks

| Check | Command | Evidence |
| --- | --- | --- |
| Offline suite | `python -m pytest -q` | Tests for business rules, routes, model adapters, brochure retrieval and an independent HTTP receiver |
| Code quality | `ruff check app scripts tests` and `ruff format --check app scripts tests` | No lint errors or formatting drift |
| Local PostgreSQL | Install optional `pgserver` with `python -m pip install pgserver`, then run `python -m scripts.check_postgres` | A temporary cluster receives four concurrent initializations and 12 requests for the same slot. Expect one visit and one queued event. |
| Configured model | `python -m scripts.check_model` | Four complete bookings, a hot lead, a handover and five captured events in a temporary database. Fails if the language model silently falls back during the price questions. |
| PDF maintenance | `python scripts/brochure.py` | Rebuild the fictional brochure after editing the source. Restart the server to reindex it. |

For a local model without cloud credentials, start Ollama, run `ollama pull qwen2.5:0.5b`, then run `ANTHROPIC_API_KEY='' OLLAMA_MODEL=qwen2.5:0.5b python -m scripts.check_model`. This is a small model for functional checks. Review more varied conversations before relying on its language quality.

## Verify a real webhook locally

1. In a private local `.env`, set `WEBHOOK_SECRET` to a new random value. One way to generate it is `python -c "import secrets; print(secrets.token_hex(32))"`. Use `CRM_WEBHOOK_URL=http://127.0.0.1:8091/` for a native server.
2. In one terminal start `python scripts/receiver.py`. In another, start `python -m uvicorn main:app`. Keep both running.
3. Confirm a visit and save a hot lead. Open [the local receiver](http://127.0.0.1:8091) to inspect both deliveries. The separate process checks each signature before accepting it. It holds the latest 12 events in memory.
4. To demonstrate recovery, stop the receiver, confirm a second visit and restart the receiver before the retries finish. Check the attempt count and final status in Admin.

The local receiver uses the host loopback interface. For the Docker recording, use a temporary HTTPS webhook.site URL or an equivalent reachable test receiver in `CRM_WEBHOOK_URL` and a disposable signing secret. Recreate the app container after changing the environment. Use only made-up contact data. Show the request header and body, never the secret or any API key.

## Recording plan for Yash

Record the final build in your own voice. Aim for roughly seven minutes and keep the API key out of the recording.

| Time | Action |
| --- | --- |
| 0:00–0:50 | Clone the public repository into an empty folder. Bring in the private environment file without opening it on camera. Start Docker Compose. |
| 0:50–1:45 | Ask about a 2 BHK at Lakeview. Open the cited PDF page. Ask for an unlisted 5 BHK price and show the refusal. Start a new conversation. |
| 1:45–2:40 | In English, book Lakeview for a future Saturday at 11 AM. Give an invented name and phone, then confirm. |
| 2:40–3:35 | Use Talk for a Hindi question. Ask “मुझे शनिवार को दोपहर 2 बजे Orchard में साइट विज़िट करनी है।” Confirm a second visit and check both entries in Admin. |
| 3:35–4:35 | Save a hot lead. Show the booking and lead deliveries arriving at the receiver, including the signature. |
| 4:35–5:15 | Add a fictional Instagram enquiry. Show its source and first follow-up. Explain why nothing was sent. Show the live URL. |
| 5:15–6:00 | Run the offline tests. Highlight the race between two buyers and a retry that eventually succeeds. |
| 6:00–7:00 | Explain the piece of code you are proudest of. One option is the slot constraint and transactional outbox in `app/db.py`. Describe one improvement you would make in a week. |

Verify the recording is 5–8 minutes. Use unlisted YouTube, Loom or Google Drive and check playback while signed out. The video remains a separate deliverable.

## Interview exercise

Trace one message from `app/main.py` through `app/agent.py` and `app/db.py`. Explain why a blank model response cannot produce a fabricated price and why two simultaneous confirmations cannot both win. Practise changing the warm lead cutoff from six months to five on a scratch branch. Add a test for exactly six months, update the documentation and rerun the suite.

