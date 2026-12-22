# MacroCFO

Finds the lowest-cost way for a hostel student to close this week's protein gap on Swiggy. It builds one Instamart basket, adds Food orders only on nights where they lower the total, and stops before checkout.

Competition prototype. Keep this repository private and do not deploy it.

## Run

```bash
npm install
npm test
npm run build
npm run dev
```

Open http://localhost:3000. Use a 390 px wide window for the video.

## Status

- **SIM mode:** complete, from setup to confirm. No network calls, no login.
- **Live mode:** not built. `lib/swiggy/guard.ts` (deny list, allow list, consent, empty-cart rule) is written and tested, but nothing calls Swiggy yet.

## Before recording

Every price, fee and protein figure is a placeholder until you replace it. The yellow banner goes away only when all three `capturedAt` values are set.

| File | Replace |
|---|---|
| `data/catalog.json` | `price`, and protein from pack labels. Then set `source: "label"`, `verified: true`, and the file's `capturedAt` (ISO time) |
| `data/fees.json` | One entry per real cart: its item total, fee lines and taxes. Then `capturedAt` |
| `data/food-samples.json` | Real meals, prices and allergens. Use `"unknown"` if allergens are not stated. Then `capturedAt` |
| `data/brand.json` | Put the official logos in `public/brand/` and set paths such as `"/brand/swiggy.png"` |

To show a Food night: Non-veg, 80 kg, No cooking, Milk and Peanut allergies, sample "Veg mess".

## How some rules are applied

- **Fees** come from the observed cart closest in value. No fee rule is guessed.
- **Days covered by the basket** are plan days with a gap and no Food order.
- **The basket closes the total gap over its days**, not each day separately, as the spec defines.
- **When no plan is feasible**, plans are ranked by how much of the gap they close, not raw protein. Otherwise one large meal could hide a shortfall on other days.
- **Unknown dishes** block the plan until the user enters grams or counts them as zero.
