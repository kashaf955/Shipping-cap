/**
 * BigCommerce Cart Script for Shipping Cap
 * 
 * Instructions:
 * 1. Copy this script
 * 2. Go to BigCommerce Admin → Storefront → Script Manager
 * 3. Create a new script for "Cart" location
 * 4. Paste this script and replace YOUR_API_URL with your deployed API endpoint
 * 5. Save and publish
 */

<script>
(function() {
  'use strict';

  // ⚠️ REPLACE THIS WITH YOUR DEPLOYED API URL ⚠️
  const API_URL = 'https://your-app.herokuapp.com/cart-shipping-cap';

  // Wait for cart to be ready
  function waitForCart(callback) {
    if (typeof Cart !== 'undefined' || document.querySelector('[data-cart-content]') || document.querySelector('.cart')) {
      callback();
    } else {
      setTimeout(() => waitForCart(callback), 100);
    }
  }

  // Get cart items from the page
  function getCartItems() {
    const cartItems = [];
    
    // Method 1: Try to get from Cart API if available
    if (typeof Cart !== 'undefined' && Cart.items) {
      Cart.items.forEach(item => {
        if (item.product_id && item.quantity) {
          cartItems.push({
            productId: item.product_id,
            quantity: item.quantity
          });
        }
      });
      if (cartItems.length > 0) return cartItems;
    }

    // Method 2: Try to get from window.cartData
    if (window.cartData && window.cartData.items) {
      window.cartData.items.forEach(item => {
        if (item.product_id && item.quantity) {
          cartItems.push({
            productId: item.product_id,
            quantity: item.quantity
          });
        }
      });
      if (cartItems.length > 0) return cartItems;
    }

    // Method 3: Parse from DOM - look for cart item elements
    const cartItemElements = document.querySelectorAll('[data-cart-item], .cart-item, [data-product-id]');
    
    cartItemElements.forEach(element => {
      const productId = element.dataset.productId || 
                       element.querySelector('[data-product-id]')?.dataset?.productId ||
                       element.closest('[data-product-id]')?.dataset?.productId;
      
      const quantityInput = element.querySelector('input[type="number"][name*="quantity"], input[data-cart-item-quantity]');
      const quantity = quantityInput ? parseInt(quantityInput.value) || 1 : 1;

      if (productId) {
        // Check if we already have this product
        const existingItem = cartItems.find(item => item.productId === productId);
        if (existingItem) {
          existingItem.quantity += quantity;
        } else {
          cartItems.push({
            productId: productId,
            quantity: quantity
          });
        }
      }
    });

    // Method 4: Try to extract from data attributes on cart container
    if (cartItems.length === 0) {
      const cartContainer = document.querySelector('[data-cart-content], .cart, #cart');
      if (cartContainer) {
        const items = cartContainer.querySelectorAll('[data-product-id]');
        items.forEach(item => {
          const productId = item.dataset.productId;
          const quantityEl = item.querySelector('input[type="number"]');
          const quantity = quantityEl ? parseInt(quantityEl.value) || 1 : 1;
          
          if (productId) {
            const existingItem = cartItems.find(i => i.productId === productId);
            if (existingItem) {
              existingItem.quantity += quantity;
            } else {
              cartItems.push({ productId, quantity });
            }
          }
        });
      }
    }

    return cartItems;
  }

  // Update shipping display on cart page
  function updateShippingDisplay(shippingAmount, wasCapped, originalAmount) {
    // Try multiple selectors for shipping display
    const shippingSelectors = [
      '[data-shipping-total]',
      '.cart-totals .shipping',
      '.cart-summary .shipping',
      '.cart-total .shipping',
      '[data-cart-shipping]',
      '.shipping-cost',
      '#shipping-total'
    ];

    let shippingElement = null;
    for (const selector of shippingSelectors) {
      shippingElement = document.querySelector(selector);
      if (shippingElement) break;
    }

    if (shippingElement) {
      // Update the shipping amount
      const amountText = `$${shippingAmount.toFixed(2)}`;
      shippingElement.textContent = amountText;
      shippingElement.setAttribute('data-shipping-amount', shippingAmount);
      
      // Add visual indicator if capped
      if (wasCapped) {
        shippingElement.classList.add('shipping-capped');
        shippingElement.setAttribute('title', `Shipping capped at $850 (original: $${originalAmount.toFixed(2)})`);
        
        // Add a note if possible
        const note = shippingElement.parentElement.querySelector('.shipping-cap-note');
        if (!note) {
          const capNote = document.createElement('span');
          capNote.className = 'shipping-cap-note';
          capNote.textContent = ` (Capped at $850)`;
          capNote.style.color = '#d32f2f';
          capNote.style.fontSize = '0.9em';
          shippingElement.appendChild(capNote);
        }
      } else {
        shippingElement.classList.remove('shipping-capped');
        const note = shippingElement.querySelector('.shipping-cap-note');
        if (note) note.remove();
      }
    } else {
      // If no shipping element found, try to inject one
      const totalsContainer = document.querySelector('.cart-totals, .cart-summary, [data-cart-totals]');
      if (totalsContainer) {
        let shippingRow = totalsContainer.querySelector('.shipping-row');
        if (!shippingRow) {
          shippingRow = document.createElement('div');
          shippingRow.className = 'shipping-row';
          shippingRow.innerHTML = `
            <span class="shipping-label">Shipping:</span>
            <span class="shipping-amount" data-shipping-total>$${shippingAmount.toFixed(2)}</span>
          `;
          totalsContainer.appendChild(shippingRow);
        } else {
          const amountEl = shippingRow.querySelector('.shipping-amount, [data-shipping-total]');
          if (amountEl) {
            amountEl.textContent = `$${shippingAmount.toFixed(2)}`;
          }
        }
      }
    }

    // Update total if shipping is part of it
    const totalSelectors = [
      '[data-cart-total]',
      '.cart-total .total',
      '.cart-totals .total',
      '#cart-total'
    ];

    for (const selector of totalSelectors) {
      const totalElement = document.querySelector(selector);
      if (totalElement) {
        // Trigger cart total recalculation if Cart API is available
        if (typeof Cart !== 'undefined' && Cart.updateTotal) {
          Cart.updateTotal();
        }
        break;
      }
    }
  }

  // Calculate and apply shipping cap
  async function calculateShippingCap() {
    const cartItems = getCartItems();
    
    if (cartItems.length === 0) {
      console.warn('Shipping Cap: No cart items found');
      return;
    }

    console.log('Shipping Cap: Calculating for', cartItems.length, 'items');

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ cartItems: cartItems })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      
      console.log('Shipping Cap Result:', result);

      if (result.success && result.hasFixedShippingProducts !== false && result.totalFixedShipping > 0) {
        updateShippingDisplay(
          result.cappedShipping || result.totalFixedShipping || 0,
          result.wasCapped || false,
          result.totalFixedShipping || 0
        );
        
        if (result.wasCapped) {
          console.log(`Shipping Cap: Applied - Capped at $850 (was $${result.totalFixedShipping})`);
        } else {
          console.log(`Shipping Cap: Total fixed shipping: $${result.totalFixedShipping} (no cap needed)`);
        }
      } else {
        console.log('Shipping Cap:', result.message || 'No fixed shipping products found');
      }
    } catch (error) {
      console.error('Shipping Cap Error:', error);
    }
  }

  // Initialize when cart is ready
  waitForCart(function() {
    // Calculate on initial load
    setTimeout(calculateShippingCap, 1000);

    // Recalculate when quantity changes
    document.addEventListener('change', function(e) {
      const target = e.target;
      if (
        target.type === 'number' && 
        (target.name && target.name.includes('quantity')) ||
        target.hasAttribute('data-cart-item-quantity')
      ) {
        setTimeout(calculateShippingCap, 500);
      }
    });

    // Recalculate when items are removed
    document.addEventListener('click', function(e) {
      const target = e.target;
      if (
        target.closest('[data-cart-item-remove]') ||
        target.closest('.cart-item-remove') ||
        target.closest('[data-action="remove"]')
      ) {
        setTimeout(calculateShippingCap, 1000);
      }
    });

    // Observe cart container for changes
    const cartContainer = document.querySelector('[data-cart-content]') || 
                          document.querySelector('.cart') ||
                          document.querySelector('#cart') ||
                          document.body;
    
    if (cartContainer) {
      const observer = new MutationObserver(function(mutations) {
        let shouldRecalculate = false;
        mutations.forEach(function(mutation) {
          if (mutation.type === 'childList' || mutation.type === 'attributes') {
            shouldRecalculate = true;
          }
        });
        if (shouldRecalculate) {
          setTimeout(calculateShippingCap, 500);
        }
      });

      observer.observe(cartContainer, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-cart-item-quantity', 'value']
      });
    }

    // Also recalculate on Cart API updates if available
    if (typeof Cart !== 'undefined') {
      const originalUpdate = Cart.update;
      if (originalUpdate) {
        Cart.update = function() {
          const result = originalUpdate.apply(this, arguments);
          setTimeout(calculateShippingCap, 500);
          return result;
        };
      }
    }
  });
})();
</script>

