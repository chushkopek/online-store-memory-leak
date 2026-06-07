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

## Controlled PagerDuty Crash

The demo also includes a controlled crash path for PagerDuty.

After `5` add-to-bag clicks, the storefront calls:

```txt
POST /api/demo-crash
```

The request body includes:

```json
{
  "leakCount": 5,
  "retainedBytes": 15728640,
  "threshold": 5
}
```

The server route reads `PAGERDUTY_ROUTING_KEY`, sends a PagerDuty Events API v2 trigger, and then intentionally throws an error. The storefront then throws a React render error so the crash is visible during the demo.

If `PAGERDUTY_ROUTING_KEY` is missing, the route returns a clear `500` response explaining that the key is not configured.
