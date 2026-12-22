# MacroCFO

Finds the lowest-cost way for a hostel student to close this week's protein gap on Swiggy. It builds one Instamart basket, adds Food orders only on nights where they lower the total, and stops before checkout.

Independent competition prototype, not a Swiggy app. A deployed copy opens with sample data; live data there depends on Swiggy accepting its address (see below).

## Run

```bash
npm install
npm test
npm run build
npm run dev
```

Open http://localhost:3000 (not 127.0.0.1). Use a 390 px wide window for the video.

## What it does with Swiggy's MCP servers

| Server | Used for | Tools |
|---|---|---|
| Instamart | Prices, stock and pack sizes for the plan; search ranked by cost per gram; go-to items; exact bill; orders | `get_addresses`, `search_products`, `your_go_to_items`, `get_cart`, `update_cart`, `clear_cart`, `get_orders`, `get_delivery_status` |
| Food | Dishes for the plan; restaurant and dish search; menus; coupons (shown, never applied); exact bill; order tracking | `search_restaurants`, `search_menu`, `get_restaurant_menu`, `fetch_food_coupons`, `get_food_cart`, `update_food_cart`, `flush_food_cart`, `get_food_orders`, `get_food_order_details`, `get_food_delivery_status`, `track_food_order` |
| Dineout | Places to eat that fit what is left of the budget, with table times | `search_restaurants_dineout`, `get_restaurant_details`, `get_available_slots` |
| Scenes | Events that fit what is left | `discover_events`, `get_events_collection`, `search_events`, `get_event_details`, `list_event_shows` |

**Always blocked** (`lib/swiggy/guard.ts`): ordering, paying, booking a table or event, applying coupons, and adding or deleting addresses. Any tool not on the allow list is refused too. Cart changes need the consent tick each time and an empty cart.

Both modes run the same code (`lib/swiggy/ops.ts`). Simulated mode answers the calls from local sample data; live mode sends them to Swiggy from the local server, so tokens never reach the page.

## Status

- **Simulated mode:** complete, no login or network calls.
- **Live mode:** built from Swiggy's published schemas and tested against a local stand-in with the same response shapes. It has **not** been run against a real Swiggy account. Do not claim live integration until the check below passes.

### First live run

1. Tap **SIMULATED** at the top, then **Connect to Swiggy**, sign in on Swiggy's page and pick an address.
2. Tap **Run the check**. It tries 11 tools and reports field names only, never your details. Any "Problem" line shows what to fix.
3. Empty your Instamart cart in the Swiggy app, open the plan, then **Review plan** and **Get exact bill**. Compare the bill with the app and check the cart is empty afterwards.
4. Check that each "On Instamart: ..." line is the product you expect, and check its label for allergens.

### Live prices on Vercel

The app finds its own Vercel address, so **Connect to Swiggy** starts Swiggy's sign-in there with no settings. Each visitor signs in to their own Swiggy account; tokens stay in that visitor's secure cookies.

Swiggy decides whether to accept the site. Its docs require HTTPS addresses to be allowlisted, exactly as `https://YOUR-SITE/api/auth/callback`. If sign-in is refused, ask builders@swiggy.in or use its access form. Swiggy also asks that material is not shared publicly without its approval.

For a custom domain, set `APP_ORIGIN=https://YOUR-SITE` and redeploy.

## Before recording

In simulated mode every price, fee and protein figure is a placeholder until you replace it. `data/sim-world.json` holds made-up restaurants, orders and events. The yellow banner goes away only when all three `capturedAt` values are set.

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
- **A live dish counts towards the plan** only if its name matches `data/dishes.json`, it is in stock and it has no size to choose. Swiggy gives no allergen data, so with any allergy set, live dishes stay out of the plan.
- **Cart clean-up** happens only if everything in the cart is what this run added. Otherwise the app leaves it and says so.
- **Unknown dishes** block the plan until the user enters grams or counts them as zero.

Logos in `public/brand/` are Swiggy's own artwork, from its [brand guidelines](https://mcp.swiggy.com/builders/docs/operate/brand-guidelines/).
