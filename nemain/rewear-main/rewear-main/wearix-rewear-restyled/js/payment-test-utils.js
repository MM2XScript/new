// ============================================================
// Payment Testing Utilities
// Helper functions for testing the payment transaction workflow
// ============================================================

/**
 * Payment Testing Class
 * Provides utilities for testing the complete payment workflow
 */
class PaymentTestUtils {
  constructor() {
    this.orderAPI = new OrderManagementAPI(db);
    this.testOrders = [];
    this.currentTimers = new Map();
  }

  /**
   * Create a mock product for testing
   */
  async createMockProduct() {
    try {
      const mockProduct = {
        name: 'Test Product - Vintage Denim Jacket',
        description: 'A test product for payment workflow testing',
        price: 99.99,
        sizes: ['S', 'M', 'L', 'XL'],
        in_stock: true,
        status: 'approved',
        seller_id: 'test-seller-123',
        category: 'Jackets',
        condition: 'Good',
        brand: 'Test Brand',
        image_url: 'https://via.placeholder.com/300x400/007bff/ffffff?text=Test+Product',
        created_at: new Date().toISOString()
      };

      const { data: product, error } = await db
        .from('products')
        .insert(mockProduct)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to create mock product: ${error.message}`);
      }

      this.logResult('order-creation-results', 'SUCCESS', `Mock product created with ID: ${product.id}`);
      
      // Auto-fill the product ID field
      document.getElementById('test-product-id').value = product.id;
      
      return {
        success: true,
        data: product
      };

    } catch (error) {
      this.logResult('order-creation-results', 'ERROR', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Create a test order
   */
  async createTestOrder() {
    try {
      const productId = document.getElementById('test-product-id').value;
      const buyerName = document.getElementById('test-buyer-name').value;
      const buyerEmail = document.getElementById('test-buyer-email').value;
      const size = document.getElementById('test-size').value;
      const quantity = parseInt(document.getElementById('test-quantity').value);
      const timerMinutes = parseInt(document.getElementById('test-timer-minutes').value);

      if (!productId || !buyerName || !buyerEmail) {
        throw new Error('Please fill in all required fields');
      }

      // Create order data
      const orderData = {
        product_id: productId,
        buyer_name: buyerName,
        buyer_email: buyerEmail,
        size_selected: size,
        quantity: quantity
      };

      // Create the order
      const result = await this.orderAPI.createOrder(orderData);

      if (!result.success) {
        throw new Error(result.error);
      }

      const order = result.data;

      // Update payment timer if different from default
      if (timerMinutes !== 15) {
        const newExpiry = new Date();
        newExpiry.setMinutes(newExpiry.getMinutes() + timerMinutes);
        
        await db
          .from('orders')
          .update({ payment_timer_expires: newExpiry.toISOString() })
          .eq('id', order.id);
      }

      // Store test order
      this.testOrders.push(order);

      // Auto-fill order ID fields
      document.getElementById('payment-order-id').value = order.id;
      document.getElementById('verify-order-id').value = order.id;
      document.getElementById('status-order-id').value = order.id;

      this.logResult('order-creation-results', 'SUCCESS', 
        `Order created successfully!\n` +
        `Order ID: ${order.id}\n` +
        `Total Price: ${formatPHP(order.total_price)}\n` +
        `Status: ${order.status}\n` +
        `Payment Timer: ${timerMinutes} minutes`
      );

      // Start timer display
      this.startTimerDisplay(order.id, timerMinutes);

      return result;

    } catch (error) {
      this.logResult('order-creation-results', 'ERROR', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Open payment interface for testing
   */
  openPaymentInterface() {
    const orderId = document.getElementById('payment-order-id').value;
    
    if (!orderId) {
      this.logResult('payment-results', 'ERROR', 'Please enter an order ID');
      return;
    }

    // Open payment page in new tab
    const paymentUrl = `gcash-payment.html?order_id=${orderId}`;
    window.open(paymentUrl, '_blank');
    
    this.logResult('payment-results', 'INFO', `Opened payment interface for order: ${orderId}`);
  }

  /**
   * Simulate payment proof upload
   */
  async simulatePaymentProof() {
    try {
      const orderId = document.getElementById('payment-order-id').value;
      const paymentMethod = document.getElementById('payment-method').value;

      if (!orderId) {
        throw new Error('Please enter an order ID');
      }

      // Create mock payment proof data
      const paymentData = {
        payment_method: paymentMethod,
        proof_of_payment_url: `https://storage.rewear.com/test-proofs/proof_${Date.now()}.jpg`,
        gcash_reference_number: paymentMethod === 'gcash' ? `GC${Date.now()}` : null
      };

      const result = await this.orderAPI.submitPaymentProof(orderId, paymentData);

      if (result.success) {
        this.logResult('payment-results', 'SUCCESS', 
          `Payment proof submitted successfully!\n` +
          `Payment Method: ${paymentMethod}\n` +
          `Reference: ${paymentData.gcash_reference_number || 'N/A'}\n` +
          `Status: Payment Submitted`
        );
      } else {
        throw new Error(result.error);
      }

    } catch (error) {
      this.logResult('payment-results', 'ERROR', error.message);
    }
  }

  /**
   * Check payment timer status
   */
  async checkPaymentTimer() {
    try {
      const orderId = document.getElementById('payment-order-id').value;

      if (!orderId) {
        throw new Error('Please enter an order ID');
      }

      const { data: order, error } = await db
        .from('orders')
        .select('payment_timer_expires, status')
        .eq('id', orderId)
        .single();

      if (error) {
        throw new Error(`Failed to fetch order: ${error.message}`);
      }

      const now = new Date();
      const expires = new Date(order.payment_timer_expires);
      const timeLeft = expires.getTime() - now.getTime();

      let statusMessage;
      if (timeLeft <= 0) {
        statusMessage = 'EXPIRED - Timer has expired';
      } else {
        const minutes = Math.floor(timeLeft / (1000 * 60));
        const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);
        statusMessage = `${minutes}:${seconds.toString().padStart(2, '0')} remaining`;
      }

      this.logResult('payment-results', 'INFO', 
        `Payment Timer Status:\n` +
        `Order Status: ${order.status}\n` +
        `Timer: ${statusMessage}\n` +
        `Expires At: ${expires.toLocaleString()}`
      );

    } catch (error) {
      this.logResult('payment-results', 'ERROR', error.message);
    }
  }

  /**
   * Verify payment (admin function)
   */
  async verifyPayment() {
    try {
      const orderId = document.getElementById('verify-order-id').value;
      const action = document.getElementById('verification-action').value;
      const notes = document.getElementById('verification-notes').value;

      if (!orderId) {
        throw new Error('Please enter an order ID');
      }

      // Update payment status
      const newStatus = action === 'approve' ? 'payment_confirmed' : 'payment_rejected';
      const result = await this.orderAPI.updateOrderStatus(orderId, newStatus, notes || `Payment ${action}d by admin`);

      if (result.success) {
        // Update payment record
        await db
          .from('order_payments')
          .update({
            payment_status: action === 'approve' ? 'verified' : 'rejected',
            admin_verified_at: new Date().toISOString(),
            verification_notes: notes
          })
          .eq('order_id', orderId);

        this.logResult('verification-results', 'SUCCESS', 
          `Payment ${action}d successfully!\n` +
          `Order ID: ${orderId}\n` +
          `New Status: ${newStatus}\n` +
          `Notes: ${notes || 'None'}`
        );
      } else {
        throw new Error(result.error);
      }

    } catch (error) {
      this.logResult('verification-results', 'ERROR', error.message);
    }
  }

  /**
   * Get pending payments for admin review
   */
  async getPendingPayments() {
    try {
      const { data: payments, error } = await db
        .from('order_payments')
        .select(`
          *,
          orders (
            id,
            buyer_name,
            buyer_email,
            total_price,
            status
          )
        `)
        .eq('payment_status', 'submitted')
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(`Failed to fetch pending payments: ${error.message}`);
      }

      let resultText = `Found ${payments.length} pending payments:\n\n`;
      
      payments.forEach((payment, index) => {
        resultText += `${index + 1}. Order ID: ${payment.order_id}\n`;
        resultText += `   Buyer: ${payment.orders.buyer_name}\n`;
        resultText += `   Amount: ${formatPHP(payment.amount)}\n`;
        resultText += `   Method: ${payment.payment_method}\n`;
        resultText += `   Submitted: ${new Date(payment.created_at).toLocaleString()}\n\n`;
      });

      this.logResult('verification-results', 'INFO', resultText);

    } catch (error) {
      this.logResult('verification-results', 'ERROR', error.message);
    }
  }

  /**
   * Update order status
   */
  async updateOrderStatus() {
    try {
      const orderId = document.getElementById('status-order-id').value;
      const newStatus = document.getElementById('new-status').value;
      const trackingNumber = document.getElementById('tracking-number').value;

      if (!orderId) {
        throw new Error('Please enter an order ID');
      }

      // Update order status
      const result = await this.orderAPI.updateOrderStatus(orderId, newStatus, `Status updated to ${newStatus}`);

      if (!result.success) {
        throw new Error(result.error);
      }

      // Add tracking information if provided and status is shipped
      if (trackingNumber && newStatus === 'shipped') {
        await db
          .from('orders')
          .update({
            tracking_number: trackingNumber,
            courier_info: JSON.stringify({
              name: 'Test Courier Service',
              contact_number: '+63 912 345 6789'
            })
          })
          .eq('id', orderId);

        // Add tracking record
        await db
          .from('order_tracking')
          .insert({
            order_id: orderId,
            status: 'shipped',
            message: 'Package has been shipped',
            tracking_number: trackingNumber,
            courier_name: 'Test Courier Service',
            courier_contact: '+63 912 345 6789',
            created_at: new Date().toISOString()
          });
      }

      this.logResult('status-results', 'SUCCESS', 
        `Order status updated successfully!\n` +
        `Order ID: ${orderId}\n` +
        `New Status: ${newStatus}\n` +
        `Tracking Number: ${trackingNumber || 'N/A'}`
      );

    } catch (error) {
      this.logResult('status-results', 'ERROR', error.message);
    }
  }

  /**
   * Get order details
   */
  async getOrderDetails() {
    try {
      const orderId = document.getElementById('status-order-id').value;

      if (!orderId) {
        throw new Error('Please enter an order ID');
      }

      const { data: order, error } = await db
        .from('orders')
        .select(`
          *,
          products (
            name,
            price
          )
        `)
        .eq('id', orderId)
        .single();

      if (error) {
        throw new Error(`Failed to fetch order: ${error.message}`);
      }

      const statusHistory = JSON.parse(order.status_history || '[]');

      let resultText = `Order Details:\n`;
      resultText += `ID: ${order.id}\n`;
      resultText += `Product: ${order.products?.name || 'Unknown'}\n`;
      resultText += `Buyer: ${order.buyer_name} (${order.buyer_email})\n`;
      resultText += `Size: ${order.size_selected}\n`;
      resultText += `Quantity: ${order.quantity}\n`;
      resultText += `Total: ${formatPHP(order.total_price)}\n`;
      resultText += `Status: ${order.status}\n`;
      resultText += `Payment Status: ${order.payment_status}\n`;
      resultText += `Tracking: ${order.tracking_number || 'Not assigned'}\n`;
      resultText += `Created: ${new Date(order.created_at).toLocaleString()}\n\n`;
      
      resultText += `Status History:\n`;
      statusHistory.forEach((item, index) => {
        resultText += `${index + 1}. ${item.status} - ${item.message} (${new Date(item.timestamp).toLocaleString()})\n`;
      });

      this.logResult('status-results', 'INFO', resultText);

    } catch (error) {
      this.logResult('status-results', 'ERROR', error.message);
    }
  }

  /**
   * Open tracking page
   */
  openTrackingPage() {
    const orderId = document.getElementById('status-order-id').value;
    
    if (!orderId) {
      this.logResult('status-results', 'ERROR', 'Please enter an order ID');
      return;
    }

    // Open tracking page in new tab
    const trackingUrl = `order-tracking.html?order_id=${orderId}`;
    window.open(trackingUrl, '_blank');
    
    this.logResult('status-results', 'INFO', `Opened tracking page for order: ${orderId}`);
  }

  /**
   * Refresh orders list
   */
  async refreshOrdersList() {
    try {
      const { data: orders, error } = await db
        .from('orders')
        .select(`
          *,
          products (
            name
          )
        `)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) {
        throw new Error(`Failed to fetch orders: ${error.message}`);
      }

      const ordersList = document.getElementById('orders-list');
      ordersList.innerHTML = '';

      if (orders.length === 0) {
        ordersList.innerHTML = '<p>No orders found. Create a test order to get started.</p>';
        return;
      }

      orders.forEach(order => {
        const orderDiv = document.createElement('div');
        orderDiv.className = 'order-item';
        
        const statusClass = this.getStatusClass(order.status);
        const paymentStatusClass = this.getStatusClass(order.payment_status);

        orderDiv.innerHTML = `
          <h4>Order #${order.id.substring(0, 8)}... 
            <span class="status-indicator ${statusClass}">${order.status}</span>
          </h4>
          <div class="order-details">
            <div><strong>Product:</strong> ${order.products?.name || 'Unknown'}</div>
            <div><strong>Buyer:</strong> ${order.buyer_name}</div>
            <div><strong>Total:</strong> ${formatPHP(order.total_price)}</div>
            <div><strong>Payment:</strong> <span class="status-indicator ${paymentStatusClass}">${order.payment_status}</span></div>
            <div><strong>Created:</strong> ${new Date(order.created_at).toLocaleString()}</div>
            <div><strong>Tracking:</strong> ${order.tracking_number || 'Not assigned'}</div>
          </div>
        `;

        ordersList.appendChild(orderDiv);
      });

    } catch (error) {
      console.error('Error refreshing orders list:', error);
      document.getElementById('orders-list').innerHTML = `<p>Error loading orders: ${error.message}</p>`;
    }
  }

  /**
   * Simulate complete workflow
   */
  async simulateCompleteWorkflow() {
    try {
      this.logResult('orders-list', 'INFO', 'Starting complete workflow simulation...\n');

      // Step 1: Create mock product
      await this.createMockProduct();
      await this.delay(1000);

      // Step 2: Create test order
      await this.createTestOrder();
      await this.delay(1000);

      // Step 3: Submit payment proof
      await this.simulatePaymentProof();
      await this.delay(1000);

      // Step 4: Admin verification
      document.getElementById('verification-action').value = 'approve';
      await this.verifyPayment();
      await this.delay(1000);

      // Step 5: Update to confirmed
      document.getElementById('new-status').value = 'confirmed';
      await this.updateOrderStatus();
      await this.delay(1000);

      // Step 6: Update to shipped with tracking
      document.getElementById('new-status').value = 'shipped';
      document.getElementById('tracking-number').value = `TRK${Date.now()}`;
      await this.updateOrderStatus();
      await this.delay(1000);

      // Step 7: Update to delivered
      document.getElementById('new-status').value = 'delivered';
      await this.updateOrderStatus();

      this.logResult('orders-list', 'SUCCESS', 'Complete workflow simulation finished! Check the orders list above.');
      
      // Refresh orders list
      await this.refreshOrdersList();

    } catch (error) {
      this.logResult('orders-list', 'ERROR', `Workflow simulation failed: ${error.message}`);
    }
  }

  /**
   * Clear test data
   */
  async clearTestData() {
    try {
      if (!confirm('Are you sure you want to clear all test data? This will delete test orders and products.')) {
        return;
      }

      // Delete test orders (this will cascade to related tables)
      await db
        .from('orders')
        .delete()
        .like('buyer_email', '%@example.com');

      // Delete test products
      await db
        .from('products')
        .delete()
        .eq('seller_id', 'test-seller-123');

      this.testOrders = [];
      this.currentTimers.clear();

      this.logResult('orders-list', 'SUCCESS', 'Test data cleared successfully!');
      await this.refreshOrdersList();

    } catch (error) {
      this.logResult('orders-list', 'ERROR', `Failed to clear test data: ${error.message}`);
    }
  }

  /**
   * Start timer display for an order
   */
  startTimerDisplay(orderId, minutes) {
    const timerDisplay = document.getElementById('payment-timer-display');
    const countdown = document.getElementById('timer-countdown');
    
    if (!timerDisplay || !countdown) return;

    timerDisplay.style.display = 'block';
    
    const endTime = Date.now() + (minutes * 60 * 1000);
    
    const updateTimer = () => {
      const timeLeft = endTime - Date.now();
      
      if (timeLeft <= 0) {
        countdown.textContent = '00:00';
        countdown.style.color = '#dc3545';
        clearInterval(this.currentTimers.get(orderId));
        this.currentTimers.delete(orderId);
        return;
      }
      
      const mins = Math.floor(timeLeft / (1000 * 60));
      const secs = Math.floor((timeLeft % (1000 * 60)) / 1000);
      countdown.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      
      // Change color based on time left
      if (timeLeft < 60000) { // Less than 1 minute
        countdown.style.color = '#dc3545';
      } else if (timeLeft < 300000) { // Less than 5 minutes
        countdown.style.color = '#ffc107';
      } else {
        countdown.style.color = '#28a745';
      }
    };
    
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    this.currentTimers.set(orderId, interval);
  }

  /**
   * Get status CSS class
   */
  getStatusClass(status) {
    const statusMap = {
      'pending_payment': 'status-warning',
      'payment_submitted': 'status-info',
      'payment_confirmed': 'status-success',
      'confirmed': 'status-success',
      'shipped': 'status-info',
      'delivered': 'status-success',
      'cancelled': 'status-error',
      'rejected': 'status-error',
      'pending': 'status-warning',
      'submitted': 'status-info',
      'verified': 'status-success',
      'expired': 'status-error'
    };
    return statusMap[status] || 'status-info';
  }

  /**
   * Log result to a specific results container
   */
  logResult(containerId, type, message) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.style.display = 'block';
    
    const timestamp = new Date().toLocaleTimeString();
    const logEntry = `[${timestamp}] ${type}: ${message}\n\n`;
    
    container.textContent = logEntry + container.textContent;
    
    // Limit log size
    const lines = container.textContent.split('\n');
    if (lines.length > 50) {
      container.textContent = lines.slice(0, 50).join('\n');
    }
  }

  /**
   * Utility delay function
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Initialize testing utilities
let paymentTestUtils;

document.addEventListener('DOMContentLoaded', () => {
  paymentTestUtils = new PaymentTestUtils();
  
  // Load initial orders list
  paymentTestUtils.refreshOrdersList();
});

// Global functions for button onclick handlers
function createMockProduct() {
  return paymentTestUtils.createMockProduct();
}

function createTestOrder() {
  return paymentTestUtils.createTestOrder();
}

function openPaymentInterface() {
  return paymentTestUtils.openPaymentInterface();
}

function simulatePaymentProof() {
  return paymentTestUtils.simulatePaymentProof();
}

function checkPaymentTimer() {
  return paymentTestUtils.checkPaymentTimer();
}

function verifyPayment() {
  return paymentTestUtils.verifyPayment();
}

function getPendingPayments() {
  return paymentTestUtils.getPendingPayments();
}

function updateOrderStatus() {
  return paymentTestUtils.updateOrderStatus();
}

function getOrderDetails() {
  return paymentTestUtils.getOrderDetails();
}

function openTrackingPage() {
  return paymentTestUtils.openTrackingPage();
}

function refreshOrdersList() {
  return paymentTestUtils.refreshOrdersList();
}

function simulateCompleteWorkflow() {
  return paymentTestUtils.simulateCompleteWorkflow();
}

function clearTestData() {
  return paymentTestUtils.clearTestData();
}