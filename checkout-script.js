/**
 * BigCommerce Checkout Script for Shipping Cap
 * 
 * Instructions:
 * 1. Copy this script
 * 2. Go to BigCommerce Admin → Storefront → Script Manager
 * 3. Create a new script for "Checkout" location
 * 4. Paste this script and replace YOUR_API_URL with your deployed API endpoint
 * 5. Save and publish
 */

<script>
(function() {
  'use strict';

  // ⚠️ REPLACE THIS WITH YOUR DEPLOYED API URL ⚠️
  const API_URL = 'https://your-app.herokuapp.com/cap-shipping';
  const CHECKOUT_PRODUCTS_API_URL = 'https://your-app.herokuapp.com/checkout-shipping-cap';

  // Wait for checkout to be ready
  function waitForCheckout(callback) {
    if (typeof Checkout !== 'undefined' && window.bcCheckoutData?.checkout?.id) {
      callback();
    } else {
      setTimeout(() => waitForCheckout(callback), 100);
    }
  }

  // Get checkout ID from the page
  function getCheckoutId() {
    // Try multiple methods to get checkout ID
    return (
      window.bcCheckoutData?.checkout?.id ||
      window.checkout?.id ||
      document.querySelector('[data-checkout-id]')?.dataset?.checkoutId ||
      null
    );
  }

  // Get product information from checkout
  function getCheckoutProducts() {
    const products = [];
    
    // Method 1: Try to get from checkout data
    if (window.bcCheckoutData?.checkout?.cart?.lineItems?.physicalItems) {
      window.bcCheckoutData.checkout.cart.lineItems.physicalItems.forEach(item => {
        if (item.productId && item.quantity) {
          products.push({
            productId: item.productId,
            quantity: item.quantity
          });
        }
      });
      if (products.length > 0) return products;
    }

    // Method 2: Try to get from window.checkout
    if (window.checkout?.cart?.lineItems?.physicalItems) {
      window.checkout.cart.lineItems.physicalItems.forEach(item => {
        if (item.productId && item.quantity) {
          products.push({
            productId: item.productId,
            quantity: item.quantity
          });
        }
      });
      if (products.length > 0) return products;
    }

    // Method 3: Parse from DOM
    const checkoutItems = document.querySelectorAll('[data-product-id], .checkout-item, [data-line-item-id]');
    
    checkoutItems.forEach(element => {
      const productId = element.dataset.productId || 
                       element.querySelector('[data-product-id]')?.dataset?.productId;
      
      const quantityInput = element.querySelector('input[type="number"][name*="quantity"]');
      const quantity = quantityInput ? parseInt(quantityInput.value) || 1 : 1;

      if (productId) {
        const existingItem = products.find(item => item.productId === productId);
        if (existingItem) {
          existingItem.quantity += quantity;
        } else {
          products.push({
            productId: productId,
            quantity: quantity
          });
        }
      }
    });

    return products;
  }

  // Apply shipping cap using checkout ID (original method)
  async function applyShippingCap() {
    const checkoutId = getCheckoutId();
    
    if (!checkoutId) {
      console.warn('Shipping Cap: Checkout ID not found');
      return;
    }

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ checkoutId: checkoutId })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      
      if (result.success) {
        console.log('Shipping Cap: Applied successfully - capped at $850');
        // Reload checkout to show updated shipping
        setTimeout(() => {
          if (typeof Checkout !== 'undefined' && Checkout.refresh) {
            Checkout.refresh();
          } else {
            window.location.reload();
          }
        }, 500);
      } else {
        console.log('Shipping Cap:', result.message);
      }
    } catch (error) {
      console.error('Shipping Cap Error:', error);
    }
  }

  // Apply shipping cap using product information (new method)
  async function applyShippingCapFromProducts() {
    const products = getCheckoutProducts();
    
    if (!products || products.length === 0) {
      console.warn('Shipping Cap: No products found in checkout');
      return;
    }

    console.log('Shipping Cap: Calculating for', products.length, 'products');

    try {
      const response = await fetch(CHECKOUT_PRODUCTS_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ products: products })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      
      console.log('Shipping Cap Result:', result);

      if (result.success && result.hasFixedShippingProducts) {
        if (result.wasCapped) {
          console.log(`Shipping Cap: Applied - Capped at $850 (was $${result.totalFixedShipping})`);
        } else {
          console.log(`Shipping Cap: Total fixed shipping: $${result.totalFixedShipping} (no cap needed)`);
        }
        
        // Update shipping display if possible
        updateShippingDisplay(result.cappedShipping, result.wasCapped, result.totalFixedShipping);
      } else {
        console.log('Shipping Cap:', result.message || 'No fixed shipping products found');
      }
    } catch (error) {
      console.error('Shipping Cap Error:', error);
    }
  }

  // Update shipping display on checkout page
  function updateShippingDisplay(shippingAmount, wasCapped, originalAmount) {
    // Try multiple selectors for shipping display
    const shippingSelectors = [
      '[data-shipping-total]',
      '.shipping-cost',
      '.checkout-shipping .cost',
      '[data-checkout-shipping]',
      '.shipping .amount',
      '#shipping-total'
    ];

    let shippingElement = null;
    for (const selector of shippingSelectors) {
      shippingElement = document.querySelector(selector);
      if (shippingElement) break;
    }

    if (shippingElement) {
      const amountText = `$${shippingAmount.toFixed(2)}`;
      shippingElement.textContent = amountText;
      shippingElement.setAttribute('data-shipping-amount', shippingAmount);
      
      if (wasCapped) {
        shippingElement.classList.add('shipping-capped');
        shippingElement.setAttribute('title', `Shipping capped at $850 (original: $${originalAmount.toFixed(2)})`);
      } else {
        shippingElement.classList.remove('shipping-capped');
      }
    }
  }

  // Initialize when checkout is ready
  waitForCheckout(function() {
    // Apply cap on initial load - using product information method
    setTimeout(applyShippingCapFromProducts, 1000);
    // Also try the original method as fallback
    setTimeout(applyShippingCap, 1500);

    // Apply cap when shipping options change
    document.addEventListener('change', function(e) {
      const target = e.target;
      if (
        target.closest('[data-shipping-option]') ||
        target.closest('.shipping-option') ||
        target.name === 'shipping_method_id'
      ) {
        setTimeout(applyShippingCapFromProducts, 500);
        setTimeout(applyShippingCap, 700);
      }
    });

    // Apply cap when cart items change
    const observer = new MutationObserver(function(mutations) {
      let shouldApply = false;
      mutations.forEach(function(mutation) {
        if (mutation.type === 'childList' || mutation.type === 'attributes') {
          shouldApply = true;
        }
      });
      if (shouldApply) {
        setTimeout(applyShippingCapFromProducts, 500);
        setTimeout(applyShippingCap, 700);
      }
    });

    // Observe checkout container for changes
    const checkoutContainer = document.querySelector('.checkout') || 
                              document.querySelector('[data-checkout]') ||
                              document.body;
    
    if (checkoutContainer) {
      observer.observe(checkoutContainer, {
        childList: true,
        subtree: true,
        attributes: true
      });
    }
  });
})();
</script>

