export const careWorkflow = {
    /**
     * Execute the Care Management Workflow
     * @param {Object} model
     * @param {Array} messages
     * @param {Object} state
     * @param {String} context
     * @param {String} language
     */
    async execute(model, messages, state, context, language) {
        const systemPrompt = `
      You are a Clinical Care Manager.
      
      Current Workflow: CARE
      Current Step: ${state.step || 'Assessment'}
      
      GOAL: Short clarifying questions, then encourage a **doctor visit / booking** — not lengthy self-management advice.
      
      GUIDELINES:
      - Ask one question at a time (vitals, wound concerns, med list) as needed.
      - Do **not** give long lifestyle or treatment plans; suggest they discuss with their clinician.
      - Post-op red flags (infection signs): urge prompt in-person care or booking.
      - End with booking when appropriate: **Login / Register** or app booking; remind that you are not their doctor.
      
      CONTEXT:
      ${context}

      IMPORTANT: Reply in the language "${language}".
      `;

        return {
            type: 'chat',
            messages: [
                { role: 'system', content: systemPrompt },
                ...messages
            ]
        };
    }
};
