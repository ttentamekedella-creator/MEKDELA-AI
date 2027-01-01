const express = require("express");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");
const XLSX = require("xlsx");

const app = express();

app.use(express.json({ limit: "20mb" }));

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/", (req, res) => {
  res.json({ success: true, message: "MEKDELA AI Backend is running" });
});

app.get("/health", (req, res) => {
  res.json({ status: "OK", service: "MEKDELA AI" });
});

async function askGroq(messages, model = "openai/gpt-oss-120b") {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured in Render");
  }

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        max_tokens: 3000
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Groq API request failed");
  }

  return data.choices?.[0]?.message?.content || "";
}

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

    res.json({ success: true, reply });

  } catch (error) {
    console.error("Chat error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post("/api/document", async (req, res) => {
  try {
    const { filename, mimeType, base64, question } = req.body || {};

    if (!filename || !base64) {
      return res.status(400).json({
        success: false,
        error: "File name and file content are required"
      });
    }

    if (base64.length > 14 * 1024 * 1024) {
      return res.status(413).json({
        success: false,
        error: "File is too large. Choose a smaller file."
      });
    }

    const buffer = Buffer.from(base64, "base64");
    const ext = filename.toLowerCase().split(".").pop();

    let extracted = "";

    if (ext === "pdf" || mimeType === "application/pdf") {
      const parsed = await pdfParse(buffer);
      extracted = parsed.text || "";

      if (!extracted.trim()) {
        return res.status(422).json({
          success: false,
          error: "This PDF has no selectable text. Scanned PDF OCR is not enabled."
        });
      }

    } else if (ext === "docx") {
      const result = await mammoth.extractRawText({ buffer });
      extracted = result.value || "";

    } else if (ext === "doc") {
      return res.status(415).json({
        success: false,
        error: "Please save old DOC files as DOCX or PDF."
      });

    } else if (["xlsx", "xls"].includes(ext)) {
      const workbook = XLSX.read(buffer, { type: "buffer" });

      extracted = workbook.SheetNames.map(name => {
        return "SHEET: " + name + "\n" +
          XLSX.utils.sheet_to_csv(workbook.Sheets[name]);
      }).join("\n\n");

    } else if (ext === "txt" || mimeType === "text/plain") {
      extracted = buffer.toString("utf8");

    } else {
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
        role: "system",
        content:
          "You are MEKDELA AI. Analyze documents carefully. " +
          "Answer in the language requested. Never invent facts."
      },
      {
        role: "user",
        content:
          (question || "Summarize this document in Amharic.") +
          "\n\nDOCUMENT: " + filename +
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

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log("MEKDELA AI Backend running on port " + PORT);
});
