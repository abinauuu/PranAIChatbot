import { Pinecone } from '@pinecone-database/pinecone';
import { Mistral } from '@mistralai/mistralai';
import PDFParser from "pdf2json";
import fs from 'fs';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const INDEX_NAME = process.env.PINECONE_INDEX_NAME || 'patient-chatbot';
const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
const mistral = new Mistral({ apiKey: process.env.MISTRAL_API_KEY });

const PDF_DIR = './data/documents';

async function parsePDF(filePath) {
    return new Promise((resolve, reject) => {
        const pdfParser = new PDFParser(null, 1);
        pdfParser.on("pdfParser_dataError", errData => reject(errData.parserError));
        pdfParser.on("pdfParser_dataReady", pdfData => {
            resolve(pdfParser.getRawTextContent());
        });
        pdfParser.loadPDF(filePath);
    });
}

async function ingestPDFs() {
    console.log('🚀 Starting Vector Ingestion from PDFs (using pdf2json)...');

    try {
        const files = fs.readdirSync(PDF_DIR).filter(f => f.toLowerCase().endsWith('.pdf'));
        console.log(`📑 Found ${files.length} PDFs.`);

        const index = pc.index(INDEX_NAME);

        for (const file of files) {
            console.log(`📖 Parsing: ${file}`);
            const text = await parsePDF(path.join(PDF_DIR, file));

            // Chunk the PDF text into smaller pieces
            const chunks = text.match(/[\s\S]{1,2000}/g) || [];
            console.log(`   - Split into ${chunks.length} chunks.`);

            const BATCH_SIZE = 5;
            for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
                const batch = chunks.slice(i, i + BATCH_SIZE);

                let success = false;
                let retries = 3;
                while (!success && retries > 0) {
                    try {
                        const embeddingResponse = await mistral.embeddings.create({
                            model: "mistral-embed",
                            inputs: batch
                        });

                        const vectors = batch.map((chunk, idx) => ({
                            id: `pdf-${file}-${i + idx}`,
                            values: embeddingResponse.data[idx].embedding,
                            metadata: {
                                text: chunk,
                                type: 'medical-reference',
                                source: file
                            }
                        }));

                        await index.upsert(vectors);
                        success = true;
                    } catch (e) {
                        console.warn(`      ⚠️ Batch failed, retrying... (${retries} left)`);
                        retries--;
                        await new Promise(resolve => setTimeout(resolve, 3000));
                    }
                }

                await new Promise(resolve => setTimeout(resolve, 1000)); // Delay between batches
            }
            console.log(`✅ Finished: ${file}`);
        }

        console.log('🎉 PDF ingestion complete!');
    } catch (error) {
        console.error('❌ PDF Ingestion failed:', error);
    }
}

ingestPDFs();
