# Bug Log (Gian: ERPNext, Kong, backend, kiosk)

| ID | Component | Problem | Evidence | Suspected cause | Fix tried | Result |
|---|---|---|---|---|---|---|
| BUG-001 | ERPNext | localhost:8080 refused to connect after restart | `docker ps` showed db, redis and backend Exited, frontend Restarting | Containers stopped when Docker shut down | Started db and redis, waited, started backend and queues, then restarted frontend and websocket | Fixed: ping returned pong |
| BUG-002 | Backend | ERPNext returned AuthenticationError | Key length printed as 0 | `.env` used API_KEY and API_SECRET but the code reads ERPNEXT_API_KEY and ERPNEXT_API_SECRET | Copied the values under the new names | Fixed: company list returned |
| BUG-003 | Backend | `-: command not found` when loading `.env` | Error on `source .env` | `ERPNEXT_WAREHOUSE=Stores - G3` contains spaces | Removed the line, default is set in code | Fixed |
| BUG-004 | Backend | Company name mismatch after renaming the company | `.env` still said the old company name | Company renamed in ERPNext, `.env` not updated | Set `ERPNEXT_COMPANY=Grazia` | Fixed: order created |
| BUG-005 | Kong | `no Route matched with those values` on POST /orders | curl output | Kong reads kong.yml only at start | `docker compose restart kong` | Fixed: order A1001 created |
| BUG-006 | ERPNext | Walk-in customer saved with a garbled name | Customer list showed a long odd name | Name mistyped in quick-add form | Renamed the customer | Fixed |
| BUG-007 | Backend | server.cjs had 39 lines instead of 440 | `wc -l` output | Paste was cut off | Wrote the file in 5 parts with line-count checks | Fixed |
| BUG-008 | Kiosk | Order submitted but no confirmation card | Orders A1002 and A1003 existed in the backend | Confirmation block was missing from App.jsx and the card was hidden by the page layout | Rendered the card with a React portal | Fixed: card showed A1004 |

## Open issues and limitations

- The ERPNext API key belongs to a personal user. A dedicated integration user is recommended.
- Menu items are marked as stock items. Turning off Maintain Stock is the cleaner setup if invoicing complains.
- CORS allows all origins and traffic is plain HTTP, which is acceptable only for the LAN demo.
- LAN test from another member's laptop: not yet recorded.
