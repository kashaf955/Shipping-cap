import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Health check endpoint
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "Shipping Cap API is running" });
});

// Get product details endpoint
app.get("/product/:productId", async (req, res) => {
  const { productId } = req.params;
  
  if (!productId) {
    return res.status(400).json({ error: "Missing product ID" });
  }

  const STORE_HASH = process.env.STORE_HASH;
  const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
  const BASE_URL = `https://api.bigcommerce.com/stores/${STORE_HASH}/v3`;

  if (!STORE_HASH || !ACCESS_TOKEN) {
    return res.status(500).json({ error: "Missing BigCommerce credentials" });
  }

  try {
    // Fetch product details
    const productRes = await fetch(
      `${BASE_URL}/catalog/products/${productId}`,
      {
        headers: {
          "X-Auth-Token": ACCESS_TOKEN,
          "Accept": "application/json"
        }
      }
    );

    if (!productRes.ok) {
      if (productRes.status === 404) {
        return res.status(404).json({ error: "Product not found" });
      }
      return res.status(productRes.status).json({ 
        error: `Failed to fetch product: ${productRes.statusText}` 
      });
    }

    const productData = await productRes.json();
    const product = productData.data;

    if (!product) {
      return res.status(404).json({ error: "Product data is empty" });
    }

    // Check for fixdshipping field in multiple locations
    let fixdshippingValue = 0;
    let fixdshippingSource = null;
    let fixdshippingDetails = {
      customFields: null,
      directProperties: {},
      detectedValue: 0,
      detectedSource: null,
      hasFixedShipping: false
    };

    // Method 1: Check custom_fields (most common location)
    if (product.custom_fields && Array.isArray(product.custom_fields)) {
      const fixdshippingField = product.custom_fields.find(
        field => {
          const fieldName = (field.name || "").toLowerCase().trim();
          return fieldName === "fixdshipping" || 
                 fieldName === "fixedshipping" ||
                 fieldName === "fixed_shipping" ||
                 fieldName === "fixed-shipping" ||
                 fieldName === "fixd_shipping";
        }
      );
      
      if (fixdshippingField) {
        const value = fixdshippingField.value;
        fixdshippingDetails.customFields = {
          name: fixdshippingField.name,
          value: value,
          valueType: typeof value
        };

        // Handle string, number, or boolean values
        if (typeof value === "boolean") {
          fixdshippingValue = value ? 1 : 0;
        } else if (typeof value === "string") {
          const lowerValue = value.toLowerCase().trim();
          if (lowerValue === "true" || lowerValue === "yes" || lowerValue === "enabled" || lowerValue === "1") {
            fixdshippingValue = 1;
          } else {
            fixdshippingValue = parseFloat(value) || 0;
          }
        } else {
          fixdshippingValue = parseFloat(value) || 0;
        }
        fixdshippingSource = `custom_fields.${fixdshippingField.name}`;
      }
    }

    // Method 2: Check BigCommerce fixed_cost_shipping_price field (primary indicator)
    if (fixdshippingValue === 0) {
      if (product.fixed_cost_shipping_price !== undefined && product.fixed_cost_shipping_price !== null) {
        const fixedShippingPrice = parseFloat(product.fixed_cost_shipping_price) || 0;
        if (fixedShippingPrice > 0) {
          fixdshippingValue = fixedShippingPrice; // Use the actual shipping price as the value
          fixdshippingSource = "product.fixed_cost_shipping_price";
          fixdshippingDetails.directProperties.fixed_cost_shipping_price = product.fixed_cost_shipping_price;
        }
      }
    }

    // Method 3: Check other direct product properties (if fixed_cost_shipping_price didn't have it)
    if (fixdshippingValue === 0) {
      if (product.fixdshipping !== undefined) {
        fixdshippingValue = parseFloat(product.fixdshipping) || 0;
        fixdshippingSource = "product.fixdshipping";
        fixdshippingDetails.directProperties.fixdshipping = product.fixdshipping;
      } else if (product.fixdShipping !== undefined) {
        fixdshippingValue = parseFloat(product.fixdShipping) || 0;
        fixdshippingSource = "product.fixdShipping";
        fixdshippingDetails.directProperties.fixdShipping = product.fixdShipping;
      } else if (product.fixed_shipping !== undefined) {
        fixdshippingValue = parseFloat(product.fixed_shipping) || 0;
        fixdshippingSource = "product.fixed_shipping";
        fixdshippingDetails.directProperties.fixed_shipping = product.fixed_shipping;
      }
    }

    fixdshippingDetails.detectedValue = fixdshippingValue;
    fixdshippingDetails.detectedSource = fixdshippingSource;
    fixdshippingDetails.hasFixedShipping = fixdshippingValue !== 0;

    // Return product details with fixdshipping analysis
    return res.status(200).json({
      success: true,
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        price: product.price,
        weight: product.weight,
        type: product.type,
        fixed_cost_shipping_price: product.fixed_cost_shipping_price
      },
      fixdshipping: fixdshippingDetails,
      allCustomFields: product.custom_fields || [],
      rawProduct: {
        fixed_cost_shipping_price: product.fixed_cost_shipping_price,
        fixdshipping: product.fixdshipping,
        fixdShipping: product.fixdShipping,
        fixed_shipping: product.fixed_shipping
      }
    });
  } catch (err) {
    console.error("Error fetching product:", err);
    return res.status(500).json({ error: err.message });
  }
});

