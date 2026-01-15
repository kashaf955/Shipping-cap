# Shipping Cap API for BigCommerce

Express API that applies a $850 shipping cap to BigCommerce checkouts for fixed shipping products.

## Features

- ✅ Only applies to fixed shipping products (where `fixdshipping != 0`)
- ✅ Excludes live-rated shipping products
- ✅ Caps shipping at $850 for eligible products
- ✅ Automatically updates checkout shipping cost

## Setup

### 1. Install Dependencies

```powershell
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root:

```env
STORE_HASH=your_store_hash_here
ACCESS_TOKEN=your_api_token_here
PORT=3000
```

**How to get your BigCommerce credentials:**

1. **STORE_HASH**: Found in your BigCommerce admin panel → Settings → API Accounts
   - Or from your store URL: `https://store-XXXXXX.mybigcommerce.com` → `XXXXXX` is your store hash

2. **ACCESS_TOKEN**: 
   - Go to BigCommerce Admin → Settings → API Accounts
   - Create a new API account with these scopes:
     - `store_checkout`
     - `store_catalog_read`
   - Copy the OAuth Access Token

### 3. Deploy the Server

#### Option A: Deploy to a Cloud Service (Recommended)

**Heroku:**
```powershell
# Install Heroku CLI, then:
heroku create your-app-name
heroku config:set STORE_HASH=your_hash ACCESS_TOKEN=your_token
git push heroku main
```

**Vercel/Netlify:**
- Upload your project
- Set environment variables in the dashboard
- Deploy

**Railway/Render:**
- Connect your GitHub repo
- Set environment variables
- Deploy

#### Option B: Run Locally (for testing)

```powershell
npm start
```

The server will run on `http://localhost:3000`

## Integration with BigCommerce

### Cart Page Integration (Recommended for Cart Shipping Cap)

1. **Get your API URL**: After deploying, note your API URL (e.g., `https://your-app.herokuapp.com/cart-shipping-cap`)

2. **Add Script to BigCommerce Cart Page**:
   - Go to BigCommerce Admin → Storefront → Script Manager
   - Click "Create a Script"
   - Choose "Cart" as the location
   - Open `cart-script.js` from this project
   - Replace `YOUR_API_URL` with your deployed API endpoint
   - Paste the script and save

3. **How it works**:
   - The script automatically detects cart items on the cart page
   - Calculates total fixed shipping (quantity × fixed_cost_shipping_price)
   - If total exceeds $850, displays capped shipping amount
   - Updates in real-time when quantities change

### Method 1: Using Checkout Script (For Checkout Page)

1. **Get your API URL**: After deploying, note your API URL (e.g., `https://your-app.herokuapp.com/cap-shipping`)

2. **Add Script to BigCommerce Checkout**:
   - Go to BigCommerce Admin → Storefront → Script Manager
   - Click "Create a Script"
   - Choose "Checkout" as the location
   - Add this script:

```javascript
<script>
(function() {
  // Wait for checkout to be ready
  if (typeof Checkout === 'undefined') {
    setTimeout(arguments.callee, 100);
    return;
  }

  // Get checkout ID from the page
  const checkoutId = window.bcCheckoutData?.checkout?.id;
  if (!checkoutId) return;

  // Your API endpoint URL
  const API_URL = 'https://your-app.herokuapp.com/cap-shipping';

  // Function to apply shipping cap
  async function applyShippingCap() {
    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ checkoutId: checkoutId })
      });

      const result = await response.json();
      
      if (result.success) {
        console.log('Shipping capped at $850');
        // Reload checkout to show updated shipping
        window.location.reload();
      }
    } catch (error) {
      console.error('Error applying shipping cap:', error);
    }
  }

  // Apply cap when shipping options change
  document.addEventListener('change', function(e) {
    if (e.target.closest('[data-shipping-option]')) {
      setTimeout(applyShippingCap, 500);
    }
  });

  // Apply cap on page load
  setTimeout(applyShippingCap, 1000);
})();
</script>
```

3. **Replace `API_URL`** with your deployed API endpoint URL

4. **Save and Publish** the script

### Method 2: Using Webhook (Alternative)

1. Go to BigCommerce Admin → Settings → Webhooks
2. Create a new webhook:
   - **Event**: `Checkout Created` or `Checkout Updated`
   - **Destination URL**: `https://your-app.herokuapp.com/cap-shipping`
   - **Method**: POST
   - **Format**: JSON

Note: Webhook method requires parsing the webhook payload differently.

## Product Setup

For products that should have the shipping cap applied:

1. Go to your product in BigCommerce Admin
2. Add a custom field named `fixdshipping` with a value greater than 0
   - Or use the product property `fixdshipping` if available
3. Products with `fixdshipping = 0` will be excluded from the cap

## API Endpoints

- **POST `/cart-shipping-cap`** — Calculate and cap fixed shipping for cart items
  - Body: `{ "cartItems": [{ "productId": number, "quantity": number }] }`
  - Returns: `{ "success": boolean, "totalFixedShipping": number, "cappedShipping": number, "wasCapped": boolean }`
  - **Example**: If product has $250 fixed shipping and quantity is 4, total = $1000 → capped to $850

- **POST `/cap-shipping`** — Apply shipping cap to checkout
  - Body: `{ "checkoutId": "string" }`
  - Returns: `{ "success": boolean, "capped": 850, "originalShipping": number }`

- **GET `/product/:productId`** — Get product details and fixdshipping analysis
  - Returns: `{ "success": boolean, "product": {...}, "fixdshipping": {...} }`

- **GET `/`** — Health check
  - Returns: `{ "status": "ok", "message": "Shipping Cap API is running" }`

## Testing

1. Start your server: `npm start`
2. Test the endpoint:
```powershell
curl -X POST http://localhost:3000/cap-shipping -H "Content-Type: application/json" -d "{\"checkoutId\":\"your-checkout-id\"}"
```

## Troubleshooting

- **"Missing BigCommerce credentials"**: Check your `.env` file
- **"Checkout not found"**: Verify the checkout ID is correct
- **"No fixed shipping products found"**: Ensure products have `fixdshipping != 0` custom field
- **Shipping not updating**: Check browser console for errors and verify API URL is correct

## Notes

- The project uses ESM (`type: "module"` in `package.json`)
- Shipping cap only applies when shipping cost exceeds $850
- Live-rated shipping is automatically excluded
- The cap is applied in real-time during checkout
