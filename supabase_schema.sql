-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Knowledge Items Table
create table if not exists public.knowledge_items (
  id uuid default gen_random_uuid() primary key,
  category text not null check (category in ('service','product','faq','process','contact','policy')),
  title text not null,
  content text not null,
  price text,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- 2. Bot Settings Table (Single-row design)
create table if not exists public.bot_settings (
  id uuid default '00000000-0000-0000-0000-000000000000'::uuid primary key,
  bot_name text default 'Frovell AI' not null,
  greeting_message text default 'Hello! Welcome to Frovell. How can I help you grow your business today?' not null,
  system_prompt_instructions text not null,
  primary_color text default '#1E7A8A' not null,
  updated_at timestamptz default now() not null,
  constraint single_row_restriction check (id = '00000000-0000-0000-0000-000000000000'::uuid)
);

-- 3. Conversations Table
create table if not exists public.conversations (
  id uuid default gen_random_uuid() primary key,
  started_at timestamptz default now() not null,
  source text, -- 'whatsapp', 'website', 'instagram', etc.
  status text default 'active' not null check (status in ('active', 'archived'))
);

-- 4. Messages Table
create table if not exists public.messages (
  id uuid default gen_random_uuid() primary key,
  conversation_id uuid references public.conversations(id) on delete cascade not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  provider_used text,
  created_at timestamptz default now() not null
);

-- 5. Leads Table
create table if not exists public.leads (
  id uuid default gen_random_uuid() primary key,
  conversation_id uuid references public.conversations(id) on delete set null,
  name text not null,
  contact text not null,
  interest text,
  notes text,
  status text default 'new' not null check (status in ('new', 'contacted', 'converted')),
  created_at timestamptz default now() not null
);

-- Enable RLS
alter table public.knowledge_items enable row level security;
alter table public.bot_settings enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.leads enable row level security;

-- Drop old policies if they exist to prevent errors
drop policy if exists "Anon can read active items" on public.knowledge_items;
drop policy if exists "Anon can read bot settings" on public.bot_settings;
drop policy if exists "Anon can insert conversations" on public.conversations;
drop policy if exists "Anon can read own conversations" on public.conversations;
drop policy if exists "Anon can insert messages" on public.messages;
drop policy if exists "Anon can read messages in their conversation" on public.messages;
drop policy if exists "Anon can insert leads" on public.leads;

drop policy if exists "Admin has full access on knowledge_items" on public.knowledge_items;
drop policy if exists "Admin has full access on bot_settings" on public.bot_settings;
drop policy if exists "Admin has full access on conversations" on public.conversations;
drop policy if exists "Admin has full access on messages" on public.messages;
drop policy if exists "Admin has full access on leads" on public.leads;

-- Anon Policies (Public Read/Write for chat usage)
create policy "Anon can read active items" on public.knowledge_items
  for select using (is_active = true);

create policy "Anon can read bot settings" on public.bot_settings
  for select using (true);

create policy "Anon can insert conversations" on public.conversations
  for insert with check (true);

create policy "Anon can read own conversations" on public.conversations
  for select using (true);

create policy "Anon can insert messages" on public.messages
  for insert with check (true);

create policy "Anon can read messages in their conversation" on public.messages
  for select using (true);

create policy "Anon can insert leads" on public.leads
  for insert with check (true);

-- Admin Policies (Full CRUD for Authenticated users)
create policy "Admin has full access on knowledge_items" on public.knowledge_items
  for all to authenticated using (true) with check (true);

create policy "Admin has full access on bot_settings" on public.bot_settings
  for all to authenticated using (true) with check (true);

create policy "Admin has full access on conversations" on public.conversations
  for all to authenticated using (true) with check (true);

create policy "Admin has full access on messages" on public.messages
  for all to authenticated using (true) with check (true);

create policy "Admin has full access on leads" on public.leads
  for all to authenticated using (true) with check (true);

-- Seed Initial Bot Settings Row if it does not exist
insert into public.bot_settings (id, bot_name, greeting_message, system_prompt_instructions, primary_color)
values (
  '00000000-0000-0000-0000-000000000000'::uuid,
  'Frovell AI',
  'Hello! Welcome to Frovell. How can I help you grow your business today?',
  'You are Frovell AI, an intelligent, helpful virtual assistant built for Frovell. Frovell is a professional growth services agency in Sri Lanka specializing in Tech Infrastructure (Custom software, web engineering, systems integration), Growth Marketing (SEO, performance ads, content marketing, lead generation), and Finance & Advisory services (CFO support, bookkeeping, strategic finance). Keep communication concise, professional, editorial, yet warm. Make the potential clients feel that Frovell is highly competent and trustworthy. Answer queries strictly based on the knowledge base parameters provided. If buying intent, consultating requests, or portfolio feedback is expressed: politely ask for their full name and contact information (mobile or email) to pass the lead to a human consultant.',
  '#1E7A8A'
)
on conflict (id) do nothing;
