import { Pinecone } from '@pinecone-database/pinecone';
import { Mistral } from '@mistralai/mistralai';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const INDEX_NAME = process.env.PINECONE_INDEX_NAME || 'patient-chatbot';
const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
const mistral = new Mistral({ apiKey: process.env.MISTRAL_API_KEY });

const CASE_FILE = './data/documents/synthetic_medical_db.txt';

async function ingestCases() {
    console.log('🚀 Starting Vector Ingestion from Cases...');

    try {
        const data = fs.readFileSync(CASE_FILE, 'utf-8');
        const records = data.split('--------------------------------------------------')
            .map(r => r.trim())
            .filter(r => r.length > 50); // Filter out empty or tiny fragments

        console.log(`📑 Loaded ${records.length} case records.`);

        const index = pc.index(INDEX_NAME);
        const BATCH_SIZE = 20;
        const START_BATCH = Math.max(0, parseInt(process.env.INGEST_START_BATCH || '0', 10));

        for (let i = START_BATCH * BATCH_SIZE; i < records.length; i += BATCH_SIZE) {
            const batch = records.slice(i, i + BATCH_SIZE);

            let success = false;
            let retries = 3;
            while (!success && retries > 0) {
                try {
                    // 1. Generate Embeddings
                    const embeddingResponse = await mistral.embeddings.create({
                        model: "mistral-embed",
                        inputs: batch
                    });

                    // 2. Prepare Vectors for Pinecone
                    const vectors = batch.map((text, idx) => ({
                        id: `case-${i + idx}`,
                        values: embeddingResponse.data[idx].embedding,
                        metadata: {
                            text: text,
                            type: 'patient-case',
                            source: 'synthetic_medical_db'
                        }
                    }));

                    // 3. Upsert to Pinecone
                    await index.upsert(vectors);
                    success = true;
                } catch (e) {
                    console.warn(`      ⚠️ Batch ${Math.floor(i / BATCH_SIZE) + 1} failed, retrying... (${retries} left)`);
                    retries--;
                    await new Promise(resolve => setTimeout(resolve, 5000));
                }
            }

            console.log(`✅ Processed batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(records.length / BATCH_SIZE)}`);
            await new Promise(resolve => setTimeout(resolve, 500)); // Small delay between batches
        }

        console.log('🎉 Vector ingestion complete!');
    } catch (error) {
        console.error('❌ Ingestion failed:', error);
    }
}

ingestCases();
