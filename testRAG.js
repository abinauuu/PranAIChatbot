import { Pinecone } from '@pinecone-database/pinecone';
import { Mistral } from '@mistralai/mistralai';
import neo4j from 'neo4j-driver';
import dotenv from 'dotenv';

dotenv.config();

const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
const INDEX_NAME = process.env.PINECONE_INDEX_NAME || 'patient-chatbot';
const mistral = new Mistral({ apiKey: process.env.MISTRAL_API_KEY });

const neo4jDriver = neo4j.driver(
    process.env.NEO4J_URI,
    neo4j.auth.basic(process.env.NEO4J_USERNAME, process.env.NEO4J_PASSWORD)
);

async function testRetrieval(queryText) {
    console.log(`\n🔍 TESTING RAG FOR: "${queryText}"`);
    console.log('--------------------------------------------------');

    // 1. Vector Search
    try {
        const embeddingResult = await mistral.embeddings.create({
            model: "mistral-embed",
            inputs: [queryText]
        });
        const embedding = embeddingResult.data[0].embedding;

        const index = pc.index(INDEX_NAME);
        const queryResponse = await index.query({
            vector: embedding,
            topK: 2,
            includeMetadata: true,
        });

        console.log('✅ VECTOR CONTEXT:');
        queryResponse.matches.forEach((match, i) => {
            const text = match.metadata?.text || '';
            console.log(`   [${i + 1}] Source: ${match.metadata?.source || 'n/a'}`);
            console.log(`       Content: ${text ? text.substring(0, 150) + '...' : '(no text)'}`);
        });
    } catch (e) {
        console.error('❌ Vector Search Failed:', e.message);
    }

    // 2. Graph Search
    const session = neo4jDriver.session();
    try {
        const keywords = queryText.toLowerCase().split(/[\s,.]+/).filter(w => w.length > 3);
        const query = `
            UNWIND $keywords AS keyword
            MATCH (s:Symptom)-[:INDICATES]->(c:Condition)
            WHERE toLower(s.name) CONTAINS keyword
            RETURN s.name AS symptom, c.name AS condition, c.specialist AS specialist
            LIMIT 3
        `;
        const result = await session.run(query, { keywords });
        console.log('\n✅ GRAPH CONTEXT:');
        result.records.forEach((record, i) => {
            console.log(`   [${i + 1}] Symptom "${record.get('symptom')}" -> ${record.get('condition')} (Specialist: ${record.get('specialist')})`);
        });
    } catch (e) {
        console.error('❌ Graph Search Failed:', e.message);
    } finally {
        await session.close();
    }
}

async function runTests() {
    await testRetrieval("I have a severe headache and high blood pressure");
    await testRetrieval("chest pain and trouble breathing");
    await testRetrieval("What can you tell me about neurological disorders?");
    await neo4jDriver.close();
}

runTests();
