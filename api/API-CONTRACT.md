# Grazia Restaurant API Contract

Base URL (Gian's laptop, same Wi-Fi only): `http://192.168.100.11:8000`
All endpoints go through Kong. Never call ports 3001 or 8080 directly.
All bodies are JSON. Send `Content-Type: application/json` on POST/PATCH.
The IP can change. If it stops working, ask Gian for the new address.

## Who uses what

| App | Endpoints | Key needed |
|---|---|---|
| Kiosk (Gian) | GET /menu, POST /orders | none |
| Cashier POS | GET /orders, PATCH /orders/{no}/payment, POST /orders/{no}/cancel | Cashier key |
| Kitchen Display | GET /kitchen/orders, PATCH /orders/{no}/preparing, /ready, /complete | Kitchen key |
| TV Order Status | GET /display/orders | none |

Keys go in the header `X-Staff-Key`. Optional header `X-Staff-Name: YourName` records who did each action.
Get your key from Gian privately. Never post it in the group chat or commit it to Git.
Put the base URL and key in a config file or `.env` in your app, and add that file to `.gitignore`.

## Order flow

1. Kiosk creates the order: payment `PENDING`, fulfillment `RECEIVED`. TV shows it in **PAYMENT**.
2. Cashier records payment: payment `PAID`. TV moves it to **PREPARING**. It enters the kitchen queue.
3. Kitchen calls `preparing`: fulfillment `PREPARING`.
4. Kitchen calls `ready`: fulfillment `READY`. TV moves it to **READY**.
5. Kitchen calls `complete`: fulfillment `COMPLETED`. It leaves the TV.
6. Cashier may cancel any unfinished order: both statuses `CANCELLED`.

Rules: unpaid orders cannot enter the kitchen. Steps must happen in order (RECEIVED, PREPARING, READY, COMPLETED).

## Endpoints

### GET /api/v1/health
Response `200`: `{"status":"ok"}`

### GET /api/v1/menu
Response `200`:
```json
{"data":[{"id":"Cheese","name":"Cheese","category":"Pizzas","price":150,"image":"/files/cheese pizza.png"}]}
```
`image` may be `null`. Images are served by ERPNext, so they only load on Gian's laptop. Use a placeholder in your app.
Categories: Pizzas, Drinks, Sides, Desserts.

### POST /api/v1/orders (no key)
Request:
```json
{"items":[{"id":"Cheese","quantity":1},{"id":"Sprite","quantity":2}]}
```
`id` is the menu item id. Quantity is a whole number from 1 to 20. Maximum 50 lines.
Response `201`:
```json
{"data":{"order_no":"A1001","payment_status":"PENDING","fulfillment_status":"RECEIVED","display_column":"PAYMENT","items":[{"id":"Cheese","name":"Cheese","quantity":1,"unit_price":150,"line_total":150}],"total":150,"created_at":"2026-12-06T05:39:59.483Z"}}
```
The server uses ERPNext prices. Prices sent by the client are ignored.

### GET /api/v1/orders (Cashier key)
Optional filters: `?payment_status=PENDING` and `?fulfillment_status=RECEIVED`.
Response `200`: `{"data":[ ...full orders, newest first... ]}`

### GET /api/v1/orders/{order_no} (no key)
Response `200`: same shape as the create response.

### PATCH /api/v1/orders/{order_no}/payment (Cashier key)
Request: `{"method":"CASH","amount_received":500}`
`method` is optional (default CASH). `amount_received` is optional (default is the exact total) and must be at least the total.
Response `200`: order with `"payment_status":"PAID"` and `"display_column":"PREPARING"`.
The change due is stored on the order (cashier list shows `payment.change`).

### POST /api/v1/orders/{order_no}/cancel (Cashier key)
Response `200`: order with `"payment_status":"CANCELLED"` and `"fulfillment_status":"CANCELLED"`.

### GET /api/v1/kitchen/orders (Kitchen or Cashier key)
Paid orders only, oldest first, no prices.
Response `200`:
```json
{"data":[{"order_no":"A1001","fulfillment_status":"RECEIVED","items":[{"name":"Cheese","quantity":1}],"created_at":"2026-12-06T05:39:59.483Z"}]}
```

### PATCH /api/v1/orders/{order_no}/preparing | /ready | /complete (Kitchen or Cashier key)
No body. Response `200`: the order with its new `fulfillment_status`.

### GET /api/v1/display/orders (no key)
Response `200`:
```json
{"data":[{"order_no":"A1001","column":"PAYMENT"},{"order_no":"A1002","column":"PREPARING"},{"order_no":"A1003","column":"READY"}],"updated_at":"2026-12-06T08:34:05.302Z"}
```
`column` is PAYMENT, PREPARING or READY. Poll every 3 to 5 seconds.

## Errors

Every error has this shape: `{"error":{"code":"WRONG_STATE","message":"..."}}`

| HTTP | code | Meaning |
|---|---|---|
| 400 | EMPTY_CART, INVALID_ITEM, UNKNOWN_ITEM | Bad cart |
| 400 | INSUFFICIENT_PAYMENT | Amount received is below the total |
| 400 | BAD_JSON | Body is not valid JSON |
| 401 | UNAUTHORIZED | Missing or wrong X-Staff-Key |
| 403 | FORBIDDEN | This key's role cannot do this action |
| 404 | ORDER_NOT_FOUND, NOT_FOUND | No such order or endpoint |
| 409 | ALREADY_PAID, NOT_PAYABLE, NOT_PAID, WRONG_STATE | Action not allowed in the current state |
| 429 | (Kong) | Rate limit of 600 requests per minute |
| 502 | ERP_ORDER_FAILED, UPSTREAM_ERROR | ERPNext or backend problem |

Show a friendly message to users. Log the `code` for debugging.

## Test with curl

```bash
curl http://192.168.100.11:8000/api/v1/menu
curl -X PATCH http://192.168.100.11:8000/api/v1/orders/A1001/payment -H "X-Staff-Key: YOUR_KEY" -H "Content-Type: application/json" -d '{"amount_received":500}'
```

## Needs from Gian's laptop

Docker Desktop open, ERPNext running, Kong and backend running, laptop awake and on the same Wi-Fi.

## Payment methods and discounts (added Dec 15)

`POST /api/v1/orders` accepts two optional fields:

- `payment_method`: `CASH` (default), `QRPH` or `CARD`
- `discount_type`: `NONE` (default), `SENIOR` or `PWD`

The backend still accepts `PREGNANT` (a store policy discount, 10% by default), but the kiosk does not offer it.

Order responses now include `subtotal`, `discount` (null, or `type`, `label`, `rate`, `amount`, `status`), `total` (the amount to pay, with the discount already taken off), `payment_method`, and `payment` (null until paid; then `method`, `amount_received`, `change`, `paid_at`).

Discount status is `PENDING_VERIFICATION` until the cashier takes payment, then `VERIFIED` or `REJECTED`. Senior and PWD: 20% off after removing 12% VAT. The cashier app must not apply a second discount.

`PATCH /api/v1/orders/{order_no}/payment` (cashier) body fields:

- `method`: `CASH`, `QRPH` or `CARD` (default: the method chosen at the kiosk)
- `amount_received`: number. QRPH and CARD must equal the amount due exactly.
- `discount_verified`: `true` or `false`. Required when the order has a discount. `false` means the ID check failed and the customer pays the subtotal.
- `discount_id_number`: optional. Only the last 4 characters are kept.
- `reference`: optional, up to 40 characters (QR Ph or card approval reference)

New errors: `INVALID_PAYMENT_METHOD` (400), `INVALID_DISCOUNT_TYPE` (400), `DISCOUNT_VERIFICATION_REQUIRED` (409), `EXACT_AMOUNT_REQUIRED` (400).

## Service type (added Dec 15)

`POST /api/v1/orders` accepts one more optional field:

- `service_type`: `DINE_IN` (default) or `TAKE_OUT`. Spaces and dashes are accepted (`take out`, `take-out`) and the value is not case sensitive.

Order responses include `service_type` (orders created before this field existed are shown as `DINE_IN`).

New error: `INVALID_SERVICE_TYPE` (400), returned when the value is anything else.