// Shipping cap endpoint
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
    // Fetch checkout
    const checkoutRes = await fetch(`${BASE_URL}/checkouts/${checkoutId}`, {
      headers: {
        "X-Auth-Token": ACCESS_TOKEN,
        "Accept": "application/json"
      }
    });
    const checkoutData = await checkoutRes.json();
    const checkout = checkoutData.data;

    if (!checkout) return res.status(404).json({ error: "Checkout not found" });

    const consignment = checkout.consignments?.[0];
    if (!consignment) return res.json({ message: "No consignments" });

    // Check if shipping is live rated (not fixed)
    const selectedShippingOption = consignment.selectedShippingOption;
    const isLiveRated = selectedShippingOption?.type === "live_rates";

    if (isLiveRated) {
      return res.status(200).json({ 
        success: false, 
        message: "Live rated shipping - cap not applicable" 
      });
    }

    // Get line items to check product shipping settings
    const lineItems = checkout.cart?.lineItems?.physicalItems || [];
    
    if (lineItems.length === 0) {
      return res.status(200).json({ 
        success: false, 
        message: "No physical items in cart" 
      });
    }

    // Check if products have fixed shipping enabled (fixdshipping != 0)
    let hasFixedShippingProducts = false;
    let productDetails = [];

    for (const item of lineItems) {
      if (item.productId) {
        try {
          // Fetch product details to check fixdshipping field
          const productRes = await fetch(
            `${BASE_URL}/catalog/products/${item.productId}`,
            {
              headers: {
                "X-Auth-Token": ACCESS_TOKEN,
                "Accept": "application/json"
              }
            }
          );
          
          if (!productRes.ok) {
            console.warn(`Failed to fetch product ${item.productId}: ${productRes.status} ${productRes.statusText}`);
            continue;
          }

          const productData = await productRes.json();
          const product = productData.data;
          
          if (!product) {
            console.warn(`Product ${item.productId} data is empty`);
            continue;
          }

          // Check for fixdshipping field in multiple locations
          let fixdshippingValue = 0;
          let fixdshippingSource = null;

          // Method 1: Check custom_fields (most common location)
          if (product.custom_fields && Array.isArray(product.custom_fields)) {
            const fixdshippingField = product.custom_fields.find(
              field => {
                const fieldName = (field.name || "").toLowerCase().trim();
                return fieldName === "fixdshipping" || 
                       fieldName === "fixedshipping" ||
                       fieldName === "fixed_shipping" ||
                       fieldName === "fixed-shipping" ||
                       fieldName === "fixd_shipping";
              }
            );
            
            if (fixdshippingField) {
              const value = fixdshippingField.value;
              // Handle string, number, or boolean values
              if (typeof value === "boolean") {
                fixdshippingValue = value ? 1 : 0;
              } else if (typeof value === "string") {
                const lowerValue = value.toLowerCase().trim();
                if (lowerValue === "true" || lowerValue === "yes" || lowerValue === "enabled" || lowerValue === "1") {
                  fixdshippingValue = 1;
                } else {
                  fixdshippingValue = parseFloat(value) || 0;
                }
              } else {
                fixdshippingValue = parseFloat(value) || 0;
              }
              fixdshippingSource = "custom_fields";
            }
          }

          // Method 2: Check BigCommerce fixed_cost_shipping_price field (primary indicator)
          if (fixdshippingValue === 0) {
            if (product.fixed_cost_shipping_price !== undefined && product.fixed_cost_shipping_price !== null) {
              const fixedShippingPrice = parseFloat(product.fixed_cost_shipping_price) || 0;
              if (fixedShippingPrice > 0) {
                fixdshippingValue = fixedShippingPrice; // Use the actual shipping price as the value
                fixdshippingSource = "product.fixed_cost_shipping_price";
              }
            }
          }

          // Method 3: Check other direct product properties (if fixed_cost_shipping_price didn't have it)
          if (fixdshippingValue === 0) {
            if (product.fixdshipping !== undefined) {
              fixdshippingValue = parseFloat(product.fixdshipping) || 0;
              fixdshippingSource = "product.fixdshipping";
            } else if (product.fixdShipping !== undefined) {
              fixdshippingValue = parseFloat(product.fixdShipping) || 0;
              fixdshippingSource = "product.fixdShipping";
            } else if (product.fixed_shipping !== undefined) {
              fixdshippingValue = parseFloat(product.fixed_shipping) || 0;
              fixdshippingSource = "product.fixed_shipping";
            }
          }

          // Log product details for debugging
          const productInfo = {
            productId: item.productId,
            productName: product.name || "Unknown",
            fixdshippingValue: fixdshippingValue,
            source: fixdshippingSource || "not found",
            hasFixedShipping: fixdshippingValue !== 0
          };
          
          productDetails.push(productInfo);
          console.log(`Product ${item.productId} (${product.name}): fixdshipping = ${fixdshippingValue} (from ${fixdshippingSource || "not found"})`);

          // If any product has fixed shipping enabled (fixdshipping != 0), mark it
          if (fixdshippingValue !== 0) {
            hasFixedShippingProducts = true;
          }
        } catch (productErr) {
          console.error(`Error fetching product ${item.productId}:`, productErr.message);
          productDetails.push({
            productId: item.productId,
            error: productErr.message
          });
        }
      }
    }

    // Log summary
    console.log(`Checked ${lineItems.length} products. Fixed shipping products found: ${hasFixedShippingProducts}`);
    console.log("Product details:", JSON.stringify(productDetails, null, 2));

    // Only apply cap if there are fixed shipping products
    if (!hasFixedShippingProducts) {
      return res.status(200).json({ 
        success: false, 
        message: "No fixed shipping products found (fixdshipping = 0 or not set)",
        productDetails: productDetails
      });
    }

    // Get current shipping cost from checkout
    const currentShippingCost = parseFloat(checkout.shippingCostTotal) || 0;

    // Cap shipping at $850 for fixed shipping products
    if (currentShippingCost > 850) {
      const newRate = {
        shipping_option: {
          id: "fixed-cap",
          description: "Fixed Shipping (Capped at $850)",
          type: "custom",
          cost: 850
        }
      };

      await fetch(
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

      console.log(`Capped fixed shipping for checkout ${checkout.id} at $850 (was $${currentShippingCost})`);
      return res.status(200).json({ 
        success: true, 
        capped: 850,
        originalShipping: currentShippingCost,
        message: "Fixed shipping capped at $850",
        productDetails: productDetails
      });
    }

    return res.status(200).json({ 
      success: false, 
      message: "No cap needed - shipping below $850",
      currentShipping: currentShippingCost,
      productDetails: productDetails
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message });
  }
});

