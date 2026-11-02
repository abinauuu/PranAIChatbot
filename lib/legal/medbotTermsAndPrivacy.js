/**
 * Patient-facing Terms of Service & Privacy Policy copy (medbot).
 * Bump TERMS_VERSION / NEXT_PUBLIC_TERMS_VERSION when you materially change this text.
 */

export const TERMS_SERVICE_NAME = "medbot";

/** @typedef {{ heading: string, paragraphs: string[] }} TermsSection */

/** @returns {TermsSection[]} */
export function getTermsAndPrivacySections() {
    return [
        {
            heading: "1. Agreement",
            paragraphs: [
                `These Terms of Service and Privacy Policy (together, the "Agreement") govern your use of ${TERMS_SERVICE_NAME}, including our website, patient portal, messaging, scheduling, and related services (the "Services"). By creating an account or using the Services, you agree to this Agreement. If you do not agree, do not use the Services.`,
                "We may update this Agreement from time to time. When we do, we will indicate a new terms version in the product and may ask you to accept the update before continued use. Your continued use after notice constitutes acceptance of the revised terms, except where applicable law requires additional steps.",
            ],
        },
        {
            heading: "2. The Services are not emergency care",
            paragraphs: [
                `${TERMS_SERVICE_NAME} provides informational and care-coordination tools. It does not replace a licensed clinician, diagnosis, or treatment. The Services are not for medical emergencies.`,
                "If you believe you or someone else is experiencing an emergency—including but not limited to chest pain, difficulty breathing, sudden weakness, severe bleeding, or thoughts of self-harm—call your local emergency number or go to the nearest emergency department immediately.",
            ],
        },
        {
            heading: "3. Eligibility and your account",
            paragraphs: [
                "You must provide accurate registration information and keep it up to date. You are responsible for maintaining the confidentiality of your credentials and for activity under your account.",
                "If you use the Services on behalf of another person (for example, a child or dependent), you represent that you have the authority to do so and to provide their information as needed for scheduling and care coordination.",
            ],
        },
        {
            heading: "4. Health information and privacy",
            paragraphs: [
                "You may submit or upload health-related information so we can operate scheduling, reminders, integrations you enable (such as hospital or EHR links), and coordination features you request.",
                "We use administrative, technical, and organizational measures designed to protect personal and health information. No method of transmission or storage is completely secure; we cannot guarantee absolute security.",
                "We process information as described here and as needed to provide the Services, comply with law, resolve disputes, and enforce this Agreement. We do not sell your personal health information. We may share information with service providers who assist us under confidentiality and data-protection obligations, and with healthcare providers or facilities you choose to book or connect with, as necessary for those interactions.",
                "Depending on your location, you may have rights to access, correct, or delete certain data, or to restrict certain processing. You can contact us using the details we publish in the product or on our site to exercise applicable rights.",
            ],
        },
        {
            heading: "5. Appointments and third parties",
            paragraphs: [
                "When you book or manage appointments through the Services, your agreement is also with the provider and facility you select, subject to their policies and availability. We are not responsible for the clinical decisions, wait times, or actions of independent providers or hospitals.",
                "Fees, insurance, cancellations, and no-show rules are determined by the provider or facility unless we expressly state otherwise in a specific offer.",
            ],
        },
        {
            heading: "6. Acceptable use",
            paragraphs: [
                "You agree not to misuse the Services, including by attempting to gain unauthorized access, interfering with security or performance, scraping or automating access beyond what we permit, uploading malware, or using the Services for unlawful, harassing, or fraudulent purposes.",
                "We may suspend or terminate access if we reasonably believe you have violated this Agreement or pose a risk to the Services or other users.",
            ],
        },
        {
            heading: "7. Disclaimers and limitation of liability",
            paragraphs: [
                `THE SERVICES ARE PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS OR IMPLIED, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT, TO THE MAXIMUM EXTENT PERMITTED BY LAW.`,
                "To the maximum extent permitted by applicable law, neither we nor our affiliates, licensors, or suppliers will be liable for any indirect, incidental, special, consequential, or punitive damages, or for loss of profits, data, or goodwill, arising from your use of the Services. Our aggregate liability for claims relating to the Services will not exceed the greater of (a) the amount you paid us for the Services in the twelve months before the claim or (b) one hundred U.S. dollars (USD 100), except where law does not allow such limitations.",
            ],
        },
        {
            heading: "8. Contact",
            paragraphs: [
                `For questions about this Agreement or ${TERMS_SERVICE_NAME}, use the contact method shown in the application or on our official website.`,
            ],
        },
    ];
}
