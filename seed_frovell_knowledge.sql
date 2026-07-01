-- Seeding script for Frovell Knowledge Base Items
-- You can run this in the Supabase SQL editor to seed the database

INSERT INTO public.knowledge_items (category, title, content, price, display_order, is_active)
VALUES
-- Services
('service', 'Tech Solutions & Website Development', 'Websites, e-commerce, custom software, system integrations, and IT tools built and maintained for Sri Lankan businesses. No jargon. Covers full-stack development, mobile-first design, SEO structure, databases, and third-party API hookups.', 'Starting LKR 30,000', 1, true),
('service', 'Digital Marketing & Lead Generation', 'From Facebook, Instagram, and LinkedIn social media campaigns to Google ads, SEO audits, content creation, and copywriting. We run it month-to-month to bring you real inquiries.', 'Starting LKR 40,000', 2, true),
-- ('service', 'Financial Support & Bookkeeping', 'Clean books, monthly cash flow planning, taxation reporting, profit analysis, and business advisory, enabling owners to make data-driven growth choices.', 'Starting LKR 30,000', 3, true),

-- FAQs
('faq', 'What is Frovell?', 'Frovell (Pvt) Ltd is a Kurunegala-based business growth partner offering Tech Solutions and Digital Marketing under one roof for SMEs in Sri Lanka. Tagline: Built for Business. Designed for Growth.', NULL, 1, true),
('faq', 'Where is Frovell located?', 'Our HQ is located in Kurunegala, Sri Lanka, and we support clients island-wide with online consultations and on-site visits.', NULL, 2, true),
('faq', 'Are there long contract locks?', 'No. We start month-to-month. We earn your continued business by delivering measurable results every single month, not by locking you into contracts.', NULL, 3, true),

-- Processes
('process', 'Step 1: Consult (Free)', 'A free 30-minute call to learn about your business bottlenecks, growth goals, and biggest challenge. No obligation, just a helpful chat.', 'Free', 1, true),
('process', 'Step 2: Scope Proposal', 'We map out a precise action plan detailing what your business needs across tech, marketing, and what to omit. Delivered within 24 hours of consulting.', 'Free', 2, true),
('process', 'Step 3: Build & Launch', 'We set up assets, design code, or take over accounts depending on what is scoped. Most campaigns and assets have their initial build completed and launched in 2 to 7 days.', NULL, 3, true),
('process', 'Step 4: Scale & Report', 'Monthly optimization loops where we track results, report detailed metrics, and plan next improvements. You run the logistics, we handle growth engineering.', 'Ongoing', 4, true),

-- Contacts
('contact', 'Kurunegala Headquarters Address & Email', 'Address: Kurunegala HQ, Sri Lanka. General contact email: hello@frovell.lk. Website: https://frovell.lk.', NULL, 1, true),
('contact', 'WhatsApp Channel Business Line', 'Direct WhatsApp line: +94 76 925 9694. Tap are and send hi to begin instant inquiry.', '+94 76 925 9694', 2, true),

-- Policies
('policy', 'Month-to-month cancelation', 'Clients can pause or terminate retainer contracts at any point with 14 days notice. Unused fractions of pre-paid months are refunded.', NULL, 1, true);

-- Verify entry counts:
-- SELECT category, count(*) FROM public.knowledge_items GROUP BY category;