// Checkout shipping cap endpoint - accepts product info from frontend
app.post("/checkout-shipping-cap", async (req, res) => {
  const { products } = req.body;
  
  if (!products || !Array.isArray(products) || products.length === 0) {
    return res.status(400).json({ error: "Missing or invalid products. Expected array of {productId, quantity}" });
  }

  const STORE_HASH = process.env.STORE_HASH;
  const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
  const BASE_URL = `https://api.bigcommerce.com/stores/${STORE_HASH}/v3`;

  if (!STORE_HASH || !ACCESS_TOKEN) {
    return res.status(500).json({ error: "Missing BigCommerce credentials" });
  }

  try {
    let totalFixedShipping = 0;
    let productDetails = [];
    let hasFixedShippingProducts = false;

    // Process each product in checkout
    for (const item of products) {
      const { productId, quantity } = item;
      
      if (!productId) {
        console.warn("Product item missing productId:", item);
        continue;
      }

      const itemQuantity = parseInt(quantity) || 1;

      try {
        // Fetch product details
        const productRes = await fetch(
          `${BASE_URL}/catalog/products/${productId}`,
          {
            headers: {
              "X-Auth-Token": ACCESS_TOKEN,
              "Accept": "application/json"
            }
          }
        );

        if (!productRes.ok) {
          console.warn(`Failed to fetch product ${productId}: ${productRes.status} ${productRes.statusText}`);
          continue;
        }

        const productData = await productRes.json();
        const product = productData.data;

        if (!product) {
          console.warn(`Product ${productId} data is empty`);
          continue;
        }

        // Check for fixed shipping value
        let fixedShippingPrice = 0;
        let fixdshippingSource = null;

        // Method 1: Check fixed_cost_shipping_price (BigCommerce standard field)
        if (product.fixed_cost_shipping_price !== undefined && product.fixed_cost_shipping_price !== null) {
          const price = parseFloat(product.fixed_cost_shipping_price) || 0;
          if (price > 0) {
            fixedShippingPrice = price;
            fixdshippingSource = "fixed_cost_shipping_price";
          }
        }

        // Method 2: Check custom_fields if fixed_cost_shipping_price is not set
        if (fixedShippingPrice === 0 && product.custom_fields && Array.isArray(product.custom_fields)) {
          const fixdshippingField = product.custom_fields.find(
            field => {
              const fieldName = (field.name || "").toLowerCase().trim();
              return fieldName === "fixdshipping" || 
                     fieldName === "fixedshipping" ||
                     fieldName === "fixed_shipping" ||
                     fieldName === "fixed-shipping" ||
                     fieldName === "fixd_shipping";
            }
          );
          
          if (fixdshippingField) {
            const value = fixdshippingField.value;
            if (typeof value === "boolean") {
              fixedShippingPrice = value ? 1 : 0;
            } else if (typeof value === "string") {
              const lowerValue = value.toLowerCase().trim();
              if (lowerValue === "true" || lowerValue === "yes" || lowerValue === "enabled" || lowerValue === "1") {
                fixedShippingPrice = 1;
              } else {
                fixedShippingPrice = parseFloat(value) || 0;
              }
            } else {
              fixedShippingPrice = parseFloat(value) || 0;
            }
            if (fixedShippingPrice > 0) {
              fixdshippingSource = `custom_fields.${fixdshippingField.name}`;
            }
          }
        }

        // Method 3: Check other direct properties
        if (fixedShippingPrice === 0) {
          if (product.fixdshipping !== undefined) {
            fixedShippingPrice = parseFloat(product.fixdshipping) || 0;
            if (fixedShippingPrice > 0) fixdshippingSource = "product.fixdshipping";
          } else if (product.fixdShipping !== undefined) {
            fixedShippingPrice = parseFloat(product.fixdShipping) || 0;
            if (fixedShippingPrice > 0) fixdshippingSource = "product.fixdShipping";
          } else if (product.fixed_shipping !== undefined) {
            fixedShippingPrice = parseFloat(product.fixed_shipping) || 0;
            if (fixedShippingPrice > 0) fixdshippingSource = "product.fixed_shipping";
          }
        }

        // If fixed_shipping = 0, do nothing (skip this product)
        if (fixedShippingPrice === 0) {
          productDetails.push({
            productId: product.id,
            productName: product.name || "Unknown",
            quantity: itemQuantity,
            fixedShippingPrice: 0,
            itemShippingTotal: 0,
            source: "not fixed shipping",
            note: "Product has fixed_shipping = 0, skipped"
          });
          continue;
        }

        // If fixed_shipping != 0, calculate shipping for this product
        hasFixedShippingProducts = true;
        const itemShippingTotal = fixedShippingPrice * itemQuantity;
        totalFixedShipping += itemShippingTotal;

        productDetails.push({
          productId: product.id,
          productName: product.name || "Unknown",
          quantity: itemQuantity,
          fixedShippingPrice: fixedShippingPrice,
          itemShippingTotal: itemShippingTotal,
          source: fixdshippingSource || "not found"
        });

        console.log(`Product ${product.id} (${product.name}): ${itemQuantity} × $${fixedShippingPrice} = $${itemShippingTotal}`);
      } catch (productErr) {
        console.error(`Error processing product ${productId}:`, productErr.message);
        productDetails.push({
          productId: productId,
          error: productErr.message
        });
      }
    }

    // Log summary
    console.log(`Checkout Summary: Total fixed shipping = $${totalFixedShipping.toFixed(2)}`);
    console.log("Product details:", JSON.stringify(productDetails, null, 2));

    // If no fixed shipping products found
    if (!hasFixedShippingProducts) {
      return res.status(200).json({
        success: false,
        hasFixedShippingProducts: false,
        message: "No fixed shipping products found (all products have fixed_shipping = 0)",
        totalFixedShipping: 0,
        cappedShipping: 0,
        productDetails: productDetails
      });
    }

    // Apply cap if total exceeds $850
    let cappedShipping = totalFixedShipping;
    const wasCapped = totalFixedShipping > 850;
    
    if (wasCapped) {
      cappedShipping = 850;
      console.log(`Shipping capped at $850 (was $${totalFixedShipping.toFixed(2)})`);
    } else {
      console.log(`Shipping total: $${totalFixedShipping.toFixed(2)} (no cap needed)`);
    }

    return res.status(200).json({
      success: true,
      hasFixedShippingProducts: true,
      totalFixedShipping: parseFloat(totalFixedShipping.toFixed(2)),
      cappedShipping: cappedShipping,
      wasCapped: wasCapped,
      capAmount: 850,
      productDetails: productDetails,
      message: wasCapped 
        ? `Fixed shipping capped at $850 (was $${totalFixedShipping.toFixed(2)})`
        : `Fixed shipping total: $${totalFixedShipping.toFixed(2)} (no cap needed)`
    });
  } catch (err) {
    console.error("Checkout shipping cap error:", err);
    return res.status(500).json({ error: err.message });
  }
});

