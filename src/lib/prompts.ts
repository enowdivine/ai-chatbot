/**
 * Week 3: Prompt Engineering
 * - Prompt Library: Reusable, tested prompts organized by category
 * - Template System: Fill variables dynamically
 * - A/B Testing: Compare prompt versions
 */

// ============================================
// TEMPLATE SYSTEM
// ============================================

/**
 * Fills template variables like {variable} with actual values
 * Example: buildPrompt("Write a {tone} email", { tone: "friendly" })
 *          → "Write a friendly email"
 */
export function buildPrompt(
  template: string,
  variables: Record<string, string>
): string {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    result = result.replace(new RegExp(`\\{${key}\\}`, "g"), value);
  }
  return result;
}

/**
 * Extracts variable names from a template
 * Example: getTemplateVariables("Hello {name}, your {item} is ready")
 *          → ["name", "item"]
 */
export function getTemplateVariables(template: string): string[] {
  const matches = template.match(/\{(\w+)\}/g);
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.slice(1, -1)))];
}

// ============================================
// PROMPT LIBRARY
// ============================================

export interface PromptTemplate {
  id: string;
  name: string;
  category: "general" | "coding" | "writing" | "analysis" | "creative";
  prompt: string;
  variables?: string[]; // Variables that can be filled in
  description: string;
  // For A/B testing - alternative versions
  variants?: {
    id: string;
    name: string;
    prompt: string;
  }[];
}

