// ============================================================
// GCash Payment Interface
// Handles GCash payment processing with timer and proof upload
// ============================================================

/**
 * GCash Payment Interface Class
 * Manages payment instructions, timer, and proof upload functionality
 */
class GCashPaymentInterface {
  constructor(orderManagementAPI) {
    this.orderAPI = orderManagementAPI;
    this.timerInterval = null;
    this.currentOrderId = null;
    this.paymentExpiresAt = null;
  }

  /**
   * Initialize GCash payment interface for an order
   */
  async initializePayment(orderId) {
    try {
      this.currentOrderId = orderId;
      
      // Get order details
      const orderResult = await this.getOrderDetails(orderId);
      if (!orderResult.success) {
        throw new Error(orderResult.error);
      }

      const order = orderResult.data;
      this.paymentExpiresAt = new Date(order.payment_timer_expires);

      // Check if payment timer has already expired
      if (new Date() > this.paymentExpiresAt) {
        throw new Error('Payment timer has expired for this order');
      }

      // Display payment interface
      this.displayPaymentInterface(order);
      
      // Start countdown timer
      this.startPaymentTimer();

      return {
        success: true,
        message: 'Payment interface initialized successfully'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Display GCash payment instructions and interface
   */
  displayPaymentInterface(order) {
    const paymentContainer = document.getElementById('gcash-payment-container');
    if (!paymentContainer) {
      console.error('GCash payment container not found');
      return;
    }

    const gcashNumber = '09123456789'; // Replace with your actual GCash merchant number
    const gcashName = 'REWEAR MARKETPLACE'; // Replace with your actual merchant name

    paymentContainer.innerHTML = `
      <div class="gcash-payment-interface">
        <div class="payment-header">
          <h2>Complete Your Payment</h2>
          <div class="payment-timer" id="payment-timer">
            <span class="timer-label">Time Remaining:</span>
            <span class="timer-display" id="timer-display">15:00</span>
          </div>
        </div>

        <div class="order-summary">
          <h3>Order Summary</h3>
          <div class="order-details">
            <p><strong>Order ID:</strong> ${order.id}</p>
            <p><strong>Total Amount:</strong> ${formatPHP(order.total_price)}</p>
            <p><strong>Payment Method:</strong> GCash</p>
          </div>
        </div>

        <div class="gcash-instructions">
          <h3>GCash Payment Instructions</h3>
          <div class="instruction-steps">
            <div class="step">
              <span class="step-number">1</span>
              <div class="step-content">
                <p><strong>Open your GCash app</strong></p>
                <p>Launch the GCash mobile application on your phone</p>
              </div>
            </div>
            
            <div class="step">
              <span class="step-number">2</span>
              <div class="step-content">
                <p><strong>Send Money</strong></p>
                <p>Select "Send Money" and choose "Send to Mobile Number"</p>
              </div>
            </div>
            
            <div class="step">
              <span class="step-number">3</span>
              <div class="step-content">
                <p><strong>Enter Payment Details</strong></p>
                <div class="payment-details-box">
                  <p><strong>Mobile Number:</strong> <span class="gcash-number">${gcashNumber}</span></p>
                  <p><strong>Account Name:</strong> <span class="gcash-name">${gcashName}</span></p>
                  <p><strong>Amount:</strong> <span class="payment-amount">${formatPHP(order.total_price)}</span></p>
                </div>
              </div>
            </div>
            
            <div class="step">
              <span class="step-number">4</span>
              <div class="step-content">
                <p><strong>Complete the Transaction</strong></p>
                <p>Review the details and confirm your payment</p>
              </div>
            </div>
            
            <div class="step">
              <span class="step-number">5</span>
              <div class="step-content">
                <p><strong>Upload Proof of Payment</strong></p>
                <p>Take a screenshot of your successful transaction and upload it below</p>
              </div>
            </div>
          </div>
        </div>

        <div class="proof-upload-section">
          <h3>Upload Proof of Payment</h3>
          <div class="upload-container">
            <input type="file" id="proof-file-input" accept=".jpg,.jpeg,.png,.pdf" style="display: none;">
            <div class="upload-area" id="upload-area">
              <div class="upload-icon">📁</div>
              <p>Click to upload or drag and drop</p>
              <p class="upload-hint">Supported formats: JPG, PNG, PDF (Max 10MB)</p>
            </div>
            <div class="file-preview" id="file-preview" style="display: none;">
              <img id="preview-image" src="" alt="Preview" style="max-width: 200px; max-height: 200px;">
              <p id="file-name"></p>
              <button type="button" id="remove-file" class="btn-secondary">Remove File</button>
            </div>
          </div>
          
          <div class="gcash-reference-section">
            <label for="gcash-reference">GCash Reference Number (Optional):</label>
            <input type="text" id="gcash-reference" placeholder="Enter reference number from your GCash receipt">
          </div>
          
          <button type="button" id="submit-payment-proof" class="btn-primary" disabled>
            Submit Payment Proof
          </button>
        </div>

        <div class="payment-notes">
          <h4>Important Notes:</h4>
          <ul>
            <li>Payment must be completed within the time limit</li>
            <li>Upload a clear screenshot of your successful GCash transaction</li>
            <li>Include the reference number for faster verification</li>
            <li>Your order will be processed after payment verification</li>
          </ul>
        </div>
      </div>
    `;

    // Initialize upload functionality
    this.initializeFileUpload();
    
    // Initialize submit button
    this.initializeSubmitButton();
  }

  /**
   * Start the payment countdown timer
   */
  startPaymentTimer() {
    this.updateTimerDisplay();
    
    this.timerInterval = setInterval(() => {
      this.updateTimerDisplay();
    }, 1000);
  }

  /**
   * Update timer display
   */
  updateTimerDisplay() {
    const timerDisplay = document.getElementById('timer-display');
    if (!timerDisplay || !this.paymentExpiresAt) return;

    const now = new Date();
    const timeLeft = this.paymentExpiresAt.getTime() - now.getTime();

    if (timeLeft <= 0) {
      // Timer expired
      this.handleTimerExpiration();
      return;
    }

    const minutes = Math.floor(timeLeft / (1000 * 60));
    const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);
    
    timerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    // Add warning class when less than 5 minutes remaining
    if (timeLeft < 5 * 60 * 1000) {
      timerDisplay.classList.add('timer-warning');
    }
    
    // Add critical class when less than 1 minute remaining
    if (timeLeft < 60 * 1000) {
      timerDisplay.classList.add('timer-critical');
    }
  }

  /**
   * Handle timer expiration
   */
  async handleTimerExpiration() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    const timerDisplay = document.getElementById('timer-display');
    if (timerDisplay) {
      timerDisplay.textContent = '00:00';
      timerDisplay.classList.add('timer-expired');
    }

    // Disable the interface
    this.disablePaymentInterface();

    // Show expiration modal
    showError(
      'Payment Timer Expired',
      'The payment time limit has expired. Your order has been cancelled. Please place a new order to continue.',
      'Place New Order'
    );

    // Notify backend about expiration (handled automatically by the system)
    try {
      await this.orderAPI.handleExpiredOrders();
    } catch (error) {
      console.error('Error handling expired order:', error);
    }
  }

  /**
   * Disable payment interface when timer expires
   */
  disablePaymentInterface() {
    const submitButton = document.getElementById('submit-payment-proof');
    const fileInput = document.getElementById('proof-file-input');
    const uploadArea = document.getElementById('upload-area');
    const gcashReference = document.getElementById('gcash-reference');

    if (submitButton) submitButton.disabled = true;
    if (fileInput) fileInput.disabled = true;
    if (uploadArea) uploadArea.classList.add('disabled');
    if (gcashReference) gcashReference.disabled = true;
  }

  /**
   * Initialize file upload functionality
   */
  initializeFileUpload() {
    const fileInput = document.getElementById('proof-file-input');
    const uploadArea = document.getElementById('upload-area');
    const filePreview = document.getElementById('file-preview');
    const removeFileBtn = document.getElementById('remove-file');

    if (!fileInput || !uploadArea) return;

    // Click to upload
    uploadArea.addEventListener('click', () => {
      fileInput.click();
    });

    // Drag and drop functionality
    uploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadArea.classList.add('drag-over');
    });

