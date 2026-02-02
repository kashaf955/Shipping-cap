# Postman – Shipping Cap API

Cap BigCommerce checkout shipping at $850. The API only uses the checkout shipping total (no product checks).

## Base URL

- **Local:** `http://localhost:3000`
- **Production:** Your deployed URL (e.g. `https://your-app.herokuapp.com`)

---

## 1. Health Check

**GET** `{{base_url}}/`

No headers or body.

**Response 200 OK**
```json
{
  "status": "ok",
  "message": "Shipping Cap API is running"
}
```

---

## 2. Apply Shipping Cap

**POST** `{{base_url}}/cap-shipping`

**Headers**
- `Content-Type: application/json`

**Body**
```json
{
  "checkoutId": "your-checkout-id"
}
```

### Responses

**200 – Shipping capped**
```json
{
  "success": true,
  "capped": true,
  "originalShipping": 1200.5,
  "cappedShipping": 850,
  "message": "Shipping capped at $850"
}
```

**200 – No cap needed**
```json
{
  "success": true,
  "capped": false,
  "currentShipping": 450,
  "message": "No cap needed – shipping already at or below $850"
}
```

**200 – No consignments**
```json
{
  "success": false,
  "message": "No consignments on checkout"
}
```

**400 – Missing checkout ID**
```json
{
  "error": "Missing checkout ID"
}
```

**404 – Checkout not found**
```json
{
  "error": "Checkout not found"
}
```

**502 – BigCommerce update failed**
```json
{
  "error": "Failed to update shipping on checkout",
  "details": "..."
}
```

---

## Postman setup

1. Import `Shipping_Cap_API.postman_collection.json`.
2. Import `Shipping_Cap_API.postman_environment.json` (optional).
3. Set **base_url** (e.g. `http://localhost:3000`) and **checkout_id** (a real BigCommerce checkout ID for testing).

---

## cURL examples

**Health check**
```bash
curl http://localhost:3000/
```

**Apply cap**
```bash
curl -X POST http://localhost:3000/cap-shipping \
  -H "Content-Type: application/json" \
  -d "{\"checkoutId\":\"your-checkout-id\"}"
```

---

## PowerShell examples

```powershell
# Health check
Invoke-RestMethod -Uri "http://localhost:3000/" -Method Get

# Apply cap
$body = @{ checkoutId = "your-checkout-id" } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:3000/cap-shipping" -Method Post -Body $body -ContentType "application/json"
```
