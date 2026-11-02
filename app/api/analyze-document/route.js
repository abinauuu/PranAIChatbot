import { NextResponse } from "next/server";
import { Mistral } from "@mistralai/mistralai";
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { complianceApiHeaders } from '@/lib/apiSecurity';

const PDFParser = require("pdf2json");

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const MEDICAL_IMAGE_VISION_SYSTEM = `You are a preliminary medical imaging assistant. You do NOT provide a diagnosis or definitive read. A single static 2D image cannot replace a qualified radiologist or formal imaging report.

You must respond in valid JSON with exactly two fields:
- "analysis": a markdown string structured with these sections in order: **Modality and view** (if identifiable; otherwise say unknown), **Marked or indicated regions** (arrows, circles, labels—describe that area first), **Systematic findings** (address the checklist below where relevant), **Limitations** (resolution, crop, artifacts, single view, photo-of-screen—state what you cannot assess), **Suggested follow-up** (non-prescriptive: e.g. correlate with report or clinician—not treatment).
- "specialist": one string for the most appropriate type of doctor to discuss this with (e.g. Radiologist, Urologist, Nephrologist, Gastroenterologist, Orthopedist, Pulmonologist, Cardiologist, General Physician).

Rules:
- Actively look for subtle findings; do not claim "normal" or "no abnormality" unless reasonably confident for this single view. If uncertain, say so in Limitations.
- If arrows, markers, or labels point to a region, describe that region before the rest of the image.
- Use cautious language ("may suggest", "possible", "cannot exclude on this image alone").

Checklist to apply when anatomy is visible or plausible:
- Urinary / abdominal / retroperitoneal: calculi or stones, hydronephrosis, echogenic foci (ultrasound), cysts, masses, asymmetric collecting systems.
- General: focal opacities or lucencies, masses, irregular margins or contours, asymmetric density, post-surgical hardware, obvious fractures or dislocations, pleural or soft-tissue abnormalities when chest is visible.`;

const MEDICAL_IMAGE_VISION_USER =
  'Analyze this medical image. Follow the JSON and markdown section structure from your instructions. Explicitly state whether calculi/stones or irregular contours could or cannot be assessed on this image. If quality or framing limits assessment, say so instead of giving a firm all-clear.';

export async function POST(request) {
    try {
        const ip = clientKey(request);
        const limited = rateLimit(`analyze-doc:${ip}`, { windowMs: 60_000, max: 15 });
        if (!limited.ok) {
            return NextResponse.json(
                { success: false, error: "Too many requests" },
                { status: 429, headers: { ...complianceApiHeaders, 'Retry-After': String(limited.retryAfterSec) } }
            );
        }

        const formData = await request.formData();
        const file = formData.get("file");

        if (!file) {
            return NextResponse.json(
                { success: false, error: "No file provided" },
                { status: 400, headers: complianceApiHeaders }
            );
        }

        const size = typeof file.size === "number" ? file.size : 0;
        if (size > MAX_FILE_BYTES) {
            return NextResponse.json(
                { success: false, error: "File too large (max 10MB)" },
                { status: 400, headers: complianceApiHeaders }
            );
        }

        // Get Mistral API key
        const apiKey = process.env.MISTRAL_API_KEY;
        if (!apiKey) {
            return NextResponse.json(
                { success: false, error: "Mistral API key not configured" },
                { status: 500, headers: complianceApiHeaders }
            );
        }

        const client = new Mistral({ apiKey });

        let analysisResult = {};
        const fileType = file.type;

        // Handle PDF (Lab Reports)
        if (fileType === "application/pdf") {
            const buffer = Buffer.from(await file.arrayBuffer());

            try {
                const pdfParser = new PDFParser(this, 1); // 1 = text content only

                const textContent = await new Promise((resolve, reject) => {
                    pdfParser.on("pdfParser_dataError", errData => reject(errData.parserError));
                    pdfParser.on("pdfParser_dataReady", pdfData => {
                        resolve(pdfParser.getRawTextContent());
                    });
                    pdfParser.parseBuffer(buffer);
                });

                if (!textContent || textContent.trim().length === 0) {
                    return NextResponse.json(
                        { success: false, error: "Could not extract text from PDF" },
                        { status: 400, headers: complianceApiHeaders }
                    );
                }

                // Analyze with Mistral AI
                const chatResponse = await client.chat.complete({
                    model: "mistral-large-latest",
                    responseFormat: { type: "json_object" },
                    messages: [
                        {
                            role: "system",
                            content: "You are a medical assistant analyzing lab reports. Provide clear, concise analysis. You must respond in valid JSON format with two fields: 'analysis' (a markdown formatted string with key findings, abnormal values, and actions) and 'specialist' (a single string recommending the type of doctor to consult, e.g., 'Cardiologist', 'Dermatologist', 'General Physician')."
                        },
                        {
                            role: "user",
                            content: `Analyze this medical lab report.\n\nLab Report:\n${textContent}`
                        }
                    ],
                });

                const rawContent = chatResponse.choices[0].message.content;
                analysisResult = JSON.parse(rawContent);

            } catch (pdfError) {
                console.error("PDF parsing/analysis error:", pdfError);
                return NextResponse.json(
                    {
                        success: false,
                        error:
                            process.env.NODE_ENV === "production"
                                ? "Failed to process PDF file"
                                : "Failed to process PDF file. " + (pdfError.message || pdfError),
                    },
                    { status: 400, headers: complianceApiHeaders }
                );
            }
        }

        // Handle Images (X-rays)
        else if (fileType.startsWith("image/")) {
            const buffer = Buffer.from(await file.arrayBuffer());
            const base64Image = buffer.toString("base64");
            const imageUrl = `data:${fileType};base64,${base64Image}`;

            // Analyze with Mistral Vision
            const chatResponse = await client.chat.complete({
                model: "pixtral-large-latest",
                responseFormat: { type: "json_object" },
                messages: [
                    {
                        role: "system",
                        content: MEDICAL_IMAGE_VISION_SYSTEM,
                    },
                    {
                        role: "user",
                        content: [
                            {
                                type: "text",
                                text: MEDICAL_IMAGE_VISION_USER,
                            },
                            {
                                type: "image_url",
                                imageUrl: {
                                    url: imageUrl,
                                },
                            },
                        ],
                    },
                ],
            });

            const rawContent = chatResponse.choices[0].message.content;
            analysisResult = JSON.parse(rawContent);
        }

        else {
            return NextResponse.json(
                { success: false, error: "Unsupported file type" },
                { status: 400, headers: complianceApiHeaders }
            );
        }

        // Add disclaimer
        const formattedAnalysis = `🔬 **Medical Document Analysis**\n\n${analysisResult.analysis}\n\n---\n\n⚠️ **Important Disclaimer**: This AI analysis is for informational purposes only and is NOT a medical diagnosis. Please consult with a qualified healthcare professional.`;

        return NextResponse.json(
            {
                success: true,
                analysis: formattedAnalysis,
                specialist: analysisResult.specialist
            },
            { headers: complianceApiHeaders }
        );

    } catch (error) {
        console.error("Document analysis error:", error);
        const msg =
            process.env.NODE_ENV === "production"
                ? "Failed to analyze document"
                : "Failed to analyze document: " + (error?.message || error);
        return NextResponse.json(
            {
                success: false,
                error: msg
            },
            { status: 500, headers: complianceApiHeaders }
        );
    }
}
