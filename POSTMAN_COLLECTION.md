# Postman Collection - Shipping Cap API

## Base URL
```
http://localhost:3000
```
*(Replace with your deployed URL if testing production, e.g., `https://your-app.herokuapp.com`)*

---

## Endpoint 1: Health Check

### Request Details
- **Method:** `GET`
- **URL:** `http://localhost:3000/`
- **Headers:** None required
- **Body:** None

### Postman Setup
1. Create a new request
2. Set method to **GET**
3. Enter URL: `http://localhost:3000/`
4. No headers needed
5. No body needed

### Expected Response
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "status": "ok",
  "message": "Shipping Cap API is running"
}
```

---

## Endpoint 2: Get Product Details

### Request Details
- **Method:** `GET`
- **URL:** `http://localhost:3000/product/:productId`
- **Headers:** None required
- **Body:** None
- **URL Parameters:** 
  - `productId` (required) - The BigCommerce product ID

### Postman Setup
1. Create a new request
2. Set method to **GET**
3. Enter URL: `http://localhost:3000/product/123` (replace `123` with your product ID)
4. No headers needed
5. No body needed

### Request Examples

#### Example 1: Get Product with ID 123
```
GET http://localhost:3000/product/123
```

#### Example 2: Get Product with ID 456
```
GET http://localhost:3000/product/456
```

### Expected Responses

#### Success Response: Product with Fixed Shipping Enabled
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": true,
  "product": {
    "id": 123,
    "name": "Sample Product",
    "sku": "PROD-123",
    "price": 99.99,
    "weight": 5.5,
    "type": "physical"
  },
  "fixdshipping": {
    "customFields": {
      "name": "fixdshipping",
      "value": "1",
      "valueType": "string"
    },
    "directProperties": {},
    "detectedValue": 1,
    "detectedSource": "custom_fields.fixdshipping",
    "hasFixedShipping": true
  },
  "allCustomFields": [
    {
      "id": 1,
      "name": "fixdshipping",
      "value": "1"
    }
  ],
  "rawProduct": {
    "fixdshipping": null,
    "fixdShipping": null,
    "fixed_shipping": null
  }
}
```

#### Success Response: Product without Fixed Shipping
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": true,
  "product": {
    "id": 456,
    "name": "Another Product",
    "sku": "PROD-456",
    "price": 49.99,
    "weight": 2.0,
    "type": "physical"
  },
  "fixdshipping": {
    "customFields": null,
    "directProperties": {},
    "detectedValue": 0,
    "detectedSource": null,
    "hasFixedShipping": false
  },
  "allCustomFields": [],
  "rawProduct": {
    "fixdshipping": null,
    "fixdShipping": null,
    "fixed_shipping": null
  }
}
```

#### Error Response: Product Not Found
**Status Code:** `404 Not Found`

**Response Body:**
```json
{
  "error": "Product not found"
}
```

#### Error Response: Missing Credentials
**Status Code:** `500 Internal Server Error`

**Response Body:**
```json
{
  "error": "Missing BigCommerce credentials"
}
```

### Response Fields Explained

- **`product`**: Basic product information (id, name, sku, price, weight, type)
- **`fixdshipping.customFields`**: The custom field that contains fixdshipping (if found)
- **`fixdshipping.directProperties`**: Direct product properties checked for fixdshipping
- **`fixdshipping.detectedValue`**: The detected numeric value (0 = not enabled, != 0 = enabled)
- **`fixdshipping.detectedSource`**: Where the value was found (e.g., "custom_fields.fixdshipping")
- **`fixdshipping.hasFixedShipping`**: Boolean indicating if fixed shipping is enabled
- **`allCustomFields`**: All custom fields on the product (for debugging)
- **`rawProduct`**: Raw product properties checked for fixdshipping

---

## Endpoint 3: Cart Shipping Cap

### Request Details
- **Method:** `POST`
- **URL:** `http://localhost:3000/cart-shipping-cap`
- **Headers:**
  - `Content-Type: application/json`
- **Body:** JSON with cart items array

### Postman Setup
1. Create a new request
2. Set method to **POST**
3. Enter URL: `http://localhost:3000/cart-shipping-cap`
4. Go to **Headers** tab and add:
   - Key: `Content-Type`
   - Value: `application/json`
5. Go to **Body** tab:
   - Select **raw**
   - Select **JSON** from dropdown
   - Enter the JSON body (see examples below)

### Request Body Examples

#### Example 1: Single Product with Multiple Quantity (Will be Capped)
```json
{
  "cartItems": [
    {
      "productId": 137,
      "quantity": 4
    }
  ]
}
```
*If product 137 has fixed_cost_shipping_price = $250, then 4 × $250 = $1000, which will be capped to $850*

#### Example 2: Multiple Products
```json
{
  "cartItems": [
    {
      "productId": 137,
      "quantity": 2
    },
    {
      "productId": 138,
      "quantity": 1
    }
  ]
}
```

