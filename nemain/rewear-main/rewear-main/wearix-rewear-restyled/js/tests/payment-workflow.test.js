// ============================================================
// Payment Workflow Tests
// Comprehensive tests for the payment transaction system
// ============================================================

/**
 * Payment Workflow Test Suite
 * Tests the complete payment workflow from order creation to delivery
 */
describe('Payment Workflow Tests', () => {
  let orderAPI;
  let testProductId;
  let testOrderId;

  beforeAll(async () => {
    // Initialize API
    orderAPI = new OrderManagementAPI(db);
    
    // Create test product
    const mockProduct = {
      name: 'Test Product - Payment Workflow',
      description: 'Test product for payment workflow testing',
      price: 150.00,
      sizes: ['S', 'M', 'L', 'XL'],
      in_stock: true,
      status: 'approved',
      seller_id: 'test-seller-workflow',
      category: 'Test Category',
      condition: 'Good',
      brand: 'Test Brand',
      image_url: 'https://via.placeholder.com/300x400',
      created_at: new Date().toISOString()
    };

    const { data: product, error } = await db
      .from('products')
      .insert(mockProduct)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to create test product: ${error.message}`);
    }

    testProductId = product.id;
  });

  afterAll(async () => {
    // Cleanup test data
    if (testOrderId) {
      await db.from('orders').delete().eq('id', testOrderId);
    }
    if (testProductId) {
      await db.from('products').delete().eq('id', testProductId);
    }
  });

  describe('Order Creation Tests', () => {
    test('should create order with valid data', async () => {
      const orderData = {
        product_id: testProductId,
        buyer_name: 'Test Buyer',
        buyer_email: 'testbuyer@example.com',
        size_selected: 'M',
        quantity: 1
      };

      const result = await orderAPI.createOrder(orderData);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data.status).toBe('pending_payment');
      expect(result.data.payment_status).toBe('pending');
      expect(result.data.total_price).toBe(150.00);

      testOrderId = result.data.id;
    });

    test('should reject order with invalid product ID', async () => {
      const orderData = {
        product_id: 'invalid-product-id',
        buyer_name: 'Test Buyer',
        buyer_email: 'testbuyer@example.com',
        size_selected: 'M',
        quantity: 1
      };

      const result = await orderAPI.createOrder(orderData);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Product not found');
    });

    test('should reject order with invalid email', async () => {
      const orderData = {
        product_id: testProductId,
        buyer_name: 'Test Buyer',
        buyer_email: 'invalid-email',
        size_selected: 'M',
        quantity: 1
      };

      const result = await orderAPI.createOrder(orderData);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid email format');
    });

    test('should reject order with unavailable size', async () => {
      const orderData = {
        product_id: testProductId,
        buyer_name: 'Test Buyer',
        buyer_email: 'testbuyer@example.com',
        size_selected: 'XXL', // Not in available sizes
        quantity: 1
      };

      const result = await orderAPI.createOrder(orderData);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Selected size is not available');
    });
  });

  describe('Payment Processing Tests', () => {
    test('should submit payment proof successfully', async () => {
      const paymentData = {
        payment_method: 'gcash',
        proof_of_payment_url: 'https://storage.example.com/proof.jpg',
        gcash_reference_number: 'GC123456789'
      };

      const result = await orderAPI.submitPaymentProof(testOrderId, paymentData);

      expect(result.success).toBe(true);
      expect(result.data.payment_status).toBe('submitted');
      expect(result.data.gcash_reference_number).toBe('GC123456789');
    });

    test('should reject payment proof with invalid file format', async () => {
      const paymentData = {
        payment_method: 'gcash',
        proof_of_payment_url: 'https://storage.example.com/proof.txt', // Invalid format
        gcash_reference_number: 'GC123456789'
      };

      const result = await orderAPI.submitPaymentProof(testOrderId, paymentData);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid file format');
    });

    test('should reject payment proof for non-existent order', async () => {
      const paymentData = {
        payment_method: 'gcash',
        proof_of_payment_url: 'https://storage.example.com/proof.jpg'
      };

      const result = await orderAPI.submitPaymentProof('invalid-order-id', paymentData);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Order not found');
    });
  });

  describe('Status Transition Tests', () => {
    test('should update order status with valid transition', async () => {
      const result = await orderAPI.updateOrderStatus(testOrderId, 'payment_confirmed', 'Payment verified by admin');

      expect(result.success).toBe(true);
      expect(result.data.status).toBe('payment_confirmed');
    });

    test('should reject invalid status transition', async () => {
      const result = await orderAPI.updateOrderStatus(testOrderId, 'delivered', 'Invalid transition');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid status transition');
    });

    test('should progress through complete workflow', async () => {
      // Confirm order
      let result = await orderAPI.updateOrderStatus(testOrderId, 'awaiting_seller_confirmation');
      expect(result.success).toBe(true);

      // Seller accepts
      result = await orderAPI.updateOrderStatus(testOrderId, 'confirmed');
      expect(result.success).toBe(true);

      // Ready for shipment
      result = await orderAPI.updateOrderStatus(testOrderId, 'ready_for_shipment');
      expect(result.success).toBe(true);

      // Shipped
      result = await orderAPI.updateOrderStatus(testOrderId, 'shipped');
      expect(result.success).toBe(true);

      // Out for delivery
      result = await orderAPI.updateOrderStatus(testOrderId, 'out_for_delivery');
      expect(result.success).toBe(true);

      // Delivered
      result = await orderAPI.updateOrderStatus(testOrderId, 'delivered');
      expect(result.success).toBe(true);
      expect(result.data.delivered_at).toBeDefined();
    });
  });

  describe('Payment Timer Tests', () => {
    let timerTestOrderId;

    test('should create order with payment timer', async () => {
      const orderData = {
        product_id: testProductId,
        buyer_name: 'Timer Test Buyer',
        buyer_email: 'timertest@example.com',
        size_selected: 'L',
        quantity: 1
      };

      const result = await orderAPI.createOrder(orderData);
      expect(result.success).toBe(true);
      expect(result.data.payment_timer_expires).toBeDefined();

      timerTestOrderId = result.data.id;

      // Verify timer is set to 15 minutes from now
      const expiryTime = new Date(result.data.payment_timer_expires);
      const now = new Date();
      const timeDiff = expiryTime.getTime() - now.getTime();
      const minutesDiff = timeDiff / (1000 * 60);

      expect(minutesDiff).toBeGreaterThan(14);
      expect(minutesDiff).toBeLessThan(16);
    });

    test('should handle expired payment timer', async () => {
      // Set timer to expired
      const expiredTime = new Date();
      expiredTime.setMinutes(expiredTime.getMinutes() - 1);

      await db
        .from('orders')
        .update({ payment_timer_expires: expiredTime.toISOString() })
        .eq('id', timerTestOrderId);

      // Try to submit payment proof
      const paymentData = {
        payment_method: 'gcash',
        proof_of_payment_url: 'https://storage.example.com/proof.jpg'
      };

      const result = await orderAPI.submitPaymentProof(timerTestOrderId, paymentData);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Payment timer has expired');
    });

    test('should handle expired orders cleanup', async () => {
      const result = await orderAPI.handleExpiredOrders();
      expect(result.success).toBe(true);

      // Verify order status was updated
      const { data: order } = await db
        .from('orders')
        .select('status')
        .eq('id', timerTestOrderId)
        .single();

      expect(order.status).toBe('payment_expired');
    });

    afterAll(async () => {
      if (timerTestOrderId) {
        await db.from('orders').delete().eq('id', timerTestOrderId);
      }
    });
  });

  describe('Notification Tests', () => {
    test('should create order notification', async () => {
      const { data: notifications } = await db
        .from('order_notifications')
        .select('*')
        .eq('order_id', testOrderId)
        .eq('notification_type', 'order_created');

      expect(notifications.length).toBeGreaterThan(0);
      expect(notifications[0].title).toBe('Order Created');
      expect(notifications[0].recipient_type).toBe('customer');
    });

    test('should create payment notification', async () => {
      const { data: notifications } = await db
        .from('order_notifications')
        .select('*')
        .eq('order_id', testOrderId)
        .eq('notification_type', 'payment_submitted');

      expect(notifications.length).toBeGreaterThan(0);
      expect(notifications[0].title).toBe('Payment Proof Submitted');
    });
  });

  describe('Data Integrity Tests', () => {
    test('should maintain status history', async () => {
      const { data: order } = await db
        .from('orders')
        .select('status_history')
        .eq('id', testOrderId)
        .single();

      const statusHistory = JSON.parse(order.status_history);
      expect(statusHistory.length).toBeGreaterThan(0);
      
      // Check that history contains expected statuses
      const statuses = statusHistory.map(item => item.status);
      expect(statuses).toContain('pending_payment');
      expect(statuses).toContain('payment_submitted');
      expect(statuses).toContain('payment_confirmed');
    });

    test('should store payment record correctly', async () => {
      const { data: payment } = await db
        .from('order_payments')
        .select('*')
        .eq('order_id', testOrderId)
        .single();

      expect(payment).toBeDefined();
      expect(payment.payment_method).toBe('gcash');
      expect(payment.amount).toBe(150.00);
      expect(payment.gcash_reference_number).toBe('GC123456789');
    });

    test('should handle concurrent order updates', async () => {
      // Create a new test order for concurrency testing
      const orderData = {
        product_id: testProductId,
        buyer_name: 'Concurrency Test',
        buyer_email: 'concurrency@example.com',
        size_selected: 'S',
        quantity: 1
      };

      const createResult = await orderAPI.createOrder(orderData);
      const concurrencyOrderId = createResult.data.id;

      // Simulate concurrent status updates
      const promises = [
        orderAPI.updateOrderStatus(concurrencyOrderId, 'payment_submitted', 'Update 1'),
        orderAPI.updateOrderStatus(concurrencyOrderId, 'payment_confirmed', 'Update 2')
      ];

      const results = await Promise.allSettled(promises);
      
      // At least one should succeed
      const successCount = results.filter(r => r.status === 'fulfilled' && r.value.success).length;
      expect(successCount).toBeGreaterThan(0);

      // Cleanup
      await db.from('orders').delete().eq('id', concurrencyOrderId);
    });
  });

  describe('Error Handling Tests', () => {
    test('should handle database connection errors gracefully', async () => {
      // Mock database error
      const originalDb = orderAPI.db;
      orderAPI.db = {
        from: () => ({
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({ data: null, error: { message: 'Connection failed' } })
            })
          })
        })
      };

      const result = await orderAPI.updateOrderStatus('test-id', 'confirmed');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection failed');

      // Restore original db
      orderAPI.db = originalDb;
    });

    test('should validate required fields', async () => {
      const incompleteOrderData = {
        product_id: testProductId,
        buyer_name: 'Test Buyer'
        // Missing required fields
      };

      const result = await orderAPI.createOrder(incompleteOrderData);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Missing required field');
    });
  });
});

// Performance Tests
describe('Payment Workflow Performance Tests', () => {
  test('should create orders within acceptable time', async () => {
    const orderAPI = new OrderManagementAPI(db);
    
    const orderData = {
      product_id: testProductId,
      buyer_name: 'Performance Test',
      buyer_email: 'performance@example.com',
      size_selected: 'M',
      quantity: 1
    };

    const startTime = Date.now();
    const result = await orderAPI.createOrder(orderData);
    const endTime = Date.now();

    expect(result.success).toBe(true);
    expect(endTime - startTime).toBeLessThan(2000); // Should complete within 2 seconds

    // Cleanup
    if (result.data) {
      await db.from('orders').delete().eq('id', result.data.id);
    }
  });

  test('should handle multiple concurrent orders', async () => {
    const orderAPI = new OrderManagementAPI(db);
    const orderCount = 5;
    
    const orderPromises = Array.from({ length: orderCount }, (_, index) => {
      const orderData = {
        product_id: testProductId,
        buyer_name: `Concurrent Buyer ${index}`,
        buyer_email: `concurrent${index}@example.com`,
        size_selected: 'M',
        quantity: 1
      };
      return orderAPI.createOrder(orderData);
    });

    const startTime = Date.now();
    const results = await Promise.all(orderPromises);
    const endTime = Date.now();

    // All orders should succeed
    results.forEach(result => {
      expect(result.success).toBe(true);
    });

    // Should complete within reasonable time
    expect(endTime - startTime).toBeLessThan(5000);

    // Cleanup
    const orderIds = results.map(r => r.data.id);
    await db.from('orders').delete().in('id', orderIds);
  });
});

// Integration Tests
describe('Payment Workflow Integration Tests', () => {
  test('should integrate with notification system', async () => {
    const orderAPI = new OrderManagementAPI(db);
    
    const orderData = {
      product_id: testProductId,
      buyer_name: 'Integration Test',
      buyer_email: 'integration@example.com',
      size_selected: 'L',
      quantity: 1
    };

    const orderResult = await orderAPI.createOrder(orderData);
    expect(orderResult.success).toBe(true);

    const orderId = orderResult.data.id;

    // Submit payment proof
    const paymentData = {
      payment_method: 'gcash',
      proof_of_payment_url: 'https://storage.example.com/integration-proof.jpg'
    };

    const paymentResult = await orderAPI.submitPaymentProof(orderId, paymentData);
    expect(paymentResult.success).toBe(true);

    // Verify notifications were created
    const { data: notifications } = await db
      .from('order_notifications')
      .select('*')
      .eq('order_id', orderId);

    expect(notifications.length).toBeGreaterThanOrEqual(2); // Order created + payment submitted

    // Cleanup
    await db.from('orders').delete().eq('id', orderId);
  });

  test('should maintain data consistency across tables', async () => {
    const orderAPI = new OrderManagementAPI(db);
    
    const orderData = {
      product_id: testProductId,
      buyer_name: 'Consistency Test',
      buyer_email: 'consistency@example.com',
      size_selected: 'XL',
      quantity: 2
    };

    const orderResult = await orderAPI.createOrder(orderData);
    const orderId = orderResult.data.id;

    // Submit payment
    const paymentData = {
      payment_method: 'gcash',
      proof_of_payment_url: 'https://storage.example.com/consistency-proof.jpg'
    };
    await orderAPI.submitPaymentProof(orderId, paymentData);

    // Update status
    await orderAPI.updateOrderStatus(orderId, 'payment_confirmed');

    // Verify data consistency
    const { data: order } = await db
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    const { data: payment } = await db
      .from('order_payments')
      .select('*')
      .eq('order_id', orderId)
      .single();

    expect(order.status).toBe('payment_confirmed');
    expect(payment.order_id).toBe(orderId);
    expect(payment.amount).toBe(order.total_price);

    // Cleanup
    await db.from('orders').delete().eq('id', orderId);
  });
});

// Helper function to run all tests
function runPaymentWorkflowTests() {
  console.log('Running Payment Workflow Tests...');
  
  // This would typically be run with a test runner like Jest
  // For browser testing, you can call individual test functions
  
  return {
    message: 'Payment workflow tests defined. Use a test runner like Jest to execute them.',
    testSuites: [
      'Order Creation Tests',
      'Payment Processing Tests', 
      'Status Transition Tests',
      'Payment Timer Tests',
      'Notification Tests',
      'Data Integrity Tests',
      'Error Handling Tests',
      'Performance Tests',
      'Integration Tests'
    ]
  };
}

// Export for Node.js environments
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    runPaymentWorkflowTests
  };
}