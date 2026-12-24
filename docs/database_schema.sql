-- Baseline aman untuk PostgreSQL 13+, bukan salinan penuh schema produksi.
-- Policy, function, dan trigger produksi sengaja tidak disertakan.
-- Keenam tabel tetap mengaktifkan Row Level Security; policy perlu ditinjau dan
-- disediakan terpisah sesuai kebutuhan deployment.
-- Tidak membuat schema public karena database standar sudah memilikinya.
-- gen_random_uuid() tersedia built-in pada PostgreSQL 13+; extension tambahan tidak diperlukan.

SET search_path = public;

CREATE TABLE public.categories (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT categories_pkey PRIMARY KEY (id)
);

CREATE TABLE public.products (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  category_id uuid,
  name text NOT NULL,
  purchase_price numeric(12, 2) DEFAULT 0,
  selling_price numeric(12, 2) DEFAULT 0,
  stock integer DEFAULT 0,
  unit character varying(20),
  image_url text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  category character varying(100) DEFAULT 'Umum'::character varying NOT NULL,
  price numeric(10, 2) DEFAULT 0 NOT NULL,
  description text,
  sku character varying(100),
  is_active boolean DEFAULT true NOT NULL,
  min_stock integer DEFAULT 5 NOT NULL,
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_min_stock_nonnegative CHECK (min_stock >= 0),
  CONSTRAINT products_stock_nonnegative CHECK (stock >= 0),
  CONSTRAINT products_category_id_fkey
    FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE SET NULL
);

CREATE TABLE public.profiles (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  name character varying(255),
  email character varying(255),
  password character varying(255),
  role character varying(50) DEFAULT 'cashier'::character varying,
  store_name character varying(100) DEFAULT 'Warung Maduraa'::character varying,
  whatsapp_number character varying(20),
  CONSTRAINT profiles_pkey PRIMARY KEY (id),
  CONSTRAINT profiles_email_key UNIQUE (email),
  CONSTRAINT profiles_role_allowed
    CHECK ((role)::text = ANY (ARRAY['owner'::character varying, 'cashier'::character varying]::text[]))
);

CREATE TABLE public.revoked_tokens (
  jti text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  CONSTRAINT revoked_tokens_pkey PRIMARY KEY (jti)
);

CREATE TABLE public.transactions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid,
  total_amount numeric(12, 2) DEFAULT 0 NOT NULL,
  payment_method character varying(50),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT transactions_pkey PRIMARY KEY (id),
  CONSTRAINT transactions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE TABLE public.transaction_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  transaction_id uuid,
  product_id uuid,
  quantity integer DEFAULT 1 NOT NULL,
  price numeric(12, 2) DEFAULT 0 NOT NULL,
  subtotal numeric(12, 2) DEFAULT 0 NOT NULL,
  CONSTRAINT transaction_items_pkey PRIMARY KEY (id),
  CONSTRAINT transaction_items_quantity_positive CHECK (quantity > 0),
  CONSTRAINT transaction_items_product_id_fkey
    FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL,
  CONSTRAINT transaction_items_transaction_id_fkey
    FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE CASCADE
);

CREATE INDEX idx_categories_name_lower
  ON public.categories USING btree (lower(name));
CREATE INDEX idx_products_category
  ON public.products USING btree (category_id);
CREATE INDEX idx_products_created_at_id_desc
  ON public.products USING btree (created_at DESC, id DESC);
CREATE INDEX idx_products_name
  ON public.products USING btree (name);
CREATE UNIQUE INDEX idx_products_sku_lower_unique
  ON public.products USING btree (lower((sku)::text))
  WHERE sku IS NOT NULL;
CREATE INDEX idx_profiles_email_lower
  ON public.profiles USING btree (lower((email)::text));
CREATE INDEX idx_revoked_tokens_expires_at
  ON public.revoked_tokens USING btree (expires_at);
CREATE INDEX idx_transaction_items_product
  ON public.transaction_items USING btree (product_id);
CREATE INDEX idx_transaction_items_transaction
  ON public.transaction_items USING btree (transaction_id);
CREATE INDEX idx_transactions_created
  ON public.transactions USING btree (created_at);
CREATE INDEX idx_transactions_user
  ON public.transactions USING btree (user_id);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
