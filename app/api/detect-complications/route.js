import { NextResponse } from "next/server";
import { Mistral } from "@mistralai/mistralai";
import { detectRecoveryComplications } from "@/lib/recovery/complicationSignals";
import { MEDBOT_COMPLICATION_AI_NOTE } from "@/lib/ai/disclaimers";

export async function POST(request) {
    try {
        const { patientContext, observations, dailyCheckIns } = await request.json();

        // Get Mistral API key
        const apiKey = process.env.MISTRAL_API_KEY;
        if (!apiKey) {
            return NextResponse.json(
                { success: false, error: "Mistral API key not configured" },
                { status: 500 }
            );
        }

        const client = new Mistral({ apiKey });

        // Construct the analysis prompt
        const systemPrompt = `You are a post-operative complication detection system. 
Analyze the provided patient context and clinical observations to identify potential risks or complications.
You must respond in valid JSON format with the following structure:
{
  "riskLevel": "Low" | "Medium" | "High",
  "summary": "Short summary of the findings (1-2 sentences)",
  "details": "Markdown formatted list of specific observations or concerns",
  "recommendations": "Markdown formatted list of suggested next steps or interventions",
  "warningSigns": "Markdown formatted list of specific symptoms to watch for"
}
Be precise, clinical, and cautious. If there are signs of infection, thrombosis, or severe pain, escalate the risk level appropriately.`;

        const ruleBasedEvidence = detectRecoveryComplications({
            painLevel: patientContext?.painLevel,
            feverC: patientContext?.feverC,
            notes: typeof observations === 'string' ? observations : '',
        });

        const checkIns =
          Array.isArray(dailyCheckIns) && dailyCheckIns.length
            ? JSON.stringify(dailyCheckIns.slice(0, 14))
            : '[]';

        const userPrompt = `Patient Context:
Surgeries: ${JSON.stringify(patientContext.surgeries)}
Chronic Conditions: ${JSON.stringify(patientContext.chronicConditions)}
Recovery Tasks Completed: ${patientContext.completedTasks}/${patientContext.totalTasks}

Structured daily check-ins (patient-reported, most recent first): ${checkIns}

Rule-based signals (evidence — incorporate in risk if consistent): ${JSON.stringify(ruleBasedEvidence)}

Clinician Observations:
"${observations}"

${MEDBOT_COMPLICATION_AI_NOTE}

Please provide a detailed risk assessment.`;

        const chatResponse = await client.chat.complete({
            model: "mistral-large-latest",
            responseFormat: { type: "json_object" },
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            temperature: 0.2
        });

        const rawContent = chatResponse.choices[0].message.content;
        const analysis = JSON.parse(rawContent);

        return NextResponse.json({
            success: true,
            ruleBasedEvidence,
            ...analysis
        });

    } catch (error) {
        console.error("AI complication detection error:", error);
        return NextResponse.json(
            {
                success: false,
                error: "Failed to analyze complications: " + error.message
            },
            { status: 500 }
        );
    }
}
