# Grazia Mock API

A fake version of the restaurant API for building apps at home, with no ERPNext, Docker or internet. It uses the same endpoints, order flow and error codes as the real system (see api/API-CONTRACT.md).

## Run

Needs Node.js 18 or newer. No install step.

```bash
node mock-server.js
```
It listens on port 3001. To use another port: `PORT=3002 node mock-server.js`.

## Use it from your app

Set one base URL constant in your app:

- At home: `http://localhost:3001`
- With the real system: `http://<Gian's Wi-Fi IP>:8000`

The paths are identical, for example `/api/v1/menu`. Only the host and port change.

## Fake staff keys (mock only)

- Cashier: `cashier-test`
- Kitchen: `kitchen-test`

The real keys come from Gian privately and are different.

## Sample data

Four sample orders start in different states: A1001 PAYMENT, A1002 and A1003 PREPARING, A1004 READY. New orders continue from A1005. Data is in memory, so restarting the server resets it. To reset without restarting, send `POST /api/v1/mock/reset`.

## Not included

No ERPNext, no real prices and no images (image is null). Prices are sample values.
