# Shipping Cap API for BigCommerce

Express API that caps BigCommerce **checkout** shipping at **$850**. No product checks – it only looks at the checkout shipping total and caps it if it’s over $850.

## Features

- Caps checkout shipping at $850 when the total exceeds $850
- No product lookups or fixed-shipping logic
- Single endpoint: `POST /cap-shipping` with `checkoutId`
- Optional checkout script for Storefront Script Manager

## Setup

### 1. Install dependencies

```powershell
npm install
```

### 2. Environment variables

Copy the example env file and fill in your values:

```powershell
copy .env.example .env
```

Edit `.env`:

```env
STORE_HASH=your_store_hash
ACCESS_TOKEN=your_api_access_token
PORT=3000
```

**Getting BigCommerce credentials**

- **STORE_HASH**: BigCommerce Admin → Settings → API Accounts, or from store URL `https://store-XXXXXX.mybigcommerce.com` (use `XXXXXX`).
- **ACCESS_TOKEN**: Create an API account with scope **store_checkout** (read/write) and copy the OAuth Access Token.

### 3. Run locally

```powershell
npm start
```

Server runs at `http://localhost:3000`.

### 4. Deploy (optional)

Set `STORE_HASH`, `ACCESS_TOKEN`, and `PORT` in your host (Heroku, Railway, Render, etc.), then deploy. Use the deployed base URL in the checkout script.

## BigCommerce checkout script

1. Deploy the API and note the base URL (e.g. `https://your-app.herokuapp.com`).
2. In BigCommerce: **Storefront** → **Script Manager** → **Create a Script** → location **Checkout**.
3. Paste the contents of `checkout-script.js` and set `API_URL` to `https://your-app.herokuapp.com/cap-shipping`.
4. Save and publish.

The script calls the API when checkout is ready and when the shipping option changes; if shipping is over $850, the API caps it and the script refreshes checkout.

## API

| Method | Path           | Description                    |
|--------|----------------|--------------------------------|
| GET    | `/`            | Health check                  |
| POST   | `/cap-shipping`| Cap checkout shipping at $850 |

**POST /cap-shipping**

- **Body:** `{ "checkoutId": "string" }`
- **200 (capped):** `{ "success": true, "capped": true, "originalShipping": number, "cappedShipping": 850, "message": "..." }`
- **200 (no cap):** `{ "success": true, "capped": false, "currentShipping": number, "message": "..." }`
- **400:** Missing `checkoutId`
- **404:** Checkout not found
- **502:** BigCommerce API error updating shipping

See **POSTMAN_COLLECTION.md** and the Postman collection JSON for full request/response examples.

## Testing

```powershell
# Health check
curl http://localhost:3000/

# Cap shipping (use a real checkout ID from your store)
curl -X POST http://localhost:3000/cap-shipping -H "Content-Type: application/json" -d "{\"checkoutId\":\"your-checkout-id\"}"
```

Or import `Shipping_Cap_API.postman_collection.json` and the environment file into Postman.

## Troubleshooting

- **Missing BigCommerce credentials**: Ensure `.env` has `STORE_HASH` and `ACCESS_TOKEN`.
- **Checkout not found**: Use a valid checkout ID (e.g. from checkout page or BigCommerce API).
- **Shipping not updating**: Confirm the checkout script’s `API_URL` points to your deployed API and check the browser console for errors.

## Notes

- Project uses ESM (`"type": "module"` in `package.json`).
- Cap is applied only at checkout (cart page has no checkout ID).
- Cap amount is $850 and is set in `index.js` (`SHIPPING_CAP`).
