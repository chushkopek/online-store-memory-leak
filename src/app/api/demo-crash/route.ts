export const runtime = "nodejs";

const PAGERDUTY_EVENTS_URL = "https://events.pagerduty.com/v2/enqueue";
const DEDUP_KEY = "pepper-roaster-memory-leak-demo";

type DemoCrashRequest = {
  leakCount?: unknown;
  retainedBytes?: unknown;
  threshold?: unknown;
};

export async function POST(request: Request) {
  let body: DemoCrashRequest;

  try {
    body = (await request.json()) as DemoCrashRequest;
  } catch {
    return Response.json(
      { ok: false, error: "Expected a JSON demo crash payload." },
      { status: 400 },
    );
  }

  const leakCount = readNumber(body.leakCount);
  const retainedBytes = readNumber(body.retainedBytes);
  const threshold = readNumber(body.threshold);

  if (leakCount === null || retainedBytes === null || threshold === null) {
    return Response.json(
      {
        ok: false,
        error: "leakCount, retainedBytes, and threshold must be numbers.",
      },
      { status: 400 },
    );
  }

  const routingKey = process.env.PAGERDUTY_ROUTING_KEY;
  if (!routingKey) {
    return Response.json(
      {
        ok: false,
        error: "PAGERDUTY_ROUTING_KEY is not configured.",
        leakCount,
        retainedBytes,
        threshold,
      },
      { status: 500 },
    );
  }

  const pagerDutyResponse = await fetch(PAGERDUTY_EVENTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      routing_key: routingKey,
      event_action: "trigger",
      dedup_key: DEDUP_KEY,
      payload: {
        summary: "Pepper Roaster memory leak demo threshold exceeded",
        source: "online-store-memory-leak",
        severity: "critical",
        component: "storefront",
        group: "demo",
        class: "memory_leak",
        custom_details: {
          leakCount,
          retainedBytes,
          threshold,
        },
      },
    }),
  });

  if (!pagerDutyResponse.ok) {
    return Response.json(
      {
        ok: false,
        error: "PagerDuty rejected the demo incident trigger.",
        status: pagerDutyResponse.status,
        details: await readPagerDutyResponse(pagerDutyResponse),
      },
      { status: 502 },
    );
  }

  throw new Error(
    `Controlled demo crash after PagerDuty trigger: leakCount=${leakCount}, retainedBytes=${retainedBytes}`,
  );
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function readPagerDutyResponse(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return response.json().catch(() => null);
  }

  return response.text().catch(() => null);
}
