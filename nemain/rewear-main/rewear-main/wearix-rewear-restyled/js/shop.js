// ============================================================
// shop.js — Shop page: product grid, filters, sort
// Used on: shop.html
// ============================================================

const productsGrid = document.getElementById('productsGrid');
if (!productsGrid) throw new Error('shop.js loaded on wrong page');

let allProducts = [];
let currentCategory = 'all';
let currentSort = 'default';

// ---- WISHLIST ----
let wishlist = JSON.parse(localStorage.getItem('wearix-wishlist') || '[]');
function saveWishlist() { localStorage.setItem('wearix-wishlist', JSON.stringify(wishlist)); }

function initWishlistBtn(btn, productName) {
  if (wishlist.includes(productName)) { btn.textContent = '♥'; btn.style.color = '#8e1f1f'; }
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (btn.textContent === '♥') {
      btn.textContent = '♡'; btn.style.color = '';
      wishlist = wishlist.filter(i => i !== productName);
    } else {
      btn.textContent = '♥'; btn.style.color = '#8e1f1f';
      if (!wishlist.includes(productName)) wishlist.push(productName);
      showSuccess('Added to Wishlist', `${productName} saved to your wishlist.`, 'Got it');
    }
    saveWishlist();
  });
}

// ---- FILTER TABS ----
document.querySelectorAll('.filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentCategory = tab.getAttribute('data-category');
    applyFiltersAndSort();
  });
});

// ---- SORT ----
const sortSelect = document.getElementById('sortSelect');
if (sortSelect) sortSelect.addEventListener('change', e => { currentSort = e.target.value; applyFiltersAndSort(); });

// ---- APPLY FILTERS + SORT ----
function applyFiltersAndSort() {
  let filtered = currentCategory === 'all' ? [...allProducts] : allProducts.filter(p => p.category === currentCategory);
  if (currentSort === 'price_asc')  filtered.sort((a, b) => a.price - b.price);
  if (currentSort === 'price_desc') filtered.sort((a, b) => b.price - a.price);
  if (currentSort === 'rating')     filtered.sort((a, b) => b.rating - a.rating);
  const count = document.getElementById('resultsCount');
  if (count) count.textContent = `${filtered.length} product${filtered.length !== 1 ? 's' : ''}`;
  renderProducts(filtered);
}

// ---- RENDER ----
function renderProducts(products) {
  if (!products.length) { productsGrid.innerHTML = '<div class="products-loading">No products in this category.</div>'; return; }
  productsGrid.innerHTML = products.map(p => `
    <div class="product-card" data-category="${p.category}" data-id="${p.id}">
      <div class="product-image">
        <img src="${p.image_url}" alt="${p.name}" loading="lazy">
        <button class="wishlist-btn" aria-label="Add to wishlist">♡</button>
      </div>
      <div class="product-info">
        <h3 class="product-name">${p.name}</h3>
        <p class="product-price">${formatPrice(p.price)}${p.suggested_price ? ` <span class="product-suggested">Suggested: ${formatPrice(p.suggested_price)}</span>` : ''}</p>
        <div class="product-sizes">${(p.sizes || []).map(s => `<span class="size-tag">${s}</span>`).join('')}</div>
        <div class="product-rating">${starsFromRating(p.rating)}</div>
        <div class="product-actions">
          <button class="btn-view-details" onclick="viewProduct('${p.id}')">View Details</button>
          <button class="btn-buy-now" onclick="buyNow('${p.id}')">Buy Now</button>
        </div>
      </div>
    </div>`).join('');

  productsGrid.querySelectorAll('.product-card').forEach(card => {
    initWishlistBtn(card.querySelector('.wishlist-btn'), card.querySelector('.product-name').textContent.trim());
    // Remove the click handler since we now have specific buttons
  });
}

// ---- BUY NOW FUNCTIONALITY ----
function viewProduct(productId) {
  window.location.href = `product.html?id=${productId}`;
}

async function buyNow(productId) {
  // Find the product
  const product = allProducts.find(p => p.id === productId);
  if (!product) {
    showError('Product Not Found', 'The selected product could not be found.');
    return;
  }
  
  if (!product.in_stock) {
    showError('Out of Stock', 'This product is currently out of stock.');
    return;
  }
  
  // Get buyer information quickly
  const buyerInfo = await getBuyerInfoQuick(product);
  if (!buyerInfo) return; // User cancelled

  // Show loading
  showLoadingModal('Creating Order...', 'Setting up your payment...');

  try {
    // Create order directly
    const orderData = {
      product_id: product.id,
      buyer_name: buyerInfo.name,
      buyer_email: buyerInfo.email,
      buyer_phone: buyerInfo.phone,
      size_selected: buyerInfo.size,
      quantity: buyerInfo.quantity,
      total_price: product.price * buyerInfo.quantity
    };

    // Initialize order API
    const orderAPI = new OrderManagementAPI(db);
    const result = await orderAPI.createOrder(orderData);

    hideLoadingModal();

    if (result.success) {
      // Store buyer email for tracking
      localStorage.setItem('buyer_email', buyerInfo.email);
      
      // Redirect directly to payment
      window.location.href = `gcash-payment.html?order_id=${result.data.id}`;
    } else {
      throw new Error(result.error);
    }

  } catch (error) {
    hideLoadingModal();
    console.error('Order creation error:', error);
    showError('Order Failed', error.message || 'Failed to create order. Please try again.');
  }
}

