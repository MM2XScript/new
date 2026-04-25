// ============================================================
// Order Management API
// Core API functions for order lifecycle management
// ============================================================

// Import Supabase client (assuming it's available globally as 'db')
// In a real implementation, this would be imported from supabase.js

/**
 * Order Creation API
 * Creates a new order with product validation and initial status setting
 */
class OrderManagementAPI {
  constructor(supabaseClient) {
    this.db = supabaseClient || window.db; // Use global db if not provided
  }

  /**
   * Create a new order with product validation
   * POST /api/orders
   */
  async createOrder(orderData) {
    try {
      // Validate required fields
      const requiredFields = ['product_id', 'buyer_name', 'buyer_email', 'size_selected', 'quantity'];
      for (const field of requiredFields) {
        if (!orderData[field]) {
          throw new Error(`Missing required field: ${field}`);
        }
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(orderData.buyer_email)) {
        throw new Error('Invalid email format');
      }

      // Check product availability
      const { data: product, error: productError } = await this.db
        .from('products')
        .select('id, name, price, in_stock, sizes')
        .eq('id', orderData.product_id)
        .eq('status', 'approved')
        .single();

      if (productError || !product) {
        throw new Error('Product not found or not available');
      }

      if (!product.in_stock) {
        throw new Error('Product is out of stock');
      }

      // Validate size selection
      if (!product.sizes.includes(orderData.size_selected)) {
        throw new Error('Selected size is not available for this product');
      }

      // Calculate total price
      const totalPrice = product.price * orderData.quantity;

      // Set payment timer (15 minutes from now)
      const paymentTimerExpires = new Date();
      paymentTimerExpires.setMinutes(paymentTimerExpires.getMinutes() + 15);

      // Create order record with only existing columns
      const orderRecord = {
        product_id: orderData.product_id,
        buyer_name: orderData.buyer_name,
        buyer_email: orderData.buyer_email,
        size_selected: orderData.size_selected,
        quantity: orderData.quantity,
        total_price: totalPrice,
        status: 'pending_payment', // Initial status
        created_at: new Date().toISOString()
      };

      // Add optional fields only if they exist in the database
      try {
        // Try to add extended fields
        const extendedFields = {
          payment_status: 'pending',
          payment_timer_expires: paymentTimerExpires.toISOString(),
          delivery_status: 'pending',
          status_history: JSON.stringify([{
            status: 'pending_payment',
            timestamp: new Date().toISOString(),
            message: 'Order created, awaiting payment'
          }]),
          updated_at: new Date().toISOString()
        };

        Object.assign(orderRecord, extendedFields);
      } catch (error) {
        // If extended fields don't exist, continue with basic order
        console.warn('Extended order fields not available, using basic order structure');
      }

      // Insert order into database
      const { data: order, error: orderError } = await this.db
        .from('orders')
        .insert(orderRecord)
        .select()
        .single();

      if (orderError) {
        throw new Error(`Failed to create order: ${orderError.message}`);
      }

      // Try to create initial notification (optional)
      try {
        await this.createOrderNotification(order.id, 'order_created', {
          customer_email: orderData.buyer_email,
          order_id: order.id,
          product_name: product.name
        });
      } catch (notificationError) {
        console.warn('Could not create notification:', notificationError.message);
      }

      return {
        success: true,
        data: order,
        message: 'Order created successfully'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        data: null
      };
    }
  }

  /**
   * Update order status with validation
   * PATCH /api/orders/:id/status
   */
  async updateOrderStatus(orderId, newStatus, notes = '') {
    try {
      // Validate status transition
      const validStatuses = [
        'pending_payment', 'payment_submitted', 'payment_confirmed', 
        'payment_expired', 'payment_rejected', 'awaiting_seller_confirmation',
        'confirmed', 'ready_for_shipment', 'shipped', 'out_for_delivery', 
        'delivered', 'cancelled', 'rejected'
      ];

      if (!validStatuses.includes(newStatus)) {
        throw new Error('Invalid order status');
      }

      // Get current order
      const { data: currentOrder, error: fetchError } = await this.db
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (fetchError || !currentOrder) {
        throw new Error('Order not found');
      }

      // Validate status transition logic
      const isValidTransition = this.validateStatusTransition(currentOrder.status, newStatus);
      if (!isValidTransition) {
        throw new Error(`Invalid status transition from ${currentOrder.status} to ${newStatus}`);
      }

      // Update status history
      const statusHistory = JSON.parse(currentOrder.status_history || '[]');
      statusHistory.push({
        status: newStatus,
        timestamp: new Date().toISOString(),
        message: notes || `Status updated to ${newStatus}`,
        previous_status: currentOrder.status
      });

      // Update order
      const updateData = {
        status: newStatus,
        status_history: JSON.stringify(statusHistory),
        updated_at: new Date().toISOString()
      };

      // Add specific fields based on status
      if (newStatus === 'delivered') {
        updateData.delivered_at = new Date().toISOString();
        updateData.delivery_status = 'delivered';
      }

      const { data: updatedOrder, error: updateError } = await this.db
        .from('orders')
        .update(updateData)
        .eq('id', orderId)
        .select()
        .single();

      if (updateError) {
        throw new Error(`Failed to update order status: ${updateError.message}`);
      }

      // Create status change notification
      await this.createStatusChangeNotification(orderId, newStatus, currentOrder.buyer_email);

      return {
        success: true,
        data: updatedOrder,
        message: `Order status updated to ${newStatus}`
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        data: null
      };
    }
  }

