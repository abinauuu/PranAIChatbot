import neo4j from 'neo4j-driver';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from the root .env file
dotenv.config({ path: path.join(__dirname, '.env') });

const URI = process.env.NEO4J_URI;
const USER = process.env.NEO4J_USERNAME;
const PASSWORD = process.env.NEO4J_PASSWORD;

if (!URI || !USER || !PASSWORD) {
    console.error("❌ Missing Neo4j credentials in .env file.");
    process.exit(1);
}

const driver = neo4j.driver(URI, neo4j.auth.basic(USER, PASSWORD));

// Extensive Initial Hospital Triage Ontology
const medicalData = [
    // Cardiac
    { condition: 'Heart Attack', desc: 'Medical emergency involving lack of blood flow to the heart.', specialist: 'Cardiologist', symptoms: ['chest pain', 'pressure', 'sweating', 'shortness of breath', 'jaw pain', 'left arm pain'] },
    { condition: 'Hypertension', desc: 'Chronically high blood pressure.', specialist: 'Cardiologist', symptoms: ['headache', 'dizziness', 'nosebleeds', 'fatigue'] },
    { condition: 'Angina', desc: 'Reduced blood flow to the heart muscle.', specialist: 'Cardiologist', symptoms: ['chest pain', 'squeeze', 'burning', 'nausea'] },

    // Respiratory
    { condition: 'Asthma', desc: 'Respiratory condition causing airway spasms.', specialist: 'Pulmonologist', symptoms: ['wheezing', 'shortness of breath', 'coughing', 'chest tightness'] },
    { condition: 'Pneumonia', desc: 'Infection that inflames the air sacs in one or both lungs.', specialist: 'Pulmonologist', symptoms: ['fever', 'chills', 'cough', 'phlegm', 'difficulty breathing'] },
    { condition: 'Bronchitis', desc: 'Inflammation of the lining of bronchial tubes.', specialist: 'Pulmonologist', symptoms: ['cough', 'mucus', 'fatigue', 'slight fever', 'chest discomfort'] },

    // Endocrine & Metabolic
    { condition: 'Type 2 Diabetes', desc: 'Chronic condition affecting how your body processes blood sugar.', specialist: 'Endocrinologist', symptoms: ['frequent urination', 'excessive thirst', 'fatigue', 'blurred vision', 'weight loss'] },
    { condition: 'Hypothyroidism', desc: 'Underactive thyroid gland.', specialist: 'Endocrinologist', symptoms: ['fatigue', 'weight gain', 'cold intolerance', 'dry skin', 'constipation'] },

    // Neurological
    { condition: 'Migraine', desc: 'A neurological condition causing severe headaches.', specialist: 'Neurologist', symptoms: ['severe headache', 'throbbing', 'nausea', 'light sensitivity', 'sound sensitivity', 'aura'] },
    { condition: 'Stroke', desc: 'Medical emergency involving interrupted blood supply to the brain.', specialist: 'Neurologist', symptoms: ['face drooping', 'arm weakness', 'speech difficulty', 'confusion', 'numbness'] },

    // Gastroenterology
    { condition: 'Gastroesophageal Reflux Disease (GERD)', desc: 'Stomach acid frequently flows back into the tube connecting your mouth and stomach.', specialist: 'Gastroenterologist', symptoms: ['heartburn', 'chest pain', 'difficulty swallowing', 'regurgitation', 'sour taste'] },
    { condition: 'Irritable Bowel Syndrome (IBS)', desc: 'Common disorder affecting the large intestine.', specialist: 'Gastroenterologist', symptoms: ['cramping', 'abdominal pain', 'bloating', 'gas', 'diarrhea', 'constipation'] },
    { condition: 'Appendicitis', desc: 'Inflammation of the appendix. Emergency condition.', specialist: 'General Surgeon', symptoms: ['sudden pain on the right side of the lower abdomen', 'nausea', 'vomiting', 'loss of appetite', 'fever'] },

    // Orthopedic / Musculoskeletal
    { condition: 'Osteoarthritis', desc: 'Protective cartilage that cushions the ends of the bones wears down over time.', specialist: 'Orthopedist', symptoms: ['joint pain', 'stiffness', 'loss of flexibility', 'grating sensation', 'bone spurs'] },
    { condition: 'Rheumatoid Arthritis', desc: 'Chronic inflammatory disorder affecting many joints, including those in the hands and feet.', specialist: 'Rheumatologist', symptoms: ['tender joints', 'warm joints', 'swollen joints', 'joint stiffness', 'fatigue', 'fever'] },

    // ENT (Ear, Nose, Throat)
    { condition: 'Sinusitis', desc: 'Inflammation of the tissue lining the sinuses.', specialist: 'ENT Specialist', symptoms: ['facial pain', 'nasal discharge', 'congestion', 'loss of smell', 'cough'] },
    { condition: 'Strep Throat', desc: 'Bacterial infection that may make your throat feel sore and scratchy.', specialist: 'ENT Specialist', symptoms: ['throat pain', 'difficulty swallowing', 'red tonsils', 'swollen lymph nodes in neck', 'fever'] },

    // General / Infectious
    { condition: 'Influenza (Flu)', desc: 'Viral infection that attacks your respiratory system.', specialist: 'General Physician', symptoms: ['fever', 'chills', 'muscle aches', 'cough', 'congestion', 'runny nose', 'headache', 'fatigue'] },
    { condition: 'Common Cold', desc: 'Viral infection of your nose and throat.', specialist: 'General Physician', symptoms: ['runny nose', 'sore throat', 'cough', 'congestion', 'slight body aches', 'mild headache', 'sneezing', 'low-grade fever'] },

    // Gynecology
    { condition: 'Endometriosis', desc: 'Disorder in which tissue similar to the tissue that normally lines the inside of your uterus grows outside your uterus.', specialist: 'Gynecologist', symptoms: ['pelvic pain', 'painful periods', 'pain with intercourse', 'pain with bowel movements', 'excessive bleeding'] },
    { condition: 'Polycystic Ovary Syndrome (PCOS)', desc: 'Hormonal disorder causing enlarged ovaries with small cysts on the outer edges.', specialist: 'Endocrinologist', symptoms: ['irregular periods', 'excess androgen', 'polycystic ovaries', 'weight gain', 'acne'] }
];

