import Groq from "groq-sdk";
import { NextRequest } from "next/server";

const client = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

export async function POST(req: NextRequest) {
  const { messages, systemPrompt, temperature = 0.7 } = await req.json();

  if (!messages || !Array.isArray(messages)) {
    return Response.json({ error: "Messages are required" }, { status: 400 });
  }

  // Clamp temperature between 0 and 2
  const clampedTemp = Math.max(0, Math.min(2, temperature));

  // Groq uses the same message format as OpenAI: system, user, assistant
  const response = await client.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    max_tokens: 1024,
    temperature: clampedTemp,
    messages: [
      { role: "system", content: systemPrompt || "You are a helpful assistant." },
      ...messages,
    ],
  });

  const reply = response.choices[0]?.message?.content || "";
  const usage = response.usage;

  return Response.json({
    reply,
    usage: {
      inputTokens: usage?.prompt_tokens || 0,
      outputTokens: usage?.completion_tokens || 0,
    },
  });
}
