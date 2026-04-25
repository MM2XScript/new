# Payment Transaction Testing Guide

This guide provides comprehensive instructions for testing the payment transaction workflow in the ReWear marketplace system.

## Quick Start

1. **Open the Testing Dashboard**
   ```
   http://localhost:3000/payment-test.html
   ```

2. **Run Complete Workflow Simulation**
   - Click "Simulate Complete Workflow" button
   - This will automatically test the entire payment flow

## Manual Testing Steps

### 1. Setup Test Environment

#### Database Setup
Ensure your Supabase database has the following tables:
- `orders` (extended with payment fields)
- `order_payments`
- `order_tracking`
- `order_notifications`
- `products`

#### Run Database Migrations
```sql
-- Execute the SQL file
\i rewear-main/rewear-main/wearix-rewear-restyled/sql/05_order_management_extensions.sql
```

### 2. Create Test Data

#### Step 1: Create Mock Product
```javascript
// Click "Create Mock Product First" button
// Or manually create via API:
const mockProduct = {
  name: 'Test Vintage Jacket',
  price: 99.99,
  sizes: ['S', 'M', 'L', 'XL'],
  in_stock: true,
  status: 'approved'
};
```

#### Step 2: Create Test Order
```javascript
// Fill in the order form:
- Product ID: (from step 1)
- Buyer Name: Test Buyer
- Buyer Email: testbuyer@example.com
- Size: M
- Quantity: 1
- Payment Timer: 15 minutes (or 1 minute for quick testing)
```

### 3. Test Payment Flow

#### GCash Payment Interface
1. **Open Payment Page**
   ```
   gcash-payment.html?order_id=YOUR_ORDER_ID
   ```

2. **Test Timer Functionality**
   - Verify countdown timer displays correctly
   - Test timer expiration (set to 1 minute for quick testing)
   - Confirm automatic order cancellation on expiry

3. **Test File Upload**
   - Upload valid image files (JPG, PNG)
   - Test invalid file types (should be rejected)
   - Test file size limits (max 10MB)

#### Payment Proof Submission
```javascript
// Test valid submission
const paymentData = {
  payment_method: 'gcash',
  proof_of_payment_url: 'test-proof.jpg',
  gcash_reference_number: 'GC123456789'
};

// Test invalid submissions
- Missing proof file
- Invalid file format
- Expired timer
```

### 4. Test Admin Verification

#### Payment Verification Workflow
1. **View Pending Payments**
   ```javascript
   // Get all pending payments
   GET /api/payments?status=submitted
   ```

2. **Approve Payment**
   ```javascript
   // Admin approves payment
   PATCH /api/orders/ORDER_ID/status
   {
     "status": "payment_confirmed",
     "notes": "Payment verified by admin"
   }
   ```

3. **Reject Payment**
   ```javascript
   // Admin rejects payment
   PATCH /api/orders/ORDER_ID/status
   {
     "status": "payment_rejected", 
     "notes": "Invalid payment proof"
   }
   ```

### 5. Test Order Status Progression

#### Complete Order Lifecycle
```javascript
// Test each status transition:
1. pending_payment → payment_submitted
2. payment_submitted → payment_confirmed
3. payment_confirmed → awaiting_seller_confirmation
4. awaiting_seller_confirmation → confirmed
5. confirmed → ready_for_shipment
6. ready_for_shipment → shipped
7. shipped → out_for_delivery
8. out_for_delivery → delivered
```

#### Tracking Information
```javascript
// Add tracking when status = shipped
const trackingData = {
  tracking_number: 'TRK123456789',
  courier_info: {
    name: 'Test Courier',
    contact_number: '+63 912 345 6789'
  }
};
```

### 6. Test Order Tracking

#### Customer Tracking Page
1. **Open Tracking Page**
   ```
   order-tracking.html?order_id=YOUR_ORDER_ID
   ```

2. **Verify Display Elements**
   - Order details and status
   - Progress tracker with visual indicators
   - Tracking number and courier info
   - Status history timeline
   - Real-time updates

#### Real-time Updates
```javascript
// Test Supabase real-time subscriptions
// Updates should appear automatically when:
- Order status changes
- Tracking information is added
- Delivery status updates
```

## Automated Testing

### Unit Tests
```bash
# Run Jest tests
npm test js/tests/payment-workflow.test.js
```

### Property-Based Tests
```javascript
// Test with fast-check library
import fc from 'fast-check';

// Test order creation with random valid data
fc.assert(fc.property(
  fc.record({
    buyer_name: fc.string(),
    buyer_email: fc.emailAddress(),
    size_selected: fc.constantFrom('S', 'M', 'L', 'XL'),
    quantity: fc.integer(1, 10)
  }),
  async (orderData) => {
    const result = await orderAPI.createOrder({
      ...orderData,
      product_id: testProductId
    });
    expect(result.success).toBe(true);
  }
));
```

