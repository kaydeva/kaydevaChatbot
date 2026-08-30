-- RUN THIS IN SUPABASE SQL EDITOR
-- https://supabase.com/dashboard/project/eqizxrhutpkcizopbvrr/sql

-- Add analytics columns to messages table
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS lang TEXT DEFAULT 'en';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS emotion TEXT DEFAULT 'neutral';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS emotion_intensity REAL DEFAULT 0;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS intent TEXT DEFAULT 'question';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS kb_score REAL DEFAULT 0;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS escalated BOOLEAN DEFAULT FALSE;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS channel TEXT DEFAULT 'web';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS dialect TEXT;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS arabizi BOOLEAN DEFAULT FALSE;

-- Add indexes for analytics queries
CREATE INDEX IF NOT EXISTS idx_messages_lang ON public.messages(lang);
CREATE INDEX IF NOT EXISTS idx_messages_emotion ON public.messages(emotion);
CREATE INDEX IF NOT EXISTS idx_messages_intent ON public.messages(intent);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at);
CREATE INDEX IF NOT EXISTS idx_conversations_language ON public.conversations(language);
CREATE INDEX IF NOT EXISTS idx_conversations_main_intent ON public.conversations(main_intent);
CREATE INDEX IF NOT EXISTS idx_conversations_created_at ON public.conversations(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_service ON public.orders(service);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at);
CREATE INDEX IF NOT EXISTS idx_escalations_created_at ON public.escalations(created_at);
CREATE INDEX IF NOT EXISTS idx_ratings_stars ON public.ratings(stars);
