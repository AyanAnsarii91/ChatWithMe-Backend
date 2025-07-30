const axios = require('axios');

// Fallback using axios for backend
async function askGeminiWithAxios(prompt) {
  try {
    const res = await axios.post(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      {
        contents: [
          { parts: [{ text: prompt }] }
        ]
      },
      {
        headers: {
          "Content-Type": "application/json",
          "X-goog-api-key": `${process.env.GEMINI_API_KEY}`
        }
      }
    );
    return res.data.candidates?.[0]?.content?.parts?.[0]?.text || "Sorry, I couldn't generate a response.";
  } catch (error) {
    console.error('Gemini Axios Error:', error);
    return "I'm sorry, I'm having trouble processing your request right now. Please try again later.";
  }
}

module.exports = { askGeminiWithAxios }; 