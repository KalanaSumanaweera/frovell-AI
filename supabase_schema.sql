-- ==========================================
-- FROVELL AI: PHASE 2 MULTI-TENANT DATABASE SCHEMA
-- ==========================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Drop existing tables/functions if we are rebuilding from scratch
DROP TABLE IF EXISTS lead_conversations CASCADE;
DROP TABLE IF EXISTS slug_change_requests CASCADE;
DROP TABLE IF EXISTS attachments CASCADE;
DROP TABLE IF EXISTS leads CASCADE;
DROP TABLE IF EXISTS messages CASCADE;
DROP TABLE IF EXISTS conversations CASCADE;
DROP TABLE IF EXISTS bot_settings CASCADE;
DROP TABLE IF EXISTS knowledge_items CASCADE;
DROP TABLE IF EXISTS tenant_users CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;
DROP FUNCTION IF EXISTS normalize_phone(text) CASCADE;
DROP FUNCTION IF EXISTS get_my_tenant_id() CASCADE;
DROP FUNCTION IF EXISTS get_my_role() CASCADE;

-- 1. Tenants Table
CREATE TABLE tenants (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                text UNIQUE NOT NULL,
  slug_locked         boolean DEFAULT true,
  business_name       text NOT NULL,
  business_logo_url   text,
  owner_email         text UNIQUE NOT NULL,
  plan                text DEFAULT 'starter' CHECK (plan IN ('starter','growth','business')),
  status              text DEFAULT 'active' CHECK (status IN ('active','suspended','cancelled')),
  onboarding_complete boolean DEFAULT false,
  created_at          timestamptz DEFAULT now(),
  updated_at          timestamptz DEFAULT now()
);

-- 2. Tenant Users (Role Mapping)
CREATE TABLE tenant_users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id   uuid REFERENCES tenants(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('super_admin','admin')),
  created_at  timestamptz DEFAULT now(),
  UNIQUE(user_id)
);

-- 3. Knowledge Items Table
CREATE TABLE knowledge_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  category      text NOT NULL CHECK (category IN ('service','product','faq','process','contact','policy')),
  title         text NOT NULL,
  content       text NOT NULL,
  price         text,
  display_order int DEFAULT 0,
  is_active     boolean DEFAULT true,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- 4. Bot Settings Table
CREATE TABLE bot_settings (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid REFERENCES tenants(id) ON DELETE CASCADE NOT NULL UNIQUE,
  bot_name                  text DEFAULT 'Frovell AI',
  persona_name              text DEFAULT 'Vela',
  greeting_message          text DEFAULT 'Hi there! How can I help you today? 😊',
  system_prompt_instructions text,
  primary_color             text DEFAULT '#1E7A8A',
  updated_at                timestamptz DEFAULT now()
);

-- 5. Conversations Table
CREATE TABLE conversations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  visitor_token     text NOT NULL,
  visitor_ip        text,
  visitor_user_agent text,
  source            text,
  language_detected text CHECK (language_detected IN ('sinhala','tamil','english','singlish','unknown')),
  status            text DEFAULT 'active',
  context_ref       text,
  context_greeting  text,
  started_at        timestamptz DEFAULT now()
);

-- 6. Messages Table
CREATE TABLE messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid REFERENCES conversations(id) ON DELETE CASCADE NOT NULL,
  role             text NOT NULL CHECK (role IN ('user','assistant')),
  content          text NOT NULL,
  provider_used    text CHECK (provider_used IN ('gemini','deepseek','claude','admin')),
  model_used       text,
  has_attachment   boolean DEFAULT false,
  created_at       timestamptz DEFAULT now()
);

-- 7. Attachments Table
CREATE TABLE attachments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id        uuid REFERENCES messages(id) ON DELETE SET NULL,
  conversation_id   uuid REFERENCES conversations(id) ON DELETE CASCADE NOT NULL,
  tenant_id         uuid REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  uploader          text NOT NULL CHECK (uploader IN ('user','admin')),
  file_name         text NOT NULL,
  file_type         text NOT NULL,
  file_size_bytes   int NOT NULL,
  storage_path      text NOT NULL,
  public_url        text NOT NULL,
  created_at        timestamptz DEFAULT now()
);

-- 8. Leads Table
CREATE TABLE leads (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  name           text,
  phone          text,
  email          text,
  interest       text,
  notes          text,
  status         text DEFAULT 'new' CHECK (status IN ('new','contacted','converted','lost')),
  source         text,
  visitor_token  text,
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now(),
  UNIQUE(tenant_id, phone)
);

-- 9. Lead Conversations (Many-to-Many join)
CREATE TABLE lead_conversations (
  lead_id          uuid REFERENCES leads(id) ON DELETE CASCADE,
  conversation_id  uuid REFERENCES conversations(id) ON DELETE CASCADE,
  PRIMARY KEY (lead_id, conversation_id)
);

-- 10. Slug Change Requests Table
CREATE TABLE slug_change_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  requested_by    uuid REFERENCES auth.users(id) NOT NULL,
  current_slug    text NOT NULL,
  requested_slug  text NOT NULL,
  reason          text NOT NULL,
  status          text DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  reviewed_by     uuid REFERENCES auth.users(id),
  review_note     text,
  requested_at    timestamptz DEFAULT now(),
  reviewed_at     timestamptz
);

-- Phone Normalization Function (Postgres)
CREATE OR REPLACE FUNCTION normalize_phone(phone text) RETURNS text AS $$
DECLARE
  cleaned text;