// Cart shipping cap endpoint
app.post("/cart-shipping-cap", async (req, res) => {
  const { cartItems } = req.body;
  
  if (!cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
    return res.status(400).json({ error: "Missing or invalid cart items. Expected array of {productId, quantity}" });
  }

  const STORE_HASH = process.env.STORE_HASH;
  const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
  const BASE_URL = `https://api.bigcommerce.com/stores/${STORE_HASH}/v3`;

  if (!STORE_HASH || !ACCESS_TOKEN) {
    return res.status(500).json({ error: "Missing BigCommerce credentials" });
  }

  try {
    let totalFixedShipping = 0;
    let productDetails = [];
    let hasFixedShippingProducts = false;

    // Process each cart item
    for (const item of cartItems) {
      const { productId, quantity } = item;
      
      if (!productId) {
        console.warn("Cart item missing productId:", item);
        continue;
      }

      const itemQuantity = parseInt(quantity) || 1;

      try {
        // Fetch product details
        const productRes = await fetch(
          `${BASE_URL}/catalog/products/${productId}`,
          {
            headers: {
              "X-Auth-Token": ACCESS_TOKEN,
              "Accept": "application/json"
            }
          }
        );

        if (!productRes.ok) {
          console.warn(`Failed to fetch product ${productId}: ${productRes.status} ${productRes.statusText}`);
          continue;
        }

        const productData = await productRes.json();
        const product = productData.data;

        if (!product) {
          console.warn(`Product ${productId} data is empty`);
          continue;
        }

        // Check for fixed_cost_shipping_price (primary indicator)
        let fixedShippingPrice = 0;
        let fixdshippingSource = null;

        // Method 1: Check fixed_cost_shipping_price (BigCommerce standard field)
        if (product.fixed_cost_shipping_price !== undefined && product.fixed_cost_shipping_price !== null) {
          const price = parseFloat(product.fixed_cost_shipping_price) || 0;
          if (price > 0) {
            fixedShippingPrice = price;
            fixdshippingSource = "fixed_cost_shipping_price";
          }
        }

        // Method 2: Check custom_fields if fixed_cost_shipping_price is not set
        if (fixedShippingPrice === 0 && product.custom_fields && Array.isArray(product.custom_fields)) {
          const fixdshippingField = product.custom_fields.find(
            field => {
              const fieldName = (field.name || "").toLowerCase().trim();
              return fieldName === "fixdshipping" || 
                     fieldName === "fixedshipping" ||
                     fieldName === "fixed_shipping" ||
                     fieldName === "fixed-shipping" ||
                     fieldName === "fixd_shipping";
            }
          );
          
          if (fixdshippingField) {
            const value = fixdshippingField.value;
            if (typeof value === "boolean") {
              fixedShippingPrice = value ? 1 : 0;
            } else if (typeof value === "string") {
              const lowerValue = value.toLowerCase().trim();
              if (lowerValue === "true" || lowerValue === "yes" || lowerValue === "enabled" || lowerValue === "1") {
                fixedShippingPrice = 1;
              } else {
                fixedShippingPrice = parseFloat(value) || 0;
              }
            } else {
              fixedShippingPrice = parseFloat(value) || 0;
            }
            if (fixedShippingPrice > 0) {
              fixdshippingSource = `custom_fields.${fixdshippingField.name}`;
            }
          }
        }

        // Method 3: Check other direct properties
        if (fixedShippingPrice === 0) {
          if (product.fixdshipping !== undefined) {
            fixedShippingPrice = parseFloat(product.fixdshipping) || 0;
            if (fixedShippingPrice > 0) fixdshippingSource = "product.fixdshipping";
          } else if (product.fixdShipping !== undefined) {
            fixedShippingPrice = parseFloat(product.fixdShipping) || 0;
            if (fixedShippingPrice > 0) fixdshippingSource = "product.fixdShipping";
          } else if (product.fixed_shipping !== undefined) {
            fixedShippingPrice = parseFloat(product.fixed_shipping) || 0;
            if (fixedShippingPrice > 0) fixdshippingSource = "product.fixed_shipping";
          }
        }

        // Calculate shipping for this item
        if (fixedShippingPrice > 0) {
          hasFixedShippingProducts = true;
          const itemShippingTotal = fixedShippingPrice * itemQuantity;
          totalFixedShipping += itemShippingTotal;

          productDetails.push({
            productId: product.id,
            productName: product.name || "Unknown",
            quantity: itemQuantity,
            fixedShippingPrice: fixedShippingPrice,
            itemShippingTotal: itemShippingTotal,
            source: fixdshippingSource || "not found"
          });

          console.log(`Product ${product.id} (${product.name}): ${itemQuantity} × $${fixedShippingPrice} = $${itemShippingTotal}`);
        } else {
          productDetails.push({
            productId: product.id,
            productName: product.name || "Unknown",
            quantity: itemQuantity,
            fixedShippingPrice: 0,
            itemShippingTotal: 0,
            source: "not fixed shipping",
            note: "Product does not have fixed shipping"
          });
        }
      } catch (productErr) {
        console.error(`Error processing product ${productId}:`, productErr.message);
        productDetails.push({
          productId: productId,
          error: productErr.message
        });
      }
    }

    // Log summary
    console.log(`Cart Summary: Total fixed shipping = $${totalFixedShipping.toFixed(2)}`);
    console.log("Product details:", JSON.stringify(productDetails, null, 2));

    // If no fixed shipping products found
    if (!hasFixedShippingProducts) {
      return res.status(200).json({
        success: false,
        hasFixedShippingProducts: false,
        message: "No fixed shipping products found in cart",
        totalFixedShipping: 0,
        cappedShipping: 0,
        productDetails: productDetails
      });
    }

    // Apply cap if total exceeds $850
    const cappedShipping = totalFixedShipping > 850 ? 850 : totalFixedShipping;
    const wasCapped = totalFixedShipping > 850;

    return res.status(200).json({
      success: true,
      hasFixedShippingProducts: true,
      totalFixedShipping: parseFloat(totalFixedShipping.toFixed(2)),
      cappedShipping: cappedShipping,
      wasCapped: wasCapped,
      capAmount: 850,
      productDetails: productDetails,
      message: wasCapped 
        ? `Fixed shipping capped at $850 (was $${totalFixedShipping.toFixed(2)})`
        : `Fixed shipping total: $${totalFixedShipping.toFixed(2)} (no cap needed)`
    });
  } catch (err) {
    console.error("Cart shipping cap error:", err);
    return res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Shipping Cap API server running on port ${PORT}`);
});
