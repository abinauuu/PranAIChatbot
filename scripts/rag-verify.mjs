#!/usr/bin/env node
/**
 * Quick RAG / AI env check for go-live scripts.
 * Vector index population remains an operational step (ingest scripts).
 */
import 'dotenv/config';

const out = {
  MISTRAL_API_KEY: Boolean(process.env.MISTRAL_API_KEY?.trim()),
  PINECONE_API_KEY: Boolean(process.env.PINECONE_API_KEY?.trim()),
  PINECONE_INDEX_NAME: process.env.PINECONE_INDEX_NAME || 'patient-chatbot',
  NEO4J_URI: Boolean(process.env.NEO4J_URI?.trim()),
  localKnowledgeFallback: true,
  note: 'Chat and /api/diagnose always merge keyword matches from scripts/knowledge_base.json when query is non-empty.',
};

console.log(JSON.stringify(out, null, 2));
process.exit(0);
