import neo4j from 'neo4j-driver';
import csv from 'csvtojson';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const driver = neo4j.driver(
    process.env.NEO4J_URI,
    neo4j.auth.basic(process.env.NEO4J_USERNAME, process.env.NEO4J_PASSWORD)
);

const CSV_FILE = './data/documents/disease_symptoms.csv';

async function ingestCSV() {
    console.log('🚀 Starting Graph Ingestion from CSV...');
    const session = driver.session();

    try {
        const jsonArray = await csv().fromFile(CSV_FILE);
        console.log(`📑 Loaded ${jsonArray.length} records from CSV.`);

        // Batch processing
        const BATCH_SIZE = 50;
        for (let i = 0; i < jsonArray.length; i += BATCH_SIZE) {
            const batch = jsonArray.slice(i, i + BATCH_SIZE);

            await session.executeWrite(async tx => {
                for (const record of batch) {
                    const disease = record.disease;
                    const symptomsStr = record.symptoms;

                    if (!disease || !symptomsStr) continue;

                    // Split symptoms by comma, but handle potential nested commas if CSV was weirdly quoted
                    // Simple split for now as standard medical CSVs usually use comma delimiters
                    const symptoms = symptomsStr
                        .split(',')
                        .map((s) => s.trim().toLowerCase())
                        .filter((s) => s.length > 0);

                    const query = `
                        MERGE (c:Condition {name: $disease})
                        WITH c
                        UNWIND $symptoms AS symptomName
                        MERGE (s:Symptom {name: symptomName})
                        MERGE (s)-[:INDICATES]->(c)
                    `;

                    await tx.run(query, { disease: disease.trim(), symptoms });
                }
            });
            console.log(`✅ Processed batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(jsonArray.length / BATCH_SIZE)}`);
        }

        console.log('🎉 Graph ingestion complete!');
    } catch (error) {
        console.error('❌ Ingestion failed:', error);
    } finally {
        await session.close();
        await driver.close();
    }
}

ingestCSV();
