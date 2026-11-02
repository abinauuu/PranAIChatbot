/**
 * Pinecone index handle: optional PINECONE_INDEX_HOST skips describeIndex (control-plane) lookup.
 */
const INDEX_NAME = process.env.PINECONE_INDEX_NAME || 'patient-chatbot';
const INDEX_HOST = (process.env.PINECONE_INDEX_HOST || '')
  .trim()
  .replace(/\/$/, '') || undefined;

export function pineconeIndex(pc) {
  if (!pc) return null;
  return INDEX_HOST ? pc.index(INDEX_NAME, INDEX_HOST) : pc.index(INDEX_NAME);
}

export { INDEX_NAME };
