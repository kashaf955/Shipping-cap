import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const SHIPPING_CAP = 850;

app.use(express.json());

// Health check endpoint
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "Shipping Cap API is running" });
});

/**
 * Cap checkout shipping at $850.
 * Only looks at checkout shipping total – no product checks.
 * If shipping total > $850, we set it to $850.
 */
app.post("/cap-shipping", async (req, res) => {
  const { checkoutId } = req.body;
  if (!checkoutId) {
    return res.status(400).json({ error: "Missing checkout ID" });
  }

  const STORE_HASH = process.env.STORE_HASH;
  const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
  const BASE_URL = `https://api.bigcommerce.com/stores/${STORE_HASH}/v3`;

  if (!STORE_HASH || !ACCESS_TOKEN) {
    return res.status(500).json({ error: "Missing BigCommerce credentials" });
  }

  try {
    const checkoutRes = await fetch(`${BASE_URL}/checkouts/${checkoutId}`, {
      headers: {
        "X-Auth-Token": ACCESS_TOKEN,
        "Accept": "application/json"
      }
    });
    const checkoutData = await checkoutRes.json();
    const checkout = checkoutData.data;

    if (!checkout) {
      return res.status(404).json({ error: "Checkout not found" });
    }

    const consignment = checkout.consignments?.[0];
    if (!consignment) {
      return res.status(200).json({
        success: false,
        message: "No consignments on checkout"
      });
    }

    const currentShipping = parseFloat(checkout.shippingCostTotal) || 0;

    if (currentShipping <= SHIPPING_CAP) {
      return res.status(200).json({
        success: true,
        capped: false,
        currentShipping,
        message: "No cap needed – shipping already at or below $850"
      });
    }

    const newRate = {
      shipping_option: {
        id: "shipping-cap-850",
        description: "Shipping (Capped at $850)",
        type: "custom",
        cost: SHIPPING_CAP
      }
    };

    const putRes = await fetch(
      `${BASE_URL}/checkouts/${checkout.id}/consignments/${consignment.id}/shipping-options`,
      {
        method: "PUT",
        headers: {
          "X-Auth-Token": ACCESS_TOKEN,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(newRate)
      }
    );

    if (!putRes.ok) {
      const errText = await putRes.text();
      console.error("BigCommerce PUT shipping-options failed:", putRes.status, errText);
      return res.status(502).json({
        error: "Failed to update shipping on checkout",
        details: errText
      });
    }

    console.log(`Checkout ${checkout.id}: shipping capped at $${SHIPPING_CAP} (was $${currentShipping})`);
    return res.status(200).json({
      success: true,
      capped: true,
      originalShipping: currentShipping,
      cappedShipping: SHIPPING_CAP,
      message: "Shipping capped at $850"
    });
  } catch (err) {
    console.error("cap-shipping error:", err);
    return res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Shipping Cap API running on port ${PORT} (cap: $${SHIPPING_CAP})`);
});
