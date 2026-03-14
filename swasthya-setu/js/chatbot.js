// =====================================================
// SWASTHYA SETU - Disease Clarification Chatbot
// js/chatbot.js
// =====================================================

'use strict';

document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('chatWidgetBtn');
    const panel = document.getElementById('chatPanel');
    const closeBtn = document.getElementById('chatCloseBtn');
    const input = document.getElementById('chatInput');
    const sendBtn = document.getElementById('chatSendBtn');
    const messagesEl = document.getElementById('chatMessages');

    if (!btn || !panel) return;

    // Open/Close
    btn.addEventListener('click', () => {
        panel.classList.toggle('open');
        if (panel.classList.contains('open')) {
            input.focus();
        }
    });

    closeBtn.addEventListener('click', () => {
        panel.classList.remove('open');
    });

    // Gemini AI Integration
    const GEMINI_API_KEY = "AIzaSyA_0pYj9b3dfWRkS8YdTvIMp0OtXqsxxaI"; // API Key inserted

    const SYSTEM_PROMPT = `You are Swasthya Bot, an AI medical assistant built specifically for rural Primary Health Centers in India. 
Your job is to provide clear, concise, and easy-to-understand advice regarding common diseases (Malaria, Dengue, Cholera, Typhoid, Diabetes, etc.), their symptoms, and basic first-aid protocols.
If a user describes symptoms that sound critical (chest pain, unconsciousness, severe bleeding, breathing difficulty), ALWAYS advise them to use the "Emergency Referral" feature immediately.
Keep your answers brief (under 3 paragraphs). Do not give definitive diagnoses, only guidance and triage advice.`;

    async function fetchGeminiResponse(userText) {
        if (GEMINI_API_KEY === "YOUR_KEY_HERE" || !GEMINI_API_KEY) {
            return "⚠️ <strong>API Key Missing:</strong> Please insert your Gemini API key in `js/chatbot.js` for the AI to work!";
        }

        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    system_instruction: {
                        parts: [{ text: SYSTEM_PROMPT }]
                    },
                    contents: [{
                        role: "user",
                        parts: [{ text: userText }]
                    }]
                })
            });

            if (!response.ok) {
                console.error("Gemini API Error:", await response.text());
                return "I'm having trouble connecting to the medical database right now. Please try again later.";
            }

            const data = await response.json();

            // Extract the markdown response and do a basic HTML conversion
            let text = data.candidates[0].content.parts[0].text;
            text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>'); // Bold
            text = text.replace(/\*(.*?)\*/g, '<em>$1</em>'); // Italics
            text = text.replace(/\n\n/g, '<br><br>'); // Paragraphs
            text = text.replace(/\n/g, '<br>'); // Line breaks

            return text;

        } catch (error) {
            console.error("Gemini Error:", error);
            return "Connection error. Please check your internet connection and try again.";
        }
    }

    // Send Message
    async function sendMessage() {
        const text = input.value.trim();
        if (!text) return;

        // User Message
        addMessage(text, 'user');
        input.value = '';
        input.disabled = true;
        sendBtn.disabled = true;

        // Bot Thinking State
        const typingId = 'typing-' + Date.now();
        const typingDiv = document.createElement('div');
        typingDiv.className = `message message-bot`;
        typingDiv.id = typingId;
        typingDiv.innerHTML = '<em>Thinking...</em>';
        messagesEl.appendChild(typingDiv);
        messagesEl.scrollTop = messagesEl.scrollHeight;

        // Fetch AI Response
        const reply = await fetchGeminiResponse(text);

        // Remove typing indicator and add real message
        const typingIndicator = document.getElementById(typingId);
        if (typingIndicator) typingIndicator.remove();

        addMessage(reply, 'bot');

        input.disabled = false;
        sendBtn.disabled = false;
        input.focus();
    }

    sendBtn.addEventListener('click', sendMessage);
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    function addMessage(text, sender) {
        const div = document.createElement('div');
        div.className = `message message-${sender}`;
        div.innerHTML = text;
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }
});