  /**
   * Submit payment proof
   * POST /api/orders/:id/payment
   */
  async submitPaymentProof(orderId, paymentData) {
    try {
      // Validate required fields
      if (!paymentData.payment_method || !paymentData.proof_of_payment_url) {
        throw new Error('Payment method and proof of payment are required');
      }

      // Get current order
      const { data: order, error: fetchError } = await this.db
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (fetchError || !order) {
        throw new Error('Order not found');
      }

      // Check if payment timer has expired
      if (order.payment_timer_expires && new Date() > new Date(order.payment_timer_expires)) {
        // Auto-expire the order
        await this.updateOrderStatus(orderId, 'payment_expired', 'Payment timer expired');
        throw new Error('Payment timer has expired');
      }

      // Validate file format and size (basic validation)
      const validFormats = ['jpg', 'jpeg', 'png', 'pdf'];
      const fileExtension = paymentData.proof_of_payment_url.split('.').pop()?.toLowerCase();
      
      if (!validFormats.includes(fileExtension)) {
        throw new Error('Invalid file format. Please upload JPG, PNG, or PDF files only.');
      }

      // Create payment record
      const paymentRecord = {
        order_id: orderId,
        payment_method: paymentData.payment_method,
        amount: order.total_price,
        gcash_reference_number: paymentData.gcash_reference_number || null,
        proof_of_payment_url: paymentData.proof_of_payment_url,
        payment_status: 'submitted',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data: payment, error: paymentError } = await this.db
        .from('order_payments')
        .insert(paymentRecord)
        .select()
        .single();

      if (paymentError) {
        throw new Error(`Failed to submit payment proof: ${paymentError.message}`);
      }

      // Update order status
      await this.updateOrderStatus(orderId, 'payment_submitted', 'Payment proof submitted');

      // Create notification for admin
      await this.createOrderNotification(orderId, 'payment_submitted', {
        admin_notification: true,
        order_id: orderId,
        payment_method: paymentData.payment_method
      });

      return {
        success: true,
        data: payment,
        message: 'Payment proof submitted successfully'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        data: null
      };
    }
  }

  /**
   * Handle expired orders (called by timer/cron job)
   */
  async handleExpiredOrders() {
    try {
      const now = new Date().toISOString();
      
      // Find orders with expired payment timers
      const { data: expiredOrders, error } = await this.db
        .from('orders')
        .select('id, buyer_email')
        .eq('status', 'pending_payment')
        .lt('payment_timer_expires', now);

      if (error) {
        throw new Error(`Failed to fetch expired orders: ${error.message}`);
      }

      const results = [];
      for (const order of expiredOrders || []) {
        const result = await this.updateOrderStatus(order.id, 'payment_expired', 'Payment timer expired');
        results.push(result);
      }

      return {
        success: true,
        data: results,
        message: `Processed ${results.length} expired orders`
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        data: null
      };
    }
  }

  /**
   * Validate status transitions
   */
  validateStatusTransition(currentStatus, newStatus) {
    const validTransitions = {
      'pending_payment': ['payment_submitted', 'payment_expired', 'cancelled'],
      'payment_submitted': ['payment_confirmed', 'payment_rejected'],
      'payment_confirmed': ['awaiting_seller_confirmation'],
      'awaiting_seller_confirmation': ['confirmed', 'rejected'],
      'confirmed': ['ready_for_shipment', 'cancelled'],
      'ready_for_shipment': ['shipped'],
      'shipped': ['out_for_delivery'],
      'out_for_delivery': ['delivered'],
      'delivered': [], // Terminal state
      'cancelled': [], // Terminal state
      'rejected': [], // Terminal state
      'payment_expired': [], // Terminal state
      'payment_rejected': ['pending_payment'] // Allow retry
    };

    return validTransitions[currentStatus]?.includes(newStatus) || false;
  }

  /**
   * Create order notification
   */
  async createOrderNotification(orderId, notificationType, context) {
    try {
      const notificationTemplates = {
        'order_created': {
          title: 'Order Created',
          message: `Your order for ${context.product_name} has been created successfully.`
        },
        'payment_submitted': {
          title: 'Payment Proof Submitted',
          message: 'Payment proof has been submitted and is awaiting verification.'
        },
        'payment_confirmed': {
          title: 'Payment Confirmed',
          message: 'Your payment has been verified and confirmed.'
        },
        'order_confirmed': {
          title: 'Order Confirmed',
          message: 'Your order has been confirmed by the seller.'
        },
        'order_shipped': {
          title: 'Order Shipped',
          message: 'Your order has been shipped and is on its way.'
        },
        'order_delivered': {
          title: 'Order Delivered',
          message: 'Your order has been delivered successfully.'
        }
      };

      const template = notificationTemplates[notificationType];
      if (!template) return;

      const notification = {
        order_id: orderId,
        recipient_type: context.admin_notification ? 'admin' : 'customer',
        recipient_id: context.customer_email || context.admin_email || 'admin@rewear.com',
        notification_type: notificationType,
        title: template.title,
        message: template.message,
        read_status: false,
        delivery_method: 'both',
        created_at: new Date().toISOString()
      };

      await this.db
        .from('order_notifications')
        .insert(notification);

    } catch (error) {
      console.error('Failed to create notification:', error);
    }
  }

  /**
   * Create status change notification
   */
  async createStatusChangeNotification(orderId, newStatus, customerEmail) {
    const statusNotificationMap = {
      'payment_confirmed': 'payment_confirmed',
      'confirmed': 'order_confirmed',
      'shipped': 'order_shipped',
      'delivered': 'order_delivered'
    };

    const notificationType = statusNotificationMap[newStatus];
    if (notificationType) {
      await this.createOrderNotification(orderId, notificationType, {
        customer_email: customerEmail
      });
    }
  }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
  module.exports = OrderManagementAPI;
} else {
  window.OrderManagementAPI = OrderManagementAPI;
}