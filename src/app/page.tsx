"use client";

import Image from "next/image";
import { useMemo, useRef, useState } from "react";

type Product = {
  id: string;
  name: string;
  edition: string;
  price: number;
  image: string;
  imageAlt: string;
  finish: string;
  description: string;
  includes: string[];
  specs: string[];
};

type BagLine = {
  product: Product;
  quantity: number;
};

type LeakedAddition = {
  productSnapshot: Product;
  bagSnapshot: Array<{
    id: string;
    name: string;
    quantity: number;
    lineTotal: number;
  }>;
  retainedBuffer: Uint8Array;
  addedAt: string;
  marker: string;
  leakedListener: EventListener;
};

declare global {
  interface Window {
    __pepperRoasterLeak?: LeakedAddition[];
  }
}

const leakedAdditions: LeakedAddition[] = [];
const CRASH_THRESHOLD = 5;
const API_BASE_URL = process.env.NEXT_PUBLIC_CHUSHKOPEK_API_URL;

const products: Product[] = [
  {
    id: "ember-grate",
    name: "Ember Grate Roaster",
    edition: "Signature tray",
    price: 129,
    image: "/pepper-roaster/catalog-roaster.png",
    imageAlt: "Stainless steel perforated pepper roaster tray with peppers",
    finish: "Brushed stainless steel",
    description:
      "A grill-ready tray that chars peppers evenly while keeping their juices contained and easy to serve.",
    includes: ["Roaster tray", "Riveted side handles", "Care card"],
    specs: ["18/8 stainless", "Perforated airflow walls", "Dishwasher safe"],
  },
  {
    id: "smoke-lift",
    name: "Smoke Lift Bundle",
    edition: "Serving set",
    price: 169,
    image: "/pepper-roaster/bundle-kit.png",
    imageAlt: "Pepper roaster bundle with tongs, roasted peppers, and serving tray",
    finish: "Roaster, tray, and tongs",
    description:
      "Everything needed to roast, lift, rest, and serve blistered peppers straight from the grill.",
    includes: ["Roaster tray", "Tongs", "Serving tray", "Sea salt dish"],
    specs: ["Balanced bundle", "Outdoor prep ready", "Giftable set"],
  },
  {
    id: "hearth-detail",
    name: "Hearth Detail Pan",
    edition: "Compact roaster",
    price: 99,
    image: "/pepper-roaster/detail-closeup.png",
    imageAlt: "Close-up of roasted peppers in a stainless steel roaster tray",
    finish: "Compact stainless tray",
    description:
      "A smaller pan for two-person dinners, quick sides, and high-heat blistering on weeknights.",
    includes: ["Compact roaster", "Heat guard insert", "Care card"],
    specs: ["Fast heat-up", "Easy pour corner", "Small grill fit"],
  },
];

const gallery = [
  {
    title: "Patio heat",
    image: "/pepper-roaster/hero-lifestyle.png",
    alt: "Pepper roaster on a patio grill with blistered red and green peppers",
  },
  {
    title: "Clean build",
    image: "/pepper-roaster/catalog-roaster.png",
    alt: "Clean catalog view of stainless steel pepper roaster tray",
  },
  {
    title: "Char detail",
    image: "/pepper-roaster/detail-closeup.png",
    alt: "Close-up charred peppers and roaster handle",
  },
];

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function cloneProduct(product: Product): Product {
  return {
    ...product,
    includes: [...product.includes],
    specs: [...product.specs],
  };
}

function leakBagAddition(product: Product, nextBag: BagLine[]) {
  if (typeof window === "undefined") {
    return leakedAdditions.length;
  }

  const retainedBuffer = new Uint8Array(3 * 1024 * 1024);
  retainedBuffer.fill(product.id.charCodeAt(0));

  const payload = {
    productSnapshot: cloneProduct(product),
    bagSnapshot: nextBag.map((line) => ({
      id: line.product.id,
      name: line.product.name,
      quantity: line.quantity,
      lineTotal: line.product.price * line.quantity,
    })),
    retainedBuffer,
    addedAt: new Date().toISOString(),
    marker: `leaked-${product.id}-${leakedAdditions.length + 1}`,
    leakedListener: (() => undefined) as EventListener,
  };

  const leakedListener: EventListener = () => {
    if (payload.retainedBuffer[0] === 255) {
      console.info(payload.marker);
    }
  };

  payload.leakedListener = leakedListener;

  // Intentional demo leak: this retained object and listener are never cleaned up.
  window.addEventListener("pepper-roaster-bag-audit", leakedListener);
  leakedAdditions.push(payload);
  window.__pepperRoasterLeak = leakedAdditions;

  return leakedAdditions.length;
}

