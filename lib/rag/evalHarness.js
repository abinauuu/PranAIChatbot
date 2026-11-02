/**
 * Lightweight hook for RAG regression / safety checks. Extend with golden questions + expected citations.
 */
export function runRagEvalStub() {
  return {
    ranAt: new Date().toISOString(),
    cases: [],
    note: 'Add golden-set JSON and automated assertions when Pinecone/Neo4j fixtures are available.',
  };
}