    uploadArea.addEventListener('dragleave', () => {
      uploadArea.classList.remove('drag-over');
    });

    uploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadArea.classList.remove('drag-over');
      
      const files = e.dataTransfer.files;
      if (files.length > 0) {
        this.handleFileSelection(files[0]);
      }
    });

    // File input change
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        this.handleFileSelection(e.target.files[0]);
      }
    });

    // Remove file button
    if (removeFileBtn) {
      removeFileBtn.addEventListener('click', () => {
        this.clearFileSelection();
      });
    }
  }

  /**
   * Handle file selection and validation
   */
  handleFileSelection(file) {
    // Validate file type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      showError('Invalid File Type', 'Please upload a JPG, PNG, or PDF file.');
      return;
    }

    // Validate file size (10MB limit)
    const maxSize = 10 * 1024 * 1024; // 10MB in bytes
    if (file.size > maxSize) {
      showError('File Too Large', 'Please upload a file smaller than 10MB.');
      return;
    }

    // Store file reference
    this.selectedFile = file;

    // Show preview
    this.showFilePreview(file);

    // Enable submit button
    this.updateSubmitButtonState();
  }

  /**
   * Show file preview
   */
  showFilePreview(file) {
    const uploadArea = document.getElementById('upload-area');
    const filePreview = document.getElementById('file-preview');
    const previewImage = document.getElementById('preview-image');
    const fileName = document.getElementById('file-name');

    if (!filePreview || !fileName) return;

    uploadArea.style.display = 'none';
    filePreview.style.display = 'block';
    fileName.textContent = file.name;

    // Show image preview for image files
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        previewImage.src = e.target.result;
        previewImage.style.display = 'block';
      };
      reader.readAsDataURL(file);
    } else {
      previewImage.style.display = 'none';
    }
  }

  /**
   * Clear file selection
   */
  clearFileSelection() {
    const fileInput = document.getElementById('proof-file-input');
    const uploadArea = document.getElementById('upload-area');
    const filePreview = document.getElementById('file-preview');

    if (fileInput) fileInput.value = '';
    if (uploadArea) uploadArea.style.display = 'block';
    if (filePreview) filePreview.style.display = 'none';

    this.selectedFile = null;
    this.updateSubmitButtonState();
  }

  /**
   * Update submit button state
   */
  updateSubmitButtonState() {
    const submitButton = document.getElementById('submit-payment-proof');
    if (!submitButton) return;

    const hasFile = this.selectedFile !== null;
    const timerNotExpired = this.paymentExpiresAt && new Date() < this.paymentExpiresAt;

    submitButton.disabled = !hasFile || !timerNotExpired;
  }

  /**
   * Initialize submit button functionality
   */
  initializeSubmitButton() {
    const submitButton = document.getElementById('submit-payment-proof');
    if (!submitButton) return;

    submitButton.addEventListener('click', async () => {
      await this.submitPaymentProof();
    });
  }

  /**
   * Submit payment proof
   */
  async submitPaymentProof() {
    if (!this.selectedFile || !this.currentOrderId) {
      showError('Missing Information', 'Please select a file before submitting.');
      return;
    }

    const submitButton = document.getElementById('submit-payment-proof');
    const gcashReference = document.getElementById('gcash-reference');

    try {
      // Disable submit button during processing
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';
      }

      // Show loading modal
      const loadingModal = showLoadingModal('Submitting Payment Proof', 'Please wait while we process your payment proof...');

      // Simulate file upload (in real implementation, upload to storage service)
      const proofUrl = await this.uploadFile(this.selectedFile);

      // Prepare payment data
      const paymentData = {
        payment_method: 'gcash',
        proof_of_payment_url: proofUrl,
        gcash_reference_number: gcashReference ? gcashReference.value.trim() : ''
      };

      // Submit to API
      const result = await this.orderAPI.submitPaymentProof(this.currentOrderId, paymentData);

      // Hide loading modal
      hideLoadingModal();

      if (result.success) {
        // Stop timer
        if (this.timerInterval) {
          clearInterval(this.timerInterval);
          this.timerInterval = null;
        }

        // Show success message
        showSuccess(
          'Payment Proof Submitted!',
          'Your payment proof has been submitted successfully. We will verify your payment and notify you once confirmed.',
          'Continue Shopping'
        );

        // Redirect to order tracking page
        setTimeout(() => {
          window.location.href = `order-tracking.html?order_id=${this.currentOrderId}`;
        }, 3000);

      } else {
        showError('Submission Failed', result.error || 'Failed to submit payment proof. Please try again.');
      }

    } catch (error) {
      hideLoadingModal();
      showError('Submission Error', 'An error occurred while submitting your payment proof. Please try again.');
      console.error('Payment proof submission error:', error);

    } finally {
      // Re-enable submit button
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Payment Proof';
      }
    }
  }

  /**
   * Upload file to storage service
   */
  async uploadFile(file) {
    try {
      // Create a unique filename
      const timestamp = Date.now();
      const randomId = Math.random().toString(36).substring(2, 15);
      const fileExtension = file.name.split('.').pop();
      const fileName = `payment_proof_${timestamp}_${randomId}.${fileExtension}`;
      
      // In a production environment, you would upload to your storage service
      // For now, we'll create a data URL as a placeholder
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          // In production, replace this with actual cloud storage URL
          const mockUrl = `https://storage.rewear.com/payment-proofs/${fileName}`;
          resolve(mockUrl);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      
    } catch (error) {
      throw new Error('Failed to upload file: ' + error.message);
    }
  }

  /**
   * Get order details from API
   */
  async getOrderDetails(orderId) {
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
   * Cleanup resources
   */
  cleanup() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
  module.exports = GCashPaymentInterface;
} else {
  window.GCashPaymentInterface = GCashPaymentInterface;
}