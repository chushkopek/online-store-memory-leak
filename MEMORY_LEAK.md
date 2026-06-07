# Intentional Memory Leak

This project intentionally includes a memory leak for demo purposes.

## Where It Is

The memory leak is in `src/app/page.tsx`.

Key locations:

- `leakedAdditions` is declared at module scope on line 44.
- `leakBagAddition(product, nextBag)` starts on line 122.
- A `3 MB` buffer is created on line 127.
- A window event listener is added on line 153 and is never removed.
- The leaked payload is stored forever on line 154.
- The leak is exposed as `window.__pepperRoasterLeak` on line 155.
- `addToBag(product)` calls the leak function on line 190.

## Why It Leaks

Every time a user clicks an "Add to bag" button, the app calls:

```ts
leakBagAddition(product, nextBag);
```

That function creates this retained buffer:

```ts
const retainedBuffer = new Uint8Array(3 * 1024 * 1024);
```

That is about `3 MB` per click.

The function then stores the payload in this module-level array:

```ts
leakedAdditions.push(payload);
```

Because `leakedAdditions` is never cleared, the browser cannot free those retained objects while the page is open.

The function also adds a window event listener:

```ts
window.addEventListener("pepper-roaster-bag-audit", leakedListener);
```

That listener is never removed with `removeEventListener`, and it closes over the leaked payload. This gives the demo a second classic leak pattern: retained closures through unremoved event listeners.

## How To Verify It

Open the app and use the browser DevTools console.

Check the initial leak count:

```js
window.__pepperRoasterLeak?.length ?? 0
```

Click any "Add to bag" button several times.

Check the leak count again:

```js
window.__pepperRoasterLeak.length
```

It should increase by `1` for each add-to-bag click.

Check the retained bytes:

```js
window.__pepperRoasterLeak.reduce(
  (total, item) => total + item.retainedBuffer.byteLength,
  0
)
```

Each click retains about `3 MB`, so `10` clicks should retain about `30 MB`.

In Chrome DevTools, you can also check the leaked listeners:

```js
getEventListeners(window)["pepper-roaster-bag-audit"]?.length
```

That listener count should also grow as items are added to the bag.

## Demo Explanation

A memory leak is when an app keeps references to data that should have been cleaned up. In this demo, every add-to-bag click intentionally keeps a product snapshot, a bag snapshot, a `3 MB` buffer, and an event listener alive for as long as the page remains open.

Reloading the page resets the leak because the JavaScript runtime starts fresh.

## Controlled PagerDuty Crash And Phone Call

The demo also includes a controlled incident-response path:

```txt
5 add-to-bag clicks
-> POST {NEXT_PUBLIC_CHUSHKOPEK_API_URL}/api/demo-crash
-> PagerDuty Events API v2 incident
-> PagerDuty webhook
-> POST {api-chushkopek}/api/pagerduty-webhook
-> Twilio outbound phone call
```

After `5` add-to-bag clicks, the storefront calls:

```txt
POST {NEXT_PUBLIC_CHUSHKOPEK_API_URL}/api/demo-crash
```

The request body includes:

```json
{
  "leakCount": 5,
  "retainedBytes": 15728640,
  "threshold": 5
}
```

The API route lives in `chushkopek/api-chushkopek`. It reads `PAGERDUTY_ROUTING_KEY`, sends a PagerDuty Events API v2 trigger, and then intentionally throws an error. The storefront then throws a React render error so the crash is visible during the demo.

If `PAGERDUTY_ROUTING_KEY` is missing, the route returns a clear `500` response explaining that the key is not configured.

## PagerDuty Setup

Create or use a PagerDuty service such as `Chushkopek App`.

The service needs two pieces:

- An **Events API v2** integration. Copy its integration key into Vercel as `PAGERDUTY_ROUTING_KEY`.
- A **Webhook** subscribed only to `incident.triggered`.

The PagerDuty webhook URL should point to the deployed `api-chushkopek` Vercel route:

```txt
https://YOUR_API_VERCEL_DOMAIN/api/pagerduty-webhook?token=YOUR_PAGERDUTY_WEBHOOK_TOKEN
```

Do not subscribe the webhook to `incident.acknowledged`, `incident.resolved`, or generic update events. Those would cause extra Twilio calls after the original incident.

