export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "POST method only"
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API Key is missing on backend."
      });
    }

    const { message, mode, history } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "ጥያቄ አስገባ።"
      });
    }

    const contents = (Array.isArray(history) ? history : [])
      .slice(-12)
      .filter(m =>
        (m.role === "user" || m.role === "assistant") &&
        typeof m.text === "string" &&
        m.text.trim()
      )
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }]
      }));

    const systemInstruction =
      "You are Mekdela AI, a helpful bilingual Amharic and English assistant. " +
      "Your creator is Takele Wagaw. Answer accurately and clearly. " +
      "Selected mode: " + (mode || "ሁሉም") + ".";

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API error"
      });
    }

    const reply =
      data.candidates?.[0]?.content?.parts
        ?.map(p => p.text || "")
        .join("");

    if (!reply) {
      return res.status(502).json({
        error: "Gemini ምላሽ አልሰጠም።"
      });
    }

    return res.status(200).json({ reply });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Backend error"
    });
  }
}
