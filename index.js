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
  const { checkoutId, debug } = req.body;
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
    const checkoutRes = await fetch(
      `${BASE_URL}/checkouts/${checkoutId}?include=consignments,cart`,
      {
        headers: {
          "X-Auth-Token": ACCESS_TOKEN,
          "Accept": "application/json"
        }
      }
    );
    const checkoutData = await checkoutRes.json();
    const checkout = checkoutData.data;

    if (!checkout) {
      return res.status(404).json({ error: "Checkout not found" });
    }

    const consignment = checkout.consignments?.[0];
    if (!consignment) {
      return res.status(200).json({
        success: false,
        message: "No consignments on checkout",
        currentShipping: 0
      });
    }

    // BigCommerce may return shipping in different places – check all
    let currentShipping = parseFloat(checkout.shippingCostTotal) || 0;
    if (currentShipping === 0 && checkout.cart?.shippingCostTotal != null) {
      currentShipping = parseFloat(checkout.cart.shippingCostTotal) || 0;
    }
    if (currentShipping === 0 && Array.isArray(checkout.consignments)) {
      const fromConsignments = checkout.consignments.reduce((sum, c) => {
        const cost = c.selectedShippingOption?.cost ?? c.shippingCost;
        return sum + (parseFloat(cost) || 0);
      }, 0);
      if (fromConsignments > 0) currentShipping = fromConsignments;
    }

    const roundedShipping = Math.round(currentShipping * 100) / 100;
    const payload = {
      success: true,
      capped: false,
      currentShipping: roundedShipping,
      message: "No cap needed – shipping already at or below $850"
    };
    if (debug) {
      payload.debug = {
        checkoutShippingCostTotal: checkout.shippingCostTotal,
        cartShippingCostTotal: checkout.cart?.shippingCostTotal,
        consignmentSelectedCost: consignment.selectedShippingOption?.cost,
        consignmentShippingCost: consignment.shippingCost
      };
    }

    if (currentShipping <= SHIPPING_CAP) {
      return res.status(200).json(payload);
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
      const errPayload = {
        error: "Failed to update shipping on checkout",
        details: errText,
        currentShipping: roundedShipping
      };
      if (debug) {
        errPayload.debug = {
          checkoutShippingCostTotal: checkout.shippingCostTotal,
          cartShippingCostTotal: checkout.cart?.shippingCostTotal,
          consignmentSelectedCost: consignment.selectedShippingOption?.cost
        };
      }
      return res.status(502).json(errPayload);
    }

    console.log(`Checkout ${checkout.id}: shipping capped at $${SHIPPING_CAP} (was $${currentShipping})`);
    const cappedPayload = {
      success: true,
      capped: true,
      currentShipping: roundedShipping,
      originalShipping: roundedShipping,
      cappedShipping: SHIPPING_CAP,
      message: "Shipping capped at $850"
    };
    if (debug) {
      cappedPayload.debug = {
        checkoutShippingCostTotal: checkout.shippingCostTotal,
        cartShippingCostTotal: checkout.cart?.shippingCostTotal
      };
    }
    return res.status(200).json(cappedPayload);
  } catch (err) {
    console.error("cap-shipping error:", err);
    return res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Shipping Cap API running on port ${PORT} (cap: $${SHIPPING_CAP})`);
});