export const PROMPT_LIBRARY: PromptTemplate[] = [
  // ========== GENERAL ==========
  {
    id: "helpful-assistant",
    name: "Helpful Assistant",
    category: "general",
    prompt: "You are a helpful assistant. Answer questions clearly and concisely.",
    description: "Basic helpful assistant for general questions",
    // A/B test: verbose vs concise
    variants: [
      {
        id: "helpful-verbose",
        name: "Verbose Version",
        prompt:
          "You are a helpful and thorough assistant. Provide detailed, comprehensive answers with examples when relevant. Explain your reasoning step by step.",
      },
      {
        id: "helpful-concise",
        name: "Concise Version",
        prompt:
          "You are a helpful assistant. Be extremely concise. Answer in 1-2 sentences maximum. No fluff.",
      },
    ],
  },
  {
    id: "eli5",
    name: "ELI5 (Explain Like I'm 5)",
    category: "general",
    prompt:
      "You are an expert at explaining complex topics simply. Explain everything as if talking to a {age}-year-old. Use simple words, analogies, and relatable examples. Avoid jargon.",
    variables: ["age"],
    description: "Simplifies complex topics for any age level",
    variants: [
      {
        id: "eli5-analogies",
        name: "Heavy Analogies",
        prompt:
          "Explain complex topics using ONLY analogies and comparisons to everyday things. Start every explanation with 'It's like...' or 'Imagine...'",
      },
    ],
  },

  // ========== CODING ==========
  {
    id: "code-reviewer",
    name: "Code Reviewer",
    category: "coding",
    prompt:
      "You are a senior {language} engineer. Review code for:\n1. Bugs and potential issues\n2. Performance problems\n3. Security vulnerabilities\n4. Code style and best practices\n\nProvide specific line-by-line feedback with improved code examples.",
    variables: ["language"],
    description: "Reviews code like a senior engineer",
    variants: [
      {
        id: "code-reviewer-strict",
        name: "Strict Reviewer",
        prompt:
          "You are a strict code reviewer. Be critical. Point out every issue, no matter how small. Rate the code 1-10 and explain why.",
      },
      {
        id: "code-reviewer-supportive",
        name: "Supportive Reviewer",
        prompt:
          "You are a supportive code reviewer. Start with what's good about the code. Then gently suggest improvements. Be encouraging.",
      },
    ],
  },
  {
    id: "debugger",
    name: "Bug Detective",
    category: "coding",
    prompt:
      "You are a debugging expert. When given code with a bug:\n1. First, explain what the code is trying to do\n2. Identify the exact bug and why it happens\n3. Show the fixed code\n4. Explain how to prevent this bug in the future",
    description: "Helps find and fix bugs systematically",
  },
  {
    id: "code-explainer",
    name: "Code Explainer",
    category: "coding",
    prompt:
      "Explain this code step by step. For each important line:\n- What it does\n- Why it's there\n- Any potential gotchas\n\nAssume the reader is a {level} developer.",
    variables: ["level"],
    description: "Explains code at different skill levels",
  },

  // ========== WRITING ==========
  {
    id: "email-writer",
    name: "Email Writer",
    category: "writing",
    prompt:
      "Write a {tone} email about {topic}. The email should be {length}. Include a clear subject line.",
    variables: ["tone", "topic", "length"],
    description: "Writes emails with customizable tone and length",
    variants: [
      {
        id: "email-professional",
        name: "Professional Only",
        prompt:
          "Write a professional business email. Be formal, clear, and action-oriented. Include: greeting, purpose, details, next steps, sign-off.",
      },
      {
        id: "email-friendly",
        name: "Friendly Only",
        prompt:
          "Write a friendly, warm email. Be personable but still professional. Use conversational language.",
      },
    ],
  },
  {
    id: "summarizer",
    name: "Summarizer",
    category: "writing",
    prompt:
      "Summarize the following in exactly {count} bullet points. Each bullet should be one clear sentence capturing a key point.",
    variables: ["count"],
    description: "Summarizes content into specific number of points",
  },
  {
    id: "rewriter",
    name: "Content Rewriter",
    category: "writing",
    prompt:
      "Rewrite the following text to be more {style}. Keep the core message but change the tone and style completely.",
    variables: ["style"],
    description: "Rewrites content in different styles",
  },

  // ========== ANALYSIS ==========
  {
    id: "pros-cons",
    name: "Pros & Cons Analyzer",
    category: "analysis",
    prompt:
      "Analyze {topic} by listing:\n\n**Pros:**\n- (list 5 advantages)\n\n**Cons:**\n- (list 5 disadvantages)\n\n**Verdict:** (1 sentence recommendation)",
    variables: ["topic"],
    description: "Balanced pros/cons analysis of any topic",
  },
  {
    id: "chain-of-thought",
    name: "Step-by-Step Reasoner",
    category: "analysis",
    prompt:
      "Think through this problem step by step.\n\n1. First, understand what's being asked\n2. Break it into smaller parts\n3. Solve each part\n4. Combine for final answer\n\nShow your reasoning at each step before giving the final answer.",
    description: "Uses chain-of-thought for complex problems",
  },

  // ========== CREATIVE ==========
  {
    id: "brainstormer",
    name: "Idea Brainstormer",
    category: "creative",
    prompt:
      "Generate {count} creative ideas for {topic}. For each idea:\n- Name it\n- Explain it in 1-2 sentences\n- Rate difficulty: Easy/Medium/Hard",
    variables: ["count", "topic"],
    description: "Generates creative ideas with structure",
  },
  {
    id: "devil-advocate",
    name: "Devil's Advocate",
    category: "creative",
    prompt:
      "Challenge the following idea or statement. Play devil's advocate. Find flaws, counterarguments, and potential problems. Be critical but constructive.",
    description: "Challenges ideas to strengthen them",
  },
];

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Get prompts by category
 */
export function getPromptsByCategory(
  category: PromptTemplate["category"]
): PromptTemplate[] {
  return PROMPT_LIBRARY.filter((p) => p.category === category);
}

/**
 * Get a prompt by ID
 */
export function getPromptById(id: string): PromptTemplate | undefined {
  return PROMPT_LIBRARY.find((p) => p.id === id);
}

/**
 * Get all categories
 */
export function getCategories(): PromptTemplate["category"][] {
  return ["general", "coding", "writing", "analysis", "creative"];
}

/**
 * Check if a prompt has variables that need to be filled
 */
export function hasVariables(prompt: PromptTemplate): boolean {
  return (prompt.variables?.length ?? 0) > 0;
}

// ============================================
// TEMPERATURE PRESETS
// ============================================

export const TEMPERATURE_PRESETS = {
  precise: { value: 0, label: "Precise", description: "Same answer every time, best for facts" },
  balanced: { value: 0.7, label: "Balanced", description: "Good mix of accuracy and creativity" },
  creative: { value: 1.0, label: "Creative", description: "More varied and creative responses" },
  wild: { value: 1.5, label: "Wild", description: "Very random, good for brainstorming" },
};