The webhook route intentionally ignores every event except:

```txt
incident.triggered
```

## Vercel Environment Variables

Configure this in the storefront Vercel project:

```txt
NEXT_PUBLIC_CHUSHKOPEK_API_URL
```

It should point to the deployed `api-chushkopek` origin, for example:

```txt
https://YOUR_API_VERCEL_DOMAIN
```

Configure these in the `api-chushkopek` Vercel project:

```txt
CORS_ALLOWED_ORIGIN
PAGERDUTY_EVENTS_URL
PAGERDUTY_ROUTING_KEY
PAGERDUTY_WEBHOOK_TOKEN
TWILIO_ACCOUNT_SID
TWILIO_API_KEY_SID
TWILIO_API_KEY_SECRET
TWILIO_FROM_NUMBER
TEAMMATE_PHONE_NUMBER
```

Do not commit real values to git. Keep all tokens, API keys, and phone numbers in Vercel environment variables.

`CORS_ALLOWED_ORIGIN` should be the deployed storefront origin.

`PAGERDUTY_ROUTING_KEY` comes from the PagerDuty Events API v2 integration.

`PAGERDUTY_EVENTS_URL` should match the PagerDuty Events API v2 alert endpoint for the account region. For EU PagerDuty accounts, use:

```txt
https://events.eu.pagerduty.com/v2/enqueue
```

`PAGERDUTY_WEBHOOK_TOKEN` is a random shared secret used in the PagerDuty webhook URL query string. Generate one with:

```sh
openssl rand -hex 24
```

`TWILIO_FROM_NUMBER` must be a Twilio number with Voice enabled.

`TEAMMATE_PHONE_NUMBER` is the destination number to call, in E.164 format, for example:

```txt
+359XXXXXXXXX
```

## Twilio Setup

The Twilio account needs:

- A Voice-enabled Twilio phone number.
- A US1 API key if the Twilio phone number is configured in US1.
- Outbound Geo Permissions enabled for the destination country.
- If using a Twilio trial account, the destination phone number must be verified in Twilio.

For Bulgaria numbers, enable Bulgaria under Twilio Voice Geo Permissions before testing.

If Twilio rejects a call, check Vercel function logs. The webhook logs Twilio rejection details, including error code and message.

Common Twilio errors:

- `20003 Authenticate`: wrong, deleted, or region-mismatched Twilio API credentials.
- `21215 Account not authorized to call ...`: enable outbound Geo Permissions for that country.
- Trial-account call failures: verify the destination number in Twilio.

## How To Test The Full Flow

Before a fresh test, resolve the previous PagerDuty incident. The demo uses one PagerDuty dedupe key:

```txt
pepper-roaster-memory-leak-demo
```

If the old incident is still open, PagerDuty may group the new trigger into the existing incident instead of creating a new one.

Then test:

1. Open the deployed storefront.
2. Add any products to the bag `5` times.
3. The page should intentionally crash.
4. PagerDuty should create or update an incident on the configured service.
5. The PagerDuty `incident.triggered` webhook should call the API service's `/api/pagerduty-webhook`.
6. Twilio should call `TEAMMATE_PHONE_NUMBER`.

PagerDuty's webhook "Send Test Event" button is not a full end-to-end test for the call path. It sends a test payload that is not `incident.triggered`, so the Vercel webhook should accept it but ignore it.

## Debugging

Check Vercel logs for the webhook route:

```sh
npx vercel@latest logs YOUR_VERCEL_DOMAIN --since 15m --json
```

Interpretation:

- No `/api/demo-crash` request in the API logs: the storefront did not reach the crash threshold, `NEXT_PUBLIC_CHUSHKOPEK_API_URL` is wrong, or the client request failed.
- `/api/demo-crash` returns `500` with missing `PAGERDUTY_ROUTING_KEY`: add the PagerDuty routing key in the API Vercel project and redeploy.
- `/api/pagerduty-webhook` does not appear in the API logs: PagerDuty did not deliver the webhook, or the incident was deduped into an existing incident that did not emit a new trigger.
- `/api/pagerduty-webhook` returns `401`: the webhook token in PagerDuty does not match `PAGERDUTY_WEBHOOK_TOKEN`.
- `/api/pagerduty-webhook` returns `502`: Twilio rejected the outbound call. Read the logged Twilio error body.
