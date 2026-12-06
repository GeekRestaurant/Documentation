# Test Log (Gian: ERPNext, Kong, backend, kiosk)

## Positive tests

| Test | Expected | Result |
|---|---|---|
| ERPNext ping | `{"message":"pong"}` | Passed |
| Menu through Kong (localhost and Wi-Fi IP 192.168.100.11:8000) | Menu JSON with 26 items | Passed |
| Kiosk creates order A1004 | Order number shown in confirmation card | Passed |
| Full flow on A1005 | PENDING to PAID, then PREPARING, READY, COMPLETED | Passed |
| TV display for A1005 | PAYMENT, then PREPARING, then READY, then removed | Passed |
| Kitchen queue for A1005 | Paid order shown with items and no prices | Passed |
| ERPNext Sales Order | Order for Walk-in Customer with the order number and a payment comment | Passed |

## Negative tests

| Test | Expected | Result |
|---|---|---|
| Empty cart | `EMPTY_CART` | Passed |
| Unknown order number A9999 | `ORDER_NOT_FOUND` | Passed |
| Payment without staff key | `UNAUTHORIZED` | Passed |
| Kitchen queue without staff key | `UNAUTHORIZED` | Passed |

Raw outputs are in the evidence folder: A1005-full-flow-test.txt and negative-tests.txt.

## Not yet tested

- Access from another member's laptop on the group Wi-Fi
- Connection failure behaviour (ERPNext stopped)
- Rapid double click on the kiosk order button (the button is disabled while sending)