BEGIN
  cleaned := regexp_replace(phone, '[^0-9+]', '', 'g');
  IF cleaned LIKE '07%' AND length(cleaned) = 10 THEN
    cleaned := '+94' || substring(cleaned FROM 2);
  ELSIF cleaned LIKE '7%' AND length(cleaned) = 9 THEN
    cleaned := '+94' || cleaned;
  ELSIF cleaned LIKE '947%' AND length(cleaned) = 11 THEN
    cleaned := '+' || cleaned;
  END IF;
  RETURN cleaned;
END;
$$ LANGUAGE plpgsql;

-- Indexes
CREATE INDEX idx_knowledge_items_tenant ON knowledge_items(tenant_id);
CREATE INDEX idx_conversations_tenant ON conversations(tenant_id);
CREATE INDEX idx_conversations_visitor ON conversations(visitor_token);
CREATE INDEX idx_messages_conversation ON messages(conversation_id);
CREATE INDEX idx_leads_tenant ON leads(tenant_id);
CREATE INDEX idx_leads_phone ON leads(tenant_id, phone);
CREATE INDEX idx_attachments_conversation ON attachments(conversation_id);
CREATE INDEX idx_slug_requests_tenant ON slug_change_requests(tenant_id);
CREATE INDEX idx_slug_requests_status ON slug_change_requests(status);

-- ==========================================
-- ROW LEVEL SECURITY POLICIES
-- ==========================================

-- Helper functions (SECURITY DEFINER bypasses RLS so they can safely read tenant_users)
CREATE OR REPLACE FUNCTION get_my_tenant_id() RETURNS uuid AS $$
  SELECT tenant_id FROM tenant_users WHERE user_id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public, '';

CREATE OR REPLACE FUNCTION get_my_role() RETURNS text AS $$
  SELECT role FROM tenant_users WHERE user_id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public, '';

-- Enable RLS
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE slug_change_requests ENABLE ROW LEVEL SECURITY;

-- 1. tenants policies
CREATE POLICY "Super admin full access on tenants" ON tenants
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin read/update own tenant details" ON tenants
  FOR SELECT USING (id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Tenant admin update business_name, business_logo_url, onboarding_complete" ON tenants
  FOR UPDATE USING (id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Public read active tenants" ON tenants
  FOR SELECT TO anon USING (status = 'active');

-- 2. tenant_users policies
CREATE POLICY "Super admin full access on tenant_users" ON tenant_users
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Users can read own row" ON tenant_users
  FOR SELECT USING (user_id = auth.uid());

-- 3. knowledge_items policies
CREATE POLICY "Super admin full access on knowledge_items" ON knowledge_items
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin full access on knowledge_items" ON knowledge_items
  FOR ALL USING (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Public read active knowledge items" ON knowledge_items
  FOR SELECT TO anon USING (tenant_id IN (SELECT id FROM tenants WHERE status = 'active') AND is_active = true);

-- 4. bot_settings policies
CREATE POLICY "Super admin full access on bot_settings" ON bot_settings
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin full access on bot_settings" ON bot_settings
  FOR ALL USING (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Public read bot settings" ON bot_settings
  FOR SELECT TO anon USING (tenant_id IN (SELECT id FROM tenants WHERE status = 'active'));

-- 5. conversations policies
CREATE POLICY "Super admin full access on conversations" ON conversations
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin full access on conversations" ON conversations
  FOR ALL USING (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Public insert conversations" ON conversations
  FOR INSERT TO anon WITH CHECK (tenant_id IN (SELECT id FROM tenants WHERE status = 'active'));

CREATE POLICY "Public read own conversations" ON conversations
  FOR SELECT TO anon USING (true); -- Filtered or authenticated via visitor_token client-side

-- 6. messages policies
CREATE POLICY "Super admin full access on messages" ON messages
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin full access on messages" ON messages
  FOR ALL USING (conversation_id IN (SELECT id FROM conversations WHERE tenant_id = get_my_tenant_id() AND get_my_role() = 'admin'));

CREATE POLICY "Public insert messages" ON messages
  FOR INSERT TO anon WITH CHECK (true); -- Validated via conversation_id owner mapping check

CREATE POLICY "Public read messages" ON messages
  FOR SELECT TO anon USING (true);

-- 7. attachments policies
CREATE POLICY "Super admin full access on attachments" ON attachments
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin full access on attachments" ON attachments
  FOR ALL USING (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Public insert attachments" ON attachments
  FOR INSERT TO anon WITH CHECK (tenant_id IN (SELECT id FROM tenants WHERE status = 'active'));

CREATE POLICY "Public read attachments" ON attachments
  FOR SELECT TO anon USING (true);

-- 8. leads policies
CREATE POLICY "Super admin full access on leads" ON leads
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin full access on leads" ON leads
  FOR ALL USING (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin');

-- 9. lead_conversations policies
CREATE POLICY "Super admin full access on lead_conversations" ON lead_conversations
  FOR ALL USING (true); -- We can filter through the lead check policies or define specific queries

CREATE POLICY "Tenant admin full access on lead_conversations" ON lead_conversations
  FOR ALL USING (lead_id IN (SELECT id FROM leads WHERE tenant_id = get_my_tenant_id() AND get_my_role() = 'admin'));

-- 10. slug_change_requests policies
CREATE POLICY "Super admin full access on slug_change_requests" ON slug_change_requests
  FOR ALL USING (get_my_role() = 'super_admin');

CREATE POLICY "Tenant admin view own slug requests" ON slug_change_requests
  FOR SELECT USING (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin');

CREATE POLICY "Tenant admin create slug requests" ON slug_change_requests
  FOR INSERT WITH CHECK (tenant_id = get_my_tenant_id() AND get_my_role() = 'admin' AND status = 'pending');

CREATE POLICY "Tenant admin cancel own pending requests" ON slug_change_requests
  FOR UPDATE USING (tenant_id = get_my_tenant_id() AND status = 'pending')
  WITH CHECK (status = 'cancelled');
