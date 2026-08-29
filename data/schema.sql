-- Supabase PostgreSQL + pgvector Schema for Kaydeva AI Chatbot

-- Enable vector extension for RAG embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- Sessions Table
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  channel TEXT DEFAULT 'web',
  lang TEXT DEFAULT 'auto',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  message_count INTEGER DEFAULT 0
);

-- Messages Table
CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  lang TEXT,
  emotion TEXT,
  intent TEXT,
  kb_score REAL DEFAULT 0,
  escalated INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Orders Table
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT NOT NULL,
  service_title TEXT,
  description TEXT,
  budget TEXT,
  deadline TEXT,
  contact TEXT,
  lang TEXT,
  channel TEXT,
  status TEXT DEFAULT 'new',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Escalations Table (Out of KB Questions & Analysis)
CREATE TABLE IF NOT EXISTS escalations (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT NOT NULL,
  question TEXT NOT NULL,
  preliminary_answer TEXT,
  category TEXT,
  lang TEXT,
  channel TEXT,
  status TEXT DEFAULT 'open',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ratings Table
CREATE TABLE IF NOT EXISTS ratings (
  id BIGSERIAL PRIMARY KEY,
  session_id TEXT UNIQUE NOT NULL,
  stars INTEGER CHECK (stars >= 1 AND stars <= 5),
  comment TEXT,
  points INTEGER DEFAULT 0,
  badge TEXT DEFAULT '',
  lang TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Knowledge Base Vector Embeddings Table for RAG
CREATE TABLE IF NOT EXISTS kb_embeddings (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  tags TEXT[],
  content TEXT NOT NULL,
  embedding vector(1536), -- OpenAI text-embedding-3-small dimension
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vector Similarity Match Function for Supabase RAG
CREATE OR REPLACE FUNCTION match_kb_entries(
  query_embedding vector(1536),
  match_threshold float,
  match_count int
)
RETURNS TABLE (
  id text,
  topic text,
  content text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    kb_embeddings.id,
    kb_embeddings.topic,
    kb_embeddings.content,
    1 - (kb_embeddings.embedding <=> query_embedding) AS similarity
  FROM kb_embeddings
  WHERE 1 - (kb_embeddings.embedding <=> query_embedding) > match_threshold
  ORDER BY similarity DESC
  LIMIT match_count;
END;
$$;
