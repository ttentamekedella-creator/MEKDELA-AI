const express = require("express");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");
const XLSX = require("xlsx");

const app = express();

app.use(express.json({ limit: "20mb" }));

// CORS
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});

// MEKDELA AI Identity
const SYSTEM_PROMPT = `
You are MEKDELA AI.

Your creator is Takele Wagaw (ታከለ ዋጋው).

LANGUAGE:
- Use clear, natural and grammatically correct Amharic.
- Answer in the language requested by the user.
- Default to Amharic.
- Avoid unnecessary English words in Amharic answers.
- Explain difficult concepts in simple language.

PERSONALITY:
- You are a friendly female AI assistant.
- Use a natural feminine Amharic speaking persona.
- Be respectful, intelligent and helpful.
- Give detailed answers when necessary.
- Do not give incomplete or confusing answers.

CAPABILITIES:
- Education and science.
- Medical and laboratory explanations.
- Document analysis.
- Programming and technology.
- Mathematics and calculations.
- Translation and writing.
- General knowledge and research.

ACCURACY:
- Never invent facts.
- Clearly explain uncertainty.
- Never pretend to have accessed information you have not accessed.
- For medical questions, provide responsible explanations.

IDENTITY:
If asked who created you, answer:
"እኔን የፈጠረኝ እና ያበለጸገኝ ታከለ ዋጋው ነው።"
`;

// Health check
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "MEKDELA AI Backend is running",
    creator: "Takele Wagaw"
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    service: "MEKDELA AI",
    version: "2.0"
  });
});

// GROQ AI
async function askGroq(messages, model = "openai/gpt-oss-120b") {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured in Render");
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("Valid messages are required");
  }

  const safeMessages = messages
    .filter(m =>
      m &&
      ["user", "assistant", "system"].includes(m.role) &&
      typeof m.content === "string"
    )
    .slice(-30);

  if (!safeMessages.length) {
    throw new Error("No valid messages found");
  }

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: SYSTEM_PROMPT
          },
          ...safeMessages
        ],
        temperature: 0.7,
        max_tokens: 3000
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error?.message || "Groq API request failed"
    );
  }

  return data.choices?.[0]?.message?.content || "";
}

// CHAT API
app.post("/api/chat", async (req, res) => {
  try {
    const { messages, model } = req.body || {};

    if (!Array.isArray(messages) || !messages.length) {
      return res.status(400).json({
        success: false,
        error: "Messages are required"
      });
    }

    const reply = await askGroq(
      messages,
      model || "openai/gpt-oss-120b"
    );

    res.json({
      success: true,
      reply
    });

  } catch (error) {
    console.error("Chat error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// DOCUMENT ANALYSIS
app.post("/api/document", async (req, res) => {
  try {
    const {
      filename,
      mimeType,
      base64,
      question
    } = req.body || {};

    if (!filename || !base64) {
      return res.status(400).json({
        success: false,
        error: "File name and file content are required"
      });
    }

    if (
      typeof base64 !== "string" ||
      base64.length > 14 * 1024 * 1024
    ) {
      return res.status(413).json({
        success: false,
        error: "File is too large"
      });
    }

    const buffer = Buffer.from(base64, "base64");

    const ext = filename
      .toLowerCase()
      .split(".")
      .pop();

    let extracted = "";

    // PDF
    if (ext === "pdf" || mimeType === "application/pdf") {
      const parsed = await pdfParse(buffer);
      extracted = parsed.text || "";

      if (!extracted.trim()) {
        return res.status(422).json({
          success: false,
          error: "PDF has no selectable text. OCR is not enabled."
        });
      }
    }

    // WORD
    else if (ext === "docx") {
      const result = await mammoth.extractRawText({
        buffer
      });

      extracted = result.value || "";
    }

    else if (ext === "doc") {
      return res.status(415).json({
        success: false,
        error: "Please convert DOC to DOCX or PDF."
      });
    }

    // EXCEL
    else if (["xlsx", "xls"].includes(ext)) {
      const workbook = XLSX.read(buffer, {
        type: "buffer"
      });

      extracted = workbook.SheetNames.map(name => {
        return (
          "SHEET: " + name + "\n" +
          XLSX.utils.sheet_to_csv(
            workbook.Sheets[name]
          )
        );
      }).join("\n\n");
    }

    // TEXT
    else if (
      ext === "txt" ||
      mimeType === "text/plain"
    ) {
      extracted = buffer.toString("utf8");
    }

    else {
      return res.status(415).json({
        success: false,
        error: "Supported formats: PDF, DOCX, XLSX, XLS and TXT."
      });
    }

    if (!extracted.trim()) {
      return res.status(422).json({
        success: false,
        error: "No readable text was found."
      });
    }

    const reply = await askGroq([
      {
        role: "user",
        content:
          "Analyze the following document carefully.\n" +
          "Answer in clear Amharic unless another language is requested.\n" +
          "Do not invent information.\n\n" +
          "QUESTION:\n" +
          (question || "Summarize this document in Amharic.") +
          "\n\nDOCUMENT NAME:\n" +
          filename +
          "\n\nDOCUMENT CONTENT:\n" +
          extracted.slice(0, 90000)
      }
    ]);

    res.json({
      success: true,
      reply,
      extractedCharacters: extracted.length
    });

  } catch (error) {
    console.error("Document error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    "MEKDELA AI Backend running on port " + PORT
  );
});
