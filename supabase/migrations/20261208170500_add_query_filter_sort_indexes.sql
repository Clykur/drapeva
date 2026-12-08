-- ============================================================
-- DRAPEVA — Query Filter, Search & Sort Performance Indexes
-- Covers every column filtered, searched, or sorted across
-- backend routes, Next.js API routes, and frontend API layer.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. PROFILES
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON profiles(phone);
CREATE INDEX IF NOT EXISTS idx_profiles_role_created_at ON profiles(role, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON profiles(created_at DESC);

-- 2. CATEGORIES
CREATE INDEX IF NOT EXISTS idx_categories_active_sort ON categories(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_categories_sort_order ON categories(sort_order);

-- 3. COLLECTIONS
CREATE INDEX IF NOT EXISTS idx_collections_active_sort ON collections(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_collections_sort_order ON collections(sort_order);
CREATE INDEX IF NOT EXISTS idx_collections_featured ON collections(is_featured) WHERE is_featured = TRUE;

-- 4. PRODUCTS (filters, trigram search, and sort orders)
CREATE INDEX IF NOT EXISTS idx_products_fabric ON products(fabric);
CREATE INDEX IF NOT EXISTS idx_products_fabric_trgm ON products USING gin (fabric gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_color_trgm ON products USING gin (color gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_code_trgm ON products USING gin (product_code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_stock_quantity ON products(stock_quantity);
CREATE INDEX IF NOT EXISTS idx_products_sale_price ON products(sale_price) WHERE sale_price IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_featured_created ON products(is_featured DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_status_created ON products(status, created_at DESC);

-- 5. PRODUCT IMAGES
CREATE INDEX IF NOT EXISTS idx_product_images_product_sort ON product_images(product_id, sort_order);

-- 6. HOMEPAGE BANNERS
CREATE INDEX IF NOT EXISTS idx_homepage_banners_active_sort ON homepage_banners(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_homepage_banners_sort_order ON homepage_banners(sort_order);

-- 7. COUPONS
CREATE INDEX IF NOT EXISTS idx_coupons_active ON coupons(is_active);
CREATE INDEX IF NOT EXISTS idx_coupons_created_at ON coupons(created_at DESC);

-- 8. ORDERS
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id ON orders(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;

-- 9. ORDER STATUS HISTORY
CREATE INDEX IF NOT EXISTS idx_order_status_history_order_created ON order_status_history(order_id, created_at ASC);

-- 10. REVIEWS & REVIEW MEDIA
CREATE INDEX IF NOT EXISTS idx_reviews_product_approved_created ON reviews(product_id, is_approved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_approved_created ON reviews(is_approved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_product_approved_rating ON reviews(product_id, is_approved, rating);
CREATE INDEX IF NOT EXISTS idx_reviews_product_approved_helpful ON reviews(product_id, is_approved, helpful_votes DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON reviews(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_review_media_review ON review_media(review_id);

-- 11. WISHLIST & CART ITEMS
CREATE INDEX IF NOT EXISTS idx_wishlist_product ON wishlist(product_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_product ON cart_items(product_id);

-- 12. CUSTOMER ADDRESSES
CREATE INDEX IF NOT EXISTS idx_customer_addresses_user_default_created ON customer_addresses(user_id, is_default DESC, created_at DESC);

-- 13. SUPPORT TICKETS & MESSAGES
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_created ON support_tickets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket_created ON support_messages(ticket_id, created_at ASC);

-- 14. NOTIFICATIONS
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

-- 15. RETURN REQUESTS
CREATE INDEX IF NOT EXISTS idx_return_requests_user_created ON return_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_created_at ON return_requests(created_at DESC);

-- 16. BLOG POSTS
CREATE INDEX IF NOT EXISTS idx_blog_posts_created_at ON blog_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published_created ON blog_posts(is_published, created_at DESC);

-- 17. APPOINTMENTS
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date ASC);
CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id);

-- 18. INVENTORY MOVEMENTS & RESERVATIONS
CREATE INDEX IF NOT EXISTS idx_inventory_movements_created ON inventory_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_variant ON inventory_movements(variant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_reservations_expires_released ON inventory_reservations(expires_at) WHERE is_released = FALSE;

-- 19. CAMELCASE / LEGACY TABLES (guarded with to_regclass checks)
DO $$ BEGIN
  IF to_regclass('"UserSession"') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active_created ON "UserSession"("userId", "isActive", "createdAt" DESC);
  END IF;
  IF to_regclass('"RecentlyViewed"') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_recently_viewed_user_created ON "RecentlyViewed"("userId", "createdAt" DESC);
  END IF;
  IF to_regclass('"RecentSearch"') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_recent_search_user_created ON "RecentSearch"("userId", "createdAt" DESC);
  END IF;
  IF to_regclass('"ProductVariant"') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_product_variants_product_size ON "ProductVariant"("productId", size);
    CREATE INDEX IF NOT EXISTS idx_product_variants_stock_low ON "ProductVariant"(stock) WHERE stock <= 3;
  END IF;
  IF to_regclass('"IdempotencyRequest"') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_idempotency_key ON "IdempotencyRequest"(key);
  END IF;
END $$;
