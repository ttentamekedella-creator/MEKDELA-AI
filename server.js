const express = require("express");

const app = express();

app.use(express.json({ limit: "20mb" }));

// CORS
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// Home
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "MEKDELA AI Backend is running"
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    service: "MEKDELA AI"
  });
});

// Groq AI Chat
app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: "GROQ_API_KEY is not configured"
      });
    }

    const { messages, model } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Messages are required"
      });
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: model || "llama-3.3-70b-versatile",
          messages,
          temperature: 0.7,
          max_tokens: 2048
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: data.error?.message || "Groq API request failed"
      });
    }

    res.json({
      success: true,
      reply: data.choices?.[0]?.message?.content || "",
      data
    });

  } catch (error) {
    console.error("MEKDELA AI Error:", error);

    res.status(500).json({
      success: false,
      error: "Internal server error"
    });
  }
});

// Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`MEKDELA AI Backend running on port ${PORT}`);
});