async function seedDatabase() {
    const session = driver.session();

    try {
        // Wipes the entire Neo4j store. Run AFTER any ingestGraphCSV work only if you intend to replace it.
        console.log("🧹 Clearing existing database...");
        await session.run('MATCH (n) DETACH DELETE n');

        console.log("🌱 Seeding Neo4j Knowledge Graph...");

        for (const data of medicalData) {
            // 1. Create Condition Node
            await session.run(`
        MERGE (c:Condition {name: $condition})
        SET c.description = $desc, c.specialist = $specialist
      `, {
                condition: data.condition,
                desc: data.desc,
                specialist: data.specialist
            });

            // 2. Create Symptom Nodes & Relationships
            for (const symptom of data.symptoms) {
                // Lowercase symptoms to standardize the graph
                const standardSymptom = symptom.toLowerCase().trim();

                await session.run(`
          MERGE (s:Symptom {name: $symptom})
          WITH s
          MATCH (c:Condition {name: $condition})
          MERGE (s)-[:INDICATES]->(c)
        `, {
                    symptom: standardSymptom,
                    condition: data.condition
                });
            }
            console.log(`✅ Loaded Condition: ${data.condition} (${data.symptoms.length} symptoms)`);
        }

        console.log("🎉 Database seeding complete!");

    } catch (error) {
        console.error("❌ Error seeding database:", error);
    } finally {
        await session.close();
        await driver.close();
    }
}

seedDatabase();