// ---- QUICK BUYER INFO COLLECTION ----
async function getBuyerInfoQuick(product) {
  return new Promise((resolve) => {
    // Create quick info modal
    const modalHTML = `
      <div class="purchase-modal-overlay" id="purchaseModal">
        <div class="purchase-modal" data-product-id="${product.id}">
          <div class="modal-header">
            <h2>Buy ${product.name}</h2>
            <button class="modal-close" onclick="closePurchaseModal()">&times;</button>
          </div>
          
          <div class="modal-content">
            <div class="product-summary">
              <img src="${product.image_url}" alt="${product.name}" class="product-image-small">
              <div class="product-details">
                <h3>${product.name}</h3>
                <p class="price">${formatPrice(product.price)}</p>
                <p class="condition">Condition: ${product.condition || 'Good'}</p>
              </div>
            </div>
            
            <form id="quickPurchaseForm" class="purchase-form">
              <div class="form-group">
                <label for="buyerName">Full Name *</label>
                <input type="text" id="buyerName" name="buyerName" required placeholder="Enter your full name">
              </div>
              
              <div class="form-group">
                <label for="buyerEmail">Email Address *</label>
                <input type="email" id="buyerEmail" name="buyerEmail" required placeholder="Enter your email">
              </div>
              
              <div class="form-group">
                <label for="buyerPhone">Phone Number *</label>
                <input type="tel" id="buyerPhone" name="buyerPhone" required placeholder="Enter your phone number">
              </div>
              
              <div class="form-row">
                <div class="form-group">
                  <label for="selectedSize">Size *</label>
                  <select id="selectedSize" name="selectedSize" required>
                    <option value="">Select Size</option>
                    ${(product.sizes || []).map(size => `<option value="${size}">${size}</option>`).join('')}
                  </select>
                </div>
                
                <div class="form-group">
                  <label for="quantity">Quantity *</label>
                  <select id="quantity" name="quantity" required>
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">3</option>
                  </select>
                </div>
              </div>
              
              <div class="order-summary">
                <div class="summary-row">
                  <span>Subtotal:</span>
                  <span id="subtotal">${formatPrice(product.price)}</span>
                </div>
                <div class="summary-row">
                  <span>Shipping:</span>
                  <span>FREE</span>
                </div>
                <div class="summary-row total">
                  <span><strong>Total:</strong></span>
                  <span id="total"><strong>${formatPrice(product.price)}</strong></span>
                </div>
              </div>
              
              <div class="form-actions">
                <button type="button" class="btn-secondary" onclick="closePurchaseModal()">Cancel</button>
                <button type="submit" class="btn-primary">Proceed to Payment</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;
    
    // Add modal to page
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // Add event listeners
    document.getElementById('quantity').addEventListener('change', updateOrderTotal);
    
    // Handle form submission
    document.getElementById('quickPurchaseForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const formData = new FormData(e.target);
      
      const buyerInfo = {
        name: formData.get('buyerName'),
        email: formData.get('buyerEmail'),
        phone: formData.get('buyerPhone'),
        size: formData.get('selectedSize'),
        quantity: parseInt(formData.get('quantity'))
      };

      // Validate
      if (!buyerInfo.name || !buyerInfo.email || !buyerInfo.phone || !buyerInfo.size || !buyerInfo.quantity) {
        showError('Missing Information', 'Please fill in all required fields.');
        return;
      }

      closePurchaseModal();
      resolve(buyerInfo);
    });
    
    // Focus on first input
    setTimeout(() => {
      document.getElementById('buyerName').focus();
    }, 100);

    // Handle modal close
    window.closePurchaseModal = () => {
      const modal = document.getElementById('purchaseModal');
      if (modal) {
        modal.remove();
        resolve(null); // User cancelled
      }
    };
  });
}

// ---- LOAD FROM SUPABASE ----
async function loadProducts() {
  productsGrid.innerHTML = '<div class="products-loading">Loading products…</div>';
  const { data, error } = await db.from('products').select('*').eq('in_stock', true);
  if (error) {
    productsGrid.innerHTML = '<div class="products-loading">Could not load products.</div>';
    showError('Failed to Load', 'Could not load products. Please refresh.');
    console.error('[shop.js] loadProducts:', error.message);
    return;
  }
  allProducts = data;
  applyFiltersAndSort();
}

loadProducts();

function updateOrderTotal() {
  const quantity = parseInt(document.getElementById('quantity').value) || 1;
  const productId = document.querySelector('.purchase-modal').dataset.productId;
  const product = allProducts.find(p => p.id === productId);
  
  if (product) {
    const subtotal = product.price * quantity;
    document.getElementById('subtotal').textContent = formatPrice(subtotal);
    document.getElementById('total').querySelector('strong').textContent = formatPrice(subtotal);
  }
}