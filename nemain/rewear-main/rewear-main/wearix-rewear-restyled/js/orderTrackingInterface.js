// ============================================================
// Order Tracking Interface
// Handles order status display and real-time updates
// ============================================================

/**
 * Order Tracking Interface Class
 * Manages order tracking display and real-time status updates
 */
class OrderTrackingInterface {
  constructor(supabaseClient) {
    this.db = supabaseClient || window.db;
    this.currentOrderId = null;
    this.realtimeSubscription = null;
  }

  /**
   * Load and display order details
   */
  async loadOrderDetails(orderId) {
    try {
      this.currentOrderId = orderId;
      
      // Show loading state
      this.showLoadingState();

      // Fetch order details
      const orderResult = await this.fetchOrderDetails(orderId);
      
      if (!orderResult.success) {
        throw new Error(orderResult.error);
      }

      const order = orderResult.data;

      // Fetch product details
      const productResult = await this.fetchProductDetails(order.product_id);
      
      if (!productResult.success) {
        throw new Error(productResult.error);
      }

      const product = productResult.data;

      // Fetch tracking information if available
      let trackingInfo = null;
      if (order.tracking_number) {
        const trackingResult = await this.fetchTrackingInfo(orderId);
        if (trackingResult.success) {
          trackingInfo = trackingResult.data;
        }
      }

      // Display order information
      this.displayOrderDetails(order, product, trackingInfo);
      
      // Hide loading state and show content
      this.hideLoadingState();

      return {
        success: true,
        message: 'Order details loaded successfully'
      };

    } catch (error) {
      console.error('Error loading order details:', error);
      this.showErrorState(error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Fetch order details from database
   */
  async fetchOrderDetails(orderId) {
    try {
      const { data: order, error } = await this.db
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (error) {
        throw new Error(`Failed to fetch order: ${error.message}`);
      }

      if (!order) {
        throw new Error('Order not found');
      }

      return {
        success: true,
        data: order
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Fetch product details
   */
  async fetchProductDetails(productId) {
    try {
      const { data: product, error } = await this.db
        .from('products')
        .select('id, name, price, image_url')
        .eq('id', productId)
        .single();

      if (error) {
        throw new Error(`Failed to fetch product: ${error.message}`);
      }

      return {
        success: true,
        data: product
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Fetch tracking information
   */
  async fetchTrackingInfo(orderId) {
    try {
      const { data: tracking, error } = await this.db
        .from('order_tracking')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(`Failed to fetch tracking info: ${error.message}`);
      }

      return {
        success: true,
        data: tracking || []
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Display order details in the interface
   */
  displayOrderDetails(order, product, trackingInfo) {
    // Update order header
    document.getElementById('order-id-display').textContent = `Order #: ${order.id}`;

    // Update order details
    document.getElementById('product-name').textContent = product.name;
    document.getElementById('product-size').textContent = order.size_selected || 'N/A';
    document.getElementById('product-quantity').textContent = order.quantity;
    document.getElementById('total-amount').textContent = formatPHP(order.total_price);
    document.getElementById('order-date').textContent = formatDate(order.created_at);

    // Update status badges
    this.updateStatusBadge('order-status', order.status);
    this.updateStatusBadge('payment-status', order.payment_status);

    // Update payment and delivery info
    document.getElementById('payment-method').textContent = order.payment_method || 'Not specified';
    
    // Format delivery address
    if (order.delivery_address) {
      const address = typeof order.delivery_address === 'string' 
        ? JSON.parse(order.delivery_address) 
        : order.delivery_address;
      
      const addressText = `${address.street}, ${address.city}, ${address.province} ${address.postal_code}`;
      document.getElementById('delivery-address').textContent = addressText;
    } else {
      document.getElementById('delivery-address').textContent = 'Not provided yet';
    }

    // Update progress tracker
    this.updateProgressTracker(order.status);

    // Update tracking information if available
    if (order.tracking_number && order.courier_info) {
      this.displayTrackingInfo(order, trackingInfo);
    }

    // Update status history
    this.displayStatusHistory(order);
  }

  /**
   * Update status badge appearance
   */
  updateStatusBadge(elementId, status) {
    const badge = document.getElementById(elementId);
    if (!badge) return;

    // Remove existing status classes
    badge.className = 'status-badge';
    
    // Add appropriate status class
    const statusClass = this.getStatusClass(status);
    badge.classList.add(statusClass);
    
    // Update text
    badge.textContent = this.formatStatusText(status);
  }

  /**
   * Get CSS class for status
   */
  getStatusClass(status) {
    const statusMap = {
      'pending_payment': 'status-pending',
      'payment_submitted': 'status-pending',
      'payment_confirmed': 'status-confirmed',
      'awaiting_seller_confirmation': 'status-pending',
      'confirmed': 'status-confirmed',
      'ready_for_shipment': 'status-preparing',
      'shipped': 'status-shipped',
      'out_for_delivery': 'status-shipped',
      'delivered': 'status-delivered',
      'cancelled': 'status-cancelled',
      'rejected': 'status-cancelled',
      'pending': 'status-pending',
      'submitted': 'status-pending',
      'verified': 'status-confirmed',
      'expired': 'status-cancelled'
    };

    return statusMap[status] || 'status-pending';
  }

  /**
   * Format status text for display
   */
  formatStatusText(status) {
    return status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  /**
   * Update progress tracker
   */
  updateProgressTracker(orderStatus) {
    const steps = [
      { id: 'step-ordered', statuses: ['pending_payment', 'payment_submitted', 'payment_confirmed', 'awaiting_seller_confirmation', 'confirmed', 'ready_for_shipment', 'shipped', 'out_for_delivery', 'delivered'] },
      { id: 'step-confirmed', statuses: ['confirmed', 'ready_for_shipment', 'shipped', 'out_for_delivery', 'delivered'] },
      { id: 'step-preparing', statuses: ['ready_for_shipment', 'shipped', 'out_for_delivery', 'delivered'] },
      { id: 'step-shipped', statuses: ['shipped', 'out_for_delivery', 'delivered'] },
      { id: 'step-delivered', statuses: ['delivered'] }
    ];

    let completedSteps = 0;
    let activeStep = -1;

    steps.forEach((step, index) => {
      const stepElement = document.getElementById(step.id);
      if (!stepElement) return;

      if (step.statuses.includes(orderStatus)) {
        if (step.id === 'step-delivered' && orderStatus === 'delivered') {
          // Final step - mark as completed
          stepElement.classList.add('completed');
          stepElement.classList.remove('active');
          completedSteps = steps.length;
        } else if (activeStep === -1) {
          // First matching step - mark as active
          stepElement.classList.add('active');
          stepElement.classList.remove('completed');
          activeStep = index;
          completedSteps = index;
        } else {
          // Previous steps - mark as completed
          stepElement.classList.add('completed');
          stepElement.classList.remove('active');
        }
      } else {
        // Future steps - remove all classes
        stepElement.classList.remove('completed', 'active');
      }
    });

    // Update progress line
    const progressFill = document.getElementById('progress-fill');
    if (progressFill) {
      const progressPercentage = (completedSteps / (steps.length - 1)) * 100;
      progressFill.style.width = `${Math.min(progressPercentage, 100)}%`;
    }

    // Update step labels
    steps.forEach((step, index) => {
      const stepElement = document.getElementById(step.id);
      if (!stepElement) return;

      const label = stepElement.parentElement.querySelector('.step-label');
      if (label) {
        if (stepElement.classList.contains('completed')) {
          label.classList.add('completed');
          label.classList.remove('active');
        } else if (stepElement.classList.contains('active')) {
          label.classList.add('active');
          label.classList.remove('completed');
        } else {
          label.classList.remove('completed', 'active');
        }
      }
    });
  }

  /**
   * Display tracking information
   */
  displayTrackingInfo(order, trackingInfo) {
    const trackingInfoElement = document.getElementById('tracking-info');
    if (!trackingInfoElement) return;

    // Show tracking section
    trackingInfoElement.style.display = 'block';

    // Update tracking number
    document.getElementById('tracking-number').textContent = order.tracking_number;

    // Update courier information
    if (order.courier_info) {
      const courierInfo = typeof order.courier_info === 'string' 
        ? JSON.parse(order.courier_info) 
        : order.courier_info;

      document.getElementById('courier-name').textContent = courierInfo.name || 'Not specified';
      document.getElementById('courier-contact').textContent = courierInfo.contact_number || 'Not specified';
    }

    // Show estimated delivery if available
    if (trackingInfo && trackingInfo.length > 0) {
      const latestTracking = trackingInfo[0];
      if (latestTracking.estimated_delivery) {
        const estimatedDeliveryRow = document.getElementById('estimated-delivery-row');
        const estimatedDeliveryElement = document.getElementById('estimated-delivery');
        
        if (estimatedDeliveryRow && estimatedDeliveryElement) {
          estimatedDeliveryRow.style.display = 'flex';
          estimatedDeliveryElement.textContent = formatDate(latestTracking.estimated_delivery);
        }
      }
    }
  }

  /**
   * Display status history timeline
   */
  displayStatusHistory(order) {
    const timeline = document.getElementById('status-timeline');
    if (!timeline) return;

    // Parse status history
    let statusHistory = [];
    try {
      statusHistory = order.status_history ? JSON.parse(order.status_history) : [];
    } catch (error) {
      console.error('Error parsing status history:', error);
      statusHistory = [];
    }

    // Clear existing timeline
    timeline.innerHTML = '';

    // Add timeline items (reverse order to show latest first)
    statusHistory.reverse().forEach((historyItem, index) => {
      const timelineItem = document.createElement('div');
      timelineItem.className = 'timeline-item';

      timelineItem.innerHTML = `
        <div class="timeline-dot"></div>
        <div class="timeline-content">
          <div class="timeline-status">${this.formatStatusText(historyItem.status)}</div>
          <div class="timeline-message">${historyItem.message || 'Status updated'}</div>
          <div class="timeline-time">${formatDate(historyItem.timestamp)}</div>
        </div>
      `;

      timeline.appendChild(timelineItem);
    });

    // If no history, show a default message
    if (statusHistory.length === 0) {
      timeline.innerHTML = `
        <div class="timeline-item">
          <div class="timeline-dot"></div>
          <div class="timeline-content">
            <div class="timeline-status">Order Created</div>
            <div class="timeline-message">Your order has been placed successfully</div>
            <div class="timeline-time">${formatDate(order.created_at)}</div>
          </div>
        </div>
      `;
    }
  }

  /**
   * Show loading state
   */
  showLoadingState() {
    document.getElementById('loading-state').style.display = 'block';
    document.getElementById('error-state').style.display = 'none';
    document.getElementById('tracking-content').style.display = 'none';
  }

  /**
   * Hide loading state and show content
   */
  hideLoadingState() {
    document.getElementById('loading-state').style.display = 'none';
    document.getElementById('error-state').style.display = 'none';
    document.getElementById('tracking-content').style.display = 'block';
  }

  /**
   * Show error state
   */
  showErrorState(errorMessage) {
    document.getElementById('loading-state').style.display = 'none';
    document.getElementById('tracking-content').style.display = 'none';
    document.getElementById('error-state').style.display = 'block';
    document.getElementById('error-message').textContent = errorMessage;
  }

  /**
   * Set up real-time updates using Supabase subscriptions
   */
  setupRealTimeUpdates(orderId) {
    try {
      // Subscribe to order changes
      this.realtimeSubscription = this.db
        .channel('order-tracking')
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${orderId}`
        }, (payload) => {
          console.log('Order updated:', payload);
          this.handleRealTimeUpdate(payload.new);
        })
        .on('postgres_changes', {
          event: 'INSERT',
          schema: 'public',
          table: 'order_tracking',
          filter: `order_id=eq.${orderId}`
        }, (payload) => {
          console.log('Tracking updated:', payload);
          this.handleTrackingUpdate(payload.new);
        })
        .subscribe();

    } catch (error) {
      console.error('Error setting up real-time updates:', error);
    }
  }

  /**
   * Handle real-time order updates
   */
  async handleRealTimeUpdate(updatedOrder) {
    try {
      // Fetch fresh product data
      const productResult = await this.fetchProductDetails(updatedOrder.product_id);
      if (!productResult.success) return;

      const product = productResult.data;

      // Fetch tracking info if available
      let trackingInfo = null;
      if (updatedOrder.tracking_number) {
        const trackingResult = await this.fetchTrackingInfo(updatedOrder.id);
        if (trackingResult.success) {
          trackingInfo = trackingResult.data;
        }
      }

      // Update display
      this.displayOrderDetails(updatedOrder, product, trackingInfo);

      // Show notification
      showSuccess(
        'Order Updated',
        `Your order status has been updated to: ${this.formatStatusText(updatedOrder.status)}`
      );

    } catch (error) {
      console.error('Error handling real-time update:', error);
    }
  }

  /**
   * Handle real-time tracking updates
   */
  handleTrackingUpdate(newTracking) {
    // Reload order details to get the latest tracking information
    if (this.currentOrderId) {
      this.loadOrderDetails(this.currentOrderId);
    }
  }

  /**
   * Cleanup resources
   */
  cleanup() {
    if (this.realtimeSubscription) {
      this.realtimeSubscription.unsubscribe();
      this.realtimeSubscription = null;
    }
  }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
  module.exports = OrderTrackingInterface;
} else {
  window.OrderTrackingInterface = OrderTrackingInterface;
}