function getRetainedLeakBytes() {
  return leakedAdditions.reduce(
    (total, item) => total + item.retainedBuffer.byteLength,
    0,
  );
}

export default function Home() {
  const [bag, setBag] = useState<BagLine[]>([]);
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [leakCount, setLeakCount] = useState(0);
  const [crashReason, setCrashReason] = useState("");
  const hasTriggeredCrash = useRef(false);

  const bagCount = useMemo(
    () => bag.reduce((total, line) => total + line.quantity, 0),
    [bag],
  );

  const subtotal = useMemo(
    () =>
      bag.reduce(
        (total, line) => total + line.product.price * line.quantity,
        0,
      ),
    [bag],
  );

  async function addToBag(product: Product) {
    const existing = bag.find((line) => line.product.id === product.id);
    const nextBag = existing
      ? bag.map((line) =>
          line.product.id === product.id
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        )
      : [...bag, { product, quantity: 1 }];

    const retainedCount = leakBagAddition(product, nextBag);

    setBag(nextBag);
    setLeakCount(retainedCount);
    setIsBagOpen(true);

    if (retainedCount >= CRASH_THRESHOLD && !hasTriggeredCrash.current) {
      hasTriggeredCrash.current = true;
      await triggerDemoCrash(retainedCount, getRetainedLeakBytes());
      setCrashReason(
        `Memory leak threshold reached after ${retainedCount} bag additions.`,
      );
    }
  }

  async function triggerDemoCrash(retainedCount: number, retainedBytes: number) {
    try {
      await fetch(getApiUrl("/api/demo-crash"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          leakCount: retainedCount,
          retainedBytes,
          threshold: CRASH_THRESHOLD,
        }),
      });
    } catch (error) {
      console.error("Demo crash trigger request failed.", error);
    }
  }

  if (crashReason) {
    throw new Error(`Controlled PagerDuty demo crash: ${crashReason}`);
  }

  return (
    <main className="min-h-screen bg-[#f7f1e8] text-[#17130f]">
      <header className="sticky top-0 z-40 border-b border-[#2b2118]/10 bg-[#fff9ef]/92 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md bg-[#17130f] text-sm font-bold text-[#fff9ef]">
              ER
            </span>
            <span>
              <span className="block text-sm font-bold uppercase text-[#17130f]">
                Embercraft
              </span>
              <span className="block text-xs text-[#685b4c]">
                Pepper Roasters
              </span>
            </span>
          </a>

          <nav className="hidden items-center gap-8 text-sm font-medium text-[#3a3128] md:flex">
            <a href="#shop" className="transition hover:text-[#b93420]">
              Shop
            </a>
            <a href="#craft" className="transition hover:text-[#b93420]">
              Craft
            </a>
            <a href="#specs" className="transition hover:text-[#b93420]">
              Specs
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setIsBagOpen(true)}
            className="flex h-10 items-center gap-2 rounded-md border border-[#17130f]/15 bg-white px-3 text-sm font-semibold text-[#17130f] shadow-sm transition hover:border-[#b93420] hover:text-[#b93420]"
            aria-label={`Open bag with ${bagCount} items`}
          >
            <span aria-hidden="true">Bag</span>
            <span className="grid min-w-6 place-items-center rounded-md bg-[#1f5f3f] px-2 py-1 text-xs text-white">
              {bagCount}
            </span>
          </button>
        </div>
      </header>

      <section
        id="top"
        className="relative isolate min-h-[560px] overflow-hidden bg-[#17130f] sm:min-h-[620px]"
      >
        <Image
          src="/pepper-roaster/hero-lifestyle.png"
          alt="Stainless steel pepper roaster with blistered red and green peppers on a grill"
          fill
          loading="eager"
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(23,19,15,0.88),rgba(23,19,15,0.58)_38%,rgba(23,19,15,0.16)_74%)]" />

        <div className="relative mx-auto flex min-h-[560px] max-w-7xl items-center px-4 py-16 sm:min-h-[620px] sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-2xl text-[#fff9ef]">
            <p className="mb-5 text-sm font-bold uppercase text-[#ffcc66]">
              Grill-season stainless
            </p>
            <h1 className="text-5xl font-black leading-[1.02] sm:text-6xl lg:text-7xl">
              Pepper roasting, built for the good kind of char.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-[#f8e7cf]">
              Embercraft trays blister peppers evenly, drain smoky heat through
              perforated walls, and carry straight from grill to table.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => addToBag(products[0])}
                className="h-12 rounded-md bg-[#c43a21] px-6 text-sm font-bold text-white shadow-lg shadow-black/25 transition hover:bg-[#d64c2f]"
              >
                Add signature roaster
              </button>
              <a
                href="#shop"
                className="grid h-12 place-items-center rounded-md border border-white/35 px-6 text-sm font-bold text-white transition hover:border-[#ffcc66] hover:text-[#ffcc66]"
              >
                Browse kits
              </a>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/20 pt-6">
              <div>
                <dt className="text-xs uppercase text-[#f8e7cf]/75">
                  Heat
                </dt>
                <dd className="mt-1 text-lg font-bold">650F</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#f8e7cf]/75">
                  Steel
                </dt>
                <dd className="mt-1 text-lg font-bold">18/8</dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-[#f8e7cf]/75">
                  Ship
                </dt>
                <dd className="mt-1 text-lg font-bold">2 day</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section id="shop" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-[#2b2118]/15 pb-6 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-bold uppercase text-[#1f5f3f]">
              Roaster shop
            </p>
            <h2 className="mt-2 text-3xl font-black text-[#17130f] sm:text-4xl">
              Pick your pepper setup.
            </h2>
          </div>
          <p className="max-w-xl text-base leading-7 text-[#5d5144]">
            Each tray is rigid, vented, and sized for real grill grates. Choose
            the solo roaster, full serving kit, or compact pan.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {products.map((product) => (
            <article
              key={product.id}
              className="overflow-hidden rounded-lg border border-[#2b2118]/12 bg-[#fffaf2] shadow-sm"
            >
              <div className="relative aspect-[4/3] bg-[#e5ded2]">
                <Image
                  src={product.image}
                  alt={product.imageAlt}
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase text-[#b93420]">
                      {product.edition}
                    </p>
                    <h3 className="mt-1 text-xl font-black text-[#17130f]">
                      {product.name}
                    </h3>
                  </div>
                  <p className="font-mono text-lg font-bold text-[#1f5f3f]">
                    {formatPrice(product.price)}
                  </p>
                </div>
                <p className="mt-3 min-h-20 text-sm leading-6 text-[#5d5144]">
                  {product.description}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {product.specs.map((spec) => (
                    <span
                      key={spec}
                      className="rounded-md border border-[#2b2118]/12 bg-white px-2.5 py-1 text-xs font-semibold text-[#3a3128]"
                    >
                      {spec}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => addToBag(product)}
                  className="mt-5 h-11 w-full rounded-md bg-[#17130f] text-sm font-bold text-[#fff9ef] transition hover:bg-[#b93420]"
                >
                  Add to bag
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        id="craft"
        className="border-y border-[#2b2118]/10 bg-[#e8efe5] py-16"
      >
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
          <div>
            <p className="text-sm font-bold uppercase text-[#1f5f3f]">
              Made for flame
            </p>
            <h2 className="mt-2 text-3xl font-black text-[#17130f] sm:text-4xl">
              More blister. Less chasing peppers through the grates.
            </h2>
            <p className="mt-5 text-base leading-7 text-[#4b4338]">
              The raised, perforated walls let heat circulate while the brushed
              tray keeps tender peppers together. Stout handles give you a
              clean lift even with gloves.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {["No-roll tray walls", "High-heat rivets", "Easy oil cleanup", "Table-ready finish"].map(
                (item) => (
                  <div
                    key={item}
                    className="rounded-lg border border-[#1f5f3f]/18 bg-white/70 p-4 text-sm font-bold text-[#1f3528]"
                  >
                    {item}
                  </div>
                ),
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {gallery.map((item, index) => (
              <figure
                key={item.title}
                className={`overflow-hidden rounded-lg bg-white shadow-sm ${
                  index === 0 ? "sm:col-span-2" : ""
                }`}
              >
                <div className="relative aspect-[16/9]">
                  <Image
                    src={item.image}
                    alt={item.alt}
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="border-t border-[#2b2118]/10 px-4 py-3 text-sm font-bold text-[#3a3128]">
                  {item.title}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section id="specs" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-sm font-bold uppercase text-[#b93420]">
              Bench specs
            </p>
            <h2 className="mt-2 text-3xl font-black text-[#17130f] sm:text-4xl">
              Built like cookware, tuned like grill gear.
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Material", "18/8 brushed stainless steel"],
              ["Wall pattern", "Offset airflow perforations"],
              ["Handle profile", "Glove-friendly side lift"],
              ["Care", "Dishwasher safe after cooling"],
              ["Best for", "Bell peppers, poblanos, shishitos"],
              ["Warranty", "Lifetime manufacturing coverage"],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-lg border border-[#2b2118]/12 bg-[#fffaf2] p-5"
              >
                <p className="text-xs font-bold uppercase text-[#776959]">
                  {label}
                </p>
                <p className="mt-2 text-base font-bold text-[#17130f]">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#2b2118]/10 bg-[#17130f] px-4 py-8 text-[#fff9ef] sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 text-sm sm:flex-row">
          <p className="font-bold">Embercraft Pepper Roasters</p>
          <p className="text-[#d8c5aa]">
            Frontend demo store with a deliberately retained bag-add leak.
          </p>
        </div>
      </footer>

      <div
        className={`fixed inset-0 z-50 transition ${
          isBagOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        aria-hidden={!isBagOpen}
      >
        <button
          type="button"
          className={`absolute inset-0 bg-black/35 transition-opacity ${
            isBagOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setIsBagOpen(false)}
          aria-label="Close bag"
        />
        <aside
          className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#fffaf2] shadow-2xl transition-transform duration-300 ${
            isBagOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#2b2118]/10 p-5">
            <div>
              <p className="text-xs font-bold uppercase text-[#b93420]">
                Your bag
              </p>
              <h2 className="text-2xl font-black text-[#17130f]">
                {bagCount} {bagCount === 1 ? "item" : "items"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setIsBagOpen(false)}
              className="grid size-10 place-items-center rounded-md border border-[#2b2118]/15 text-xl font-bold text-[#17130f] transition hover:border-[#b93420] hover:text-[#b93420]"
              aria-label="Close bag"
            >
              x
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {bag.length === 0 ? (
              <div className="grid min-h-72 place-items-center rounded-lg border border-dashed border-[#2b2118]/20 bg-white p-8 text-center">
                <div>
                  <p className="text-lg font-black text-[#17130f]">
                    Your roaster stack is empty.
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[#6d5f50]">
                    Add a tray or bundle and it will land here.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {bag.map((line) => (
                  <div
                    key={line.product.id}
                    className="grid grid-cols-[88px_1fr] gap-4 rounded-lg border border-[#2b2118]/10 bg-white p-3"
                  >
                    <div className="relative aspect-square overflow-hidden rounded-md bg-[#e5ded2]">
                      <Image
                        src={line.product.image}
                        alt={line.product.imageAlt}
                        fill
                        sizes="88px"
                        className="object-cover"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between gap-3">
                        <h3 className="font-bold text-[#17130f]">
                          {line.product.name}
                        </h3>
                        <p className="font-mono text-sm font-bold text-[#1f5f3f]">
                          {formatPrice(line.product.price * line.quantity)}
                        </p>
                      </div>
                      <p className="mt-1 text-sm text-[#6d5f50]">
                        Qty {line.quantity} - {line.product.finish}
                      </p>
                      <p className="mt-3 text-xs font-bold uppercase text-[#b93420]">
                        {line.product.includes.join(" / ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[#2b2118]/10 p-5">
            <div className="mb-4 rounded-lg border border-[#1f5f3f]/18 bg-[#eef6ec] p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold text-[#1f3528]">
                  Debug retention
                </span>
                <span className="font-mono font-bold text-[#1f5f3f]">
                  {leakCount}
                </span>
              </div>
              <p className="mt-1 text-xs leading-5 text-[#526052]">
                Inspect window.__pepperRoasterLeak after adding items.
              </p>
            </div>
            <div className="mb-4 flex items-center justify-between text-lg font-black">
              <span>Subtotal</span>
              <span className="font-mono">{formatPrice(subtotal)}</span>
            </div>
            <button
              type="button"
              className="h-12 w-full rounded-md bg-[#c43a21] text-sm font-bold text-white transition hover:bg-[#d64c2f]"
            >
              Checkout demo
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}

function getApiUrl(path: string) {
  if (!API_BASE_URL) {
    return path;
  }

  return new URL(path, API_BASE_URL).toString();
}
