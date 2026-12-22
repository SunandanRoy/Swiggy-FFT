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
- **Live mode (Instamart only):** built from Swiggy's published schemas and tested against a local stand-in. It has **not** been run against a real Swiggy account. Do not claim live integration until you have.
- **Live Food:** not built. Swiggy's docs do not describe the fields inside `update_food_cart.cartItems`, so pricing a meal would mean guessing.

### First live run

1. Run `npm run dev` on your own computer and open http://localhost:3000 (not 127.0.0.1).
2. Empty your Instamart cart in the Swiggy app.
3. On the Plan screen choose "Connect to Swiggy", sign in, connect again, and pick an address.
4. Check each "On Instamart: ..." line is really the product you expect, and check its label for allergens.
5. Choose "Price with my Swiggy cart". Compare the bill with the app, and check the cart is empty afterwards.

## Before recording

Every price, fee and protein figure is a placeholder until you replace it. The yellow banner goes away only when all three `capturedAt` values are set.

| File | Replace |
|---|---|
| `data/catalog.json` | `price`, and protein from pack labels. Then set `source: "label"`, `verified: true`, and the file's `capturedAt` (ISO time) |
| `data/fees.json` | One entry per real cart: its item total, fee lines and taxes. Then `capturedAt` |
| `data/food-samples.json` | Real meals, prices and allergens. Use `"unknown"` if allergens are not stated. Then `capturedAt` |

To show a Food night: Non-veg, 80 kg, No cooking, Milk and Peanut allergies, sample "Veg mess".

## How some rules are applied

- **Fees** come from the observed cart closest in value. No fee rule is guessed.
- **Days covered by the basket** are plan days with a gap and no Food order.
- **The basket closes the total gap over its days**, not each day separately, as the spec defines.
- **When no plan is feasible**, plans are ranked by how much of the gap they close, not raw protein. Otherwise one large meal could hide a shortfall on other days.
- **A live product is used only on a confident match**: right words, exact pack size, in stock, and no allergen word the item is not tagged with. Protein still comes from `data/catalog.json`.
- **Cart clean-up** happens only if everything in the cart is what this run added. Otherwise the app leaves it and says so.
- **Unknown dishes** block the plan until the user enters grams or counts them as zero.

Logos in `public/brand/` are Swiggy's own artwork, from its [brand guidelines](https://mcp.swiggy.com/builders/docs/operate/brand-guidelines/).