#### Example 3: Single Product Below Cap
```json
{
  "cartItems": [
    {
      "productId": 137,
      "quantity": 2
    }
  ]
}
```
*If product 137 has fixed_cost_shipping_price = $250, then 2 × $250 = $500, which is below $850 cap*

### Expected Responses

#### Success Response 1: Shipping Capped
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": true,
  "hasFixedShippingProducts": true,
  "totalFixedShipping": 1000.00,
  "cappedShipping": 850,
  "wasCapped": true,
  "capAmount": 850,
  "productDetails": [
    {
      "productId": 137,
      "productName": "10 Gauge 22 Universal Blind Mount Box Bumper",
      "quantity": 4,
      "fixedShippingPrice": 250.00,
      "itemShippingTotal": 1000.00,
      "source": "fixed_cost_shipping_price"
    }
  ],
  "message": "Fixed shipping capped at $850 (was $1000.00)"
}
```

#### Success Response 2: No Cap Needed
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": true,
  "hasFixedShippingProducts": true,
  "totalFixedShipping": 500.00,
  "cappedShipping": 500.00,
  "wasCapped": false,
  "capAmount": 850,
  "productDetails": [
    {
      "productId": 137,
      "productName": "10 Gauge 22 Universal Blind Mount Box Bumper",
      "quantity": 2,
      "fixedShippingPrice": 250.00,
      "itemShippingTotal": 500.00,
      "source": "fixed_cost_shipping_price"
    }
  ],
  "message": "Fixed shipping total: $500.00 (no cap needed)"
}
```

#### Success Response 3: No Fixed Shipping Products
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": false,
  "hasFixedShippingProducts": false,
  "message": "No fixed shipping products found in cart",
  "totalFixedShipping": 0,
  "cappedShipping": 0,
  "productDetails": []
}
```

#### Error Response: Invalid Request
**Status Code:** `400 Bad Request`

**Response Body:**
```json
{
  "error": "Missing or invalid cart items. Expected array of {productId, quantity}"
}
```

### Response Fields Explained

- **`success`**: Whether the calculation was successful
- **`hasFixedShippingProducts`**: Whether any products in cart have fixed shipping
- **`totalFixedShipping`**: Sum of all fixed shipping costs (quantity × fixed_cost_shipping_price)
- **`cappedShipping`**: The final shipping amount (capped at $850 if needed)
- **`wasCapped`**: Boolean indicating if the cap was applied
- **`capAmount`**: The cap limit ($850)
- **`productDetails`**: Array showing each product's shipping calculation
- **`message`**: Human-readable summary

---

## Endpoint 4: Apply Shipping Cap (Checkout)

### Request Details
- **Method:** `POST`
- **URL:** `http://localhost:3000/cap-shipping`
- **Headers:**
  - `Content-Type: application/json`
- **Body:** JSON with checkout ID

### Postman Setup
1. Create a new request
2. Set method to **POST**
3. Enter URL: `http://localhost:3000/cap-shipping`
4. Go to **Headers** tab and add:
   - Key: `Content-Type`
   - Value: `application/json`
5. Go to **Body** tab:
   - Select **raw**
   - Select **JSON** from dropdown
   - Enter the JSON body (see examples below)

### Request Body Examples

#### Example 1: Valid Checkout ID
```json
{
  "checkoutId": "abc123def456"
}
```

#### Example 2: Another Valid Checkout ID
```json
{
  "checkoutId": "checkout_xyz789"
}
```

### Expected Responses

#### Success Response 1: Shipping Capped
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": true,
  "capped": 850,
  "originalShipping": 1200.50,
  "message": "Fixed shipping capped at $850"
}
```

#### Success Response 2: No Cap Needed (Shipping Below $850)
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": false,
  "message": "No cap needed - shipping below $850",
  "currentShipping": 450.00
}
```

#### Success Response 3: Live Rated Shipping (Not Applicable)
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": false,
  "message": "Live rated shipping - cap not applicable"
}
```

#### Success Response 4: No Fixed Shipping Products
**Status Code:** `200 OK`

**Response Body:**
```json
{
  "success": false,
  "message": "No fixed shipping products found (fixdshipping = 0)"
}
```

#### Error Response 1: Missing Checkout ID
**Status Code:** `400 Bad Request`

**Response Body:**
```json
{
  "error": "Missing checkout ID"
}
```

#### Error Response 2: Checkout Not Found
**Status Code:** `404 Not Found`

**Response Body:**
```json
{
  "error": "Checkout not found"
}
```

#### Error Response 3: Missing BigCommerce Credentials
**Status Code:** `500 Internal Server Error`

**Response Body:**
```json
{
  "error": "Missing BigCommerce credentials"
}
```

#### Error Response 4: Server Error
**Status Code:** `500 Internal Server Error`

**Response Body:**
```json
{
  "error": "Error message here"
}
```

---

## Postman Collection JSON

You can import this JSON directly into Postman:

```json
{
  "info": {
    "name": "Shipping Cap API",
    "description": "API endpoints for BigCommerce Shipping Cap functionality",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "Health Check",
      "request": {
        "method": "GET",
        "header": [],
        "url": {
          "raw": "http://localhost:3000/",
          "protocol": "http",
          "host": ["localhost"],
          "port": "3000",
          "path": [""]
        }
      },
      "response": []
    },
    {
      "name": "Apply Shipping Cap",
      "request": {
        "method": "POST",
        "header": [
          {
            "key": "Content-Type",
            "value": "application/json"
          }
        ],
        "body": {
          "mode": "raw",
          "raw": "{\n  \"checkoutId\": \"abc123def456\"\n}",
          "options": {
            "raw": {
              "language": "json"
            }
          }
        },
        "url": {
          "raw": "http://localhost:3000/cap-shipping",
          "protocol": "http",
          "host": ["localhost"],
          "port": "3000",
          "path": ["cap-shipping"]
        }
      },
      "response": []
    }
  ],
  "variable": [
    {
      "key": "base_url",
      "value": "http://localhost:3000",
      "type": "string"
    }
  ]
}
```

---

## Testing Steps

### 1. Test Health Check
1. Start your server: `npm start`
2. In Postman, create a GET request to `http://localhost:3000/`
3. Send the request
4. You should receive: `{ "status": "ok", "message": "Shipping Cap API is running" }`

