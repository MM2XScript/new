-- ============================================================
-- REWEAR — ORDER MANAGEMENT AND TRACKING SYSTEM EXTENSIONS
-- Extends existing orders table and adds new tables for
-- comprehensive order lifecycle management
-- ============================================================

-- -------------------------------------------------------
-- EXTEND ORDERS TABLE: Add tracking and payment fields
-- -------------------------------------------------------
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'pending';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_timer_expires timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS proof_of_payment_url text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_address jsonb;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_number text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS courier_info jsonb;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_status text DEFAULT 'pending';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS status_history jsonb DEFAULT '[]';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Update status constraint to include new order statuses
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check 
  CHECK (status IN ('pending_payment', 'payment_submitted', 'payment_confirmed', 
                   'payment_expired', 'payment_rejected', 'awaiting_seller_confirmation',
                   'confirmed', 'ready_for_shipment', 'shipped', 'out_for_delivery', 
                   'delivered', 'cancelled', 'rejected'));

-- Add payment status constraint
ALTER TABLE orders ADD CONSTRAINT orders_payment_status_check 
  CHECK (payment_status IN ('pending', 'submitted', 'verified', 'rejected', 'expired'));

-- Add delivery status constraint
ALTER TABLE orders ADD CONSTRAINT orders_delivery_status_check 
  CHECK (delivery_status IN ('pending', 'preparing', 'shipped', 'out_for_delivery', 'delivered'));

-- -------------------------------------------------------
-- NEW TABLE: order_payments
-- Tracks payment processing with GCash integration
-- -------------------------------------------------------
CREATE TABLE order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  payment_method text NOT NULL CHECK (payment_method IN ('gcash', 'cash', 'bank_transfer')),
  amount numeric(10,2) NOT NULL,
  gcash_reference_number text,
  proof_of_payment_url text,
  payment_status text DEFAULT 'pending' CHECK (payment_status IN ('pending', 'submitted', 'verified', 'rejected', 'expired')),
  admin_verified_by uuid,
  admin_verified_at timestamptz,
  verification_notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- -------------------------------------------------------
-- NEW TABLE: order_tracking
-- Stores tracking information and status updates
-- -------------------------------------------------------
CREATE TABLE order_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  message text,
  location text,
  tracking_number text,
  courier_name text,
  courier_contact text,
  estimated_delivery timestamptz,
  created_at timestamptz DEFAULT now(),
  created_by uuid
);

-- -------------------------------------------------------
-- NEW TABLE: order_notifications
-- Manages notifications for order status changes
-- -------------------------------------------------------
CREATE TABLE order_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  recipient_type text NOT NULL CHECK (recipient_type IN ('customer', 'seller', 'admin')),
  recipient_id text NOT NULL, -- email or user identifier
  notification_type text NOT NULL CHECK (notification_type IN ('order_created', 'payment_submitted', 'payment_confirmed', 'order_confirmed', 'order_shipped', 'order_delivered')),
  title text NOT NULL,
  message text NOT NULL,
  read_status boolean DEFAULT false,
  delivery_method text DEFAULT 'in_app' CHECK (delivery_method IN ('in_app', 'email', 'both')),
  sent_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- -------------------------------------------------------
-- INDEXES FOR PERFORMANCE
-- -------------------------------------------------------

-- Orders table indexes
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders (payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_status ON orders (delivery_status);
CREATE INDEX IF NOT EXISTS idx_orders_tracking_number ON orders (tracking_number);
CREATE INDEX IF NOT EXISTS idx_orders_updated_at ON orders (updated_at);

-- Order payments indexes
CREATE INDEX IF NOT EXISTS idx_order_payments_order_id ON order_payments (order_id);
CREATE INDEX IF NOT EXISTS idx_order_payments_status ON order_payments (payment_status);
CREATE INDEX IF NOT EXISTS idx_order_payments_created_at ON order_payments (created_at);

-- Order tracking indexes
CREATE INDEX IF NOT EXISTS idx_order_tracking_order_id ON order_tracking (order_id);
CREATE INDEX IF NOT EXISTS idx_order_tracking_status ON order_tracking (status);
CREATE INDEX IF NOT EXISTS idx_order_tracking_tracking_number ON order_tracking (tracking_number);

-- Order notifications indexes
CREATE INDEX IF NOT EXISTS idx_order_notifications_order_id ON order_notifications (order_id);
CREATE INDEX IF NOT EXISTS idx_order_notifications_recipient ON order_notifications (recipient_type, recipient_id);
CREATE INDEX IF NOT EXISTS idx_order_notifications_read_status ON order_notifications (read_status);

-- -------------------------------------------------------
-- ROW LEVEL SECURITY POLICIES
-- -------------------------------------------------------

-- Order payments
ALTER TABLE order_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin read order_payments" ON order_payments FOR SELECT TO anon USING (true);
CREATE POLICY "Admin insert order_payments" ON order_payments FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Admin update order_payments" ON order_payments FOR UPDATE TO anon USING (true) WITH CHECK (true);

-- Order tracking
ALTER TABLE order_tracking ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin read order_tracking" ON order_tracking FOR SELECT TO anon USING (true);
CREATE POLICY "Admin insert order_tracking" ON order_tracking FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Admin update order_tracking" ON order_tracking FOR UPDATE TO anon USING (true) WITH CHECK (true);

-- Order notifications
ALTER TABLE order_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin read order_notifications" ON order_notifications FOR SELECT TO anon USING (true);
CREATE POLICY "Admin insert order_notifications" ON order_notifications FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Admin update order_notifications" ON order_notifications FOR UPDATE TO anon USING (true) WITH CHECK (true);

-- -------------------------------------------------------
-- TRIGGERS FOR AUTOMATIC UPDATES
-- -------------------------------------------------------

-- Update orders.updated_at on any change
CREATE OR REPLACE FUNCTION update_orders_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION update_orders_updated_at();

-- Update order_payments.updated_at on any change
CREATE OR REPLACE FUNCTION update_order_payments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_order_payments_updated_at
  BEFORE UPDATE ON order_payments
  FOR EACH ROW
  EXECUTE FUNCTION update_order_payments_updated_at();