### Integration Tests
```javascript
// Test complete workflow
describe('Complete Payment Workflow', () => {
  test('should process order from creation to delivery', async () => {
    // 1. Create order
    const order = await createTestOrder();
    
    // 2. Submit payment
    await submitPaymentProof(order.id);
    
    // 3. Admin verification
    await verifyPayment(order.id, 'approve');
    
    // 4. Progress through statuses
    await updateOrderStatus(order.id, 'confirmed');
    await updateOrderStatus(order.id, 'shipped');
    await updateOrderStatus(order.id, 'delivered');
    
    // 5. Verify final state
    const finalOrder = await getOrderDetails(order.id);
    expect(finalOrder.status).toBe('delivered');
  });
});
```

## Error Testing Scenarios

### 1. Payment Timer Expiration
```javascript
// Test automatic cancellation
1. Create order with 1-minute timer
2. Wait for timer to expire
3. Verify order status = 'payment_expired'
4. Attempt payment submission (should fail)
```

### 2. Invalid File Uploads
```javascript
// Test file validation
const invalidFiles = [
  'document.txt',     // Wrong format
  'large-file.jpg',   // Too large (>10MB)
  'malicious.exe'     // Dangerous file type
];

invalidFiles.forEach(file => {
  // Should reject with appropriate error
});
```

### 3. Invalid Status Transitions
```javascript
// Test business rule enforcement
const invalidTransitions = [
  { from: 'pending_payment', to: 'delivered' },
  { from: 'delivered', to: 'pending_payment' },
  { from: 'cancelled', to: 'confirmed' }
];

invalidTransitions.forEach(transition => {
  // Should reject with validation error
});
```

### 4. Concurrent Operations
```javascript
// Test race conditions
const promises = [
  updateOrderStatus(orderId, 'confirmed'),
  updateOrderStatus(orderId, 'cancelled')
];

const results = await Promise.allSettled(promises);
// Only one should succeed
```

## Performance Testing

### Load Testing
```javascript
// Test concurrent order creation
const orderCount = 100;
const promises = Array.from({ length: orderCount }, () => 
  createTestOrder()
);

const startTime = Date.now();
const results = await Promise.all(promises);
const endTime = Date.now();

console.log(`Created ${orderCount} orders in ${endTime - startTime}ms`);
```

### Memory Testing
```javascript
// Test for memory leaks
const initialMemory = process.memoryUsage();

// Perform many operations
for (let i = 0; i < 1000; i++) {
  await createAndProcessOrder();
}

const finalMemory = process.memoryUsage();
const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;

// Should not increase significantly
expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024); // 50MB
```

## Security Testing

### Input Validation
```javascript
// Test SQL injection prevention
const maliciousInputs = [
  "'; DROP TABLE orders; --",
  "<script>alert('xss')</script>",
  "../../etc/passwd"
];

maliciousInputs.forEach(input => {
  // Should be properly sanitized
});
```

### File Upload Security
```javascript
// Test malicious file uploads
const maliciousFiles = [
  'virus.exe',
  'script.php',
  'payload.svg'
];

maliciousFiles.forEach(file => {
  // Should be rejected or sanitized
});
```

## Monitoring and Debugging

### Enable Debug Logging
```javascript
// Add to core.js
window.DEBUG_PAYMENT = true;

// Logs will show:
- API request/response details
- Timer events
- Status transitions
- Error details
```

### Database Monitoring
```sql
-- Monitor order status distribution
SELECT status, COUNT(*) 
FROM orders 
GROUP BY status;

-- Monitor payment processing times
SELECT 
  AVG(EXTRACT(EPOCH FROM (updated_at - created_at))) as avg_processing_time
FROM order_payments 
WHERE payment_status = 'verified';

-- Monitor failed payments
SELECT COUNT(*) as failed_payments
FROM order_payments 
WHERE payment_status = 'rejected';
```

### Performance Metrics
```javascript
// Track key metrics
const metrics = {
  orderCreationTime: [],
  paymentProcessingTime: [],
  statusUpdateTime: [],
  errorRate: 0
};

// Log performance data
console.table(metrics);
```

## Troubleshooting Common Issues

### 1. Timer Not Working
- Check browser JavaScript console for errors
- Verify Supabase connection
- Ensure correct order ID in URL

### 2. File Upload Failing
- Check file size and format
- Verify storage service configuration
- Check network connectivity

### 3. Status Not Updating
- Verify database permissions
- Check real-time subscription setup
- Confirm order ID validity

### 4. Notifications Not Sending
- Check notification table records
- Verify email service configuration
- Test real-time subscription channels

## Test Data Cleanup

### Manual Cleanup
```javascript
// Clear test orders
await db
  .from('orders')
  .delete()
  .like('buyer_email', '%@example.com');

// Clear test products
await db
  .from('products')
  .delete()
  .eq('seller_id', 'test-seller-123');
```

### Automated Cleanup
```javascript
// Add to test teardown
afterEach(async () => {
  await cleanupTestData();
});
```

## Conclusion

This testing guide covers all aspects of the payment transaction workflow. Use the provided tools and scripts to ensure your implementation is robust, secure, and performant.

For additional support, refer to:
- API documentation
- Database schema documentation
- Error handling guidelines
- Performance optimization tips