### 2. Test Get Product Details Endpoint
1. Get a product ID from your BigCommerce store
2. In Postman, create a GET request to `http://localhost:3000/product/{productId}`
   - Replace `{productId}` with an actual product ID (e.g., `123`)
3. Send the request
4. Check the response to see:
   - Product details
   - Whether `fixdshipping` was detected
   - Where it was found (custom_fields or direct property)
   - The detected value and if fixed shipping is enabled

### 3. Test Cart Shipping Cap Endpoint
1. Get product IDs from your BigCommerce store
2. In Postman, create a POST request to `http://localhost:3000/cart-shipping-cap`
3. Add header: `Content-Type: application/json`
4. Add body with cart items:
   ```json
   {
     "cartItems": [
       {
         "productId": 137,
         "quantity": 4
       }
     ]
   }
   ```
5. Send the request
6. Check the response to see:
   - Total fixed shipping calculated
   - Whether it was capped at $850
   - Detailed breakdown per product

### 4. Test Shipping Cap Endpoint (Checkout)
1. Get a valid checkout ID from your BigCommerce store
2. In Postman, create a POST request to `http://localhost:3000/cap-shipping`
3. Add header: `Content-Type: application/json`
4. Add body:
   ```json
   {
     "checkoutId": "your-actual-checkout-id-here"
   }
   ```
5. Send the request
6. Check the response based on your checkout's shipping configuration

### 3. Test Error Cases
- **Missing checkoutId:** Send `{}` or `{ "checkoutId": "" }` → Should return 400
- **Invalid checkoutId:** Send a non-existent ID → Should return 404
- **Missing credentials:** Remove `.env` file temporarily → Should return 500

---

## Environment Variables in Postman

Create a Postman Environment with these variables:

| Variable | Initial Value | Current Value |
|----------|--------------|---------------|
| `base_url` | `http://localhost:3000` | `http://localhost:3000` |
| `checkout_id` | `abc123def456` | `abc123def456` |
| `product_id` | `123` | `123` |

Then use in requests:
- URL: `{{base_url}}/cap-shipping`
- Body: `{ "checkoutId": "{{checkout_id}}" }`

---

## Quick Test Commands

### Using cURL (Alternative to Postman)

**Health Check:**
```bash
curl http://localhost:3000/
```

**Get Product Details:**
```bash
curl http://localhost:3000/product/123
```

**Cart Shipping Cap:**
```bash
curl -X POST http://localhost:3000/cart-shipping-cap \
  -H "Content-Type: application/json" \
  -d "{\"cartItems\":[{\"productId\":137,\"quantity\":4}]}"
```

**Apply Shipping Cap (Checkout):**
```bash
curl -X POST http://localhost:3000/cap-shipping \
  -H "Content-Type: application/json" \
  -d "{\"checkoutId\":\"your-checkout-id\"}"
```

### Using PowerShell (Windows)
```powershell
# Health Check
Invoke-RestMethod -Uri "http://localhost:3000/" -Method Get

# Get Product Details
Invoke-RestMethod -Uri "http://localhost:3000/product/123" -Method Get

# Cart Shipping Cap
$cartBody = @{
    cartItems = @(
        @{
            productId = 137
            quantity = 4
        }
    )
} | ConvertTo-Json -Depth 3

Invoke-RestMethod -Uri "http://localhost:3000/cart-shipping-cap" -Method Post -Body $cartBody -ContentType "application/json"

# Cart Shipping Cap
$cartBody = @{
    cartItems = @(
        @{
            productId = 137
            quantity = 4
        }
    )
} | ConvertTo-Json -Depth 3

Invoke-RestMethod -Uri "http://localhost:3000/cart-shipping-cap" -Method Post -Body $cartBody -ContentType "application/json"

# Apply Shipping Cap (Checkout)
$body = @{
    checkoutId = "your-checkout-id"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/cap-shipping" -Method Post -Body $body -ContentType "application/json"
```

