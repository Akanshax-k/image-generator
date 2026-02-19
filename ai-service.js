import axios from "axios";
import { logger } from "../config/logger.js";
import {
  ComplaintType,
  ComplaintSeverity,
  GovernmentDepartment,
} from "../constants/complaint.constants.js";

// Determine primary AI provider
const SARVAM_API_KEY = process.env.SARVAM_API_KEY;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const PRIMARY_PROVIDER = SARVAM_API_KEY ? "sarvam" : "openrouter";

/**
 * Generate AI prompt
 */
function generateClassificationPrompt(description, imageUrl) {
  const categoryMapping = Object.entries(ComplaintType)
    .map(([key, value]) => `  "${value}" (use: "${key}")`)
    .join("\n");

  const severityMapping = Object.entries(ComplaintSeverity)
    .map(([key, value]) => `  "${value}" (use: "${key}")`)
    .join("\n");

  const departmentMapping = Object.entries(GovernmentDepartment)
    .map(([key, value]) => `  "${value}" (use: "${key}")`)
    .join("\n");

  let prompt = `You are an AI assistant that classifies citizen complaints for government departments in India.

Analyze the following complaint and provide a JSON response with the classification.

Available Categories (use enum key):
${categoryMapping}

Available Severities:
${severityMapping}

Available Departments:
${departmentMapping}
`;

  if (description) {
    prompt += `\nComplaint Description: "${description}"`;
  }

  if (imageUrl) {
    prompt += `\nComplaint Image URL: ${imageUrl}`;
    prompt += `\n(Analyze the image if accessible)`;
  }

  prompt += `

IMPORTANT:
Return ONLY valid JSON in this format:

{
  "category": "ENUM_KEY",
  "severity": "ENUM_KEY",
  "department": "ENUM_KEY"
}

No explanation. No markdown. Only JSON.
`;

  return prompt;
}

/**
 * Main classification function
 */
export async function classifyComplaintWithAI(description, imageUrl) {
  try {
    if (!description && !imageUrl) {
      logger.warn("No input provided");
      return getDefaultClassification();
    }

    let result = null;

    if (PRIMARY_PROVIDER === "sarvam" && SARVAM_API_KEY) {
      logger.info("Trying Sarvam...");
      result = await classifyWithSarvam(description, imageUrl);

      if (isDefaultClassification(result)) {
        result = null;
      }
    }

    if (!result && OPENROUTER_API_KEY) {
      logger.info("Trying OpenRouter...");
      result = await classifyWithOpenRouter(description, imageUrl);
    }

    if (!result && PRIMARY_PROVIDER === "openrouter" && SARVAM_API_KEY) {
      result = await classifyWithSarvam(description, imageUrl);
    }

    return result || getDefaultClassification();
  } catch (error) {
    logger.error("Classification error:", error);
    return getDefaultClassification();
  }
}

/**
 * OpenRouter Classification
 */
async function classifyWithOpenRouter(description, imageUrl) {
  try {
    const prompt = generateClassificationPrompt(description, imageUrl);

    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        model: "deepseek/deepseek-chat",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
      },
      {
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 30000,
      }
    );

    const raw = response.data?.choices?.[0]?.message?.content;
    if (!raw) return null;

    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    let classification = JSON.parse(jsonMatch[0]);

    classification = normalizeClassification(classification);

    if (!isValidClassification(classification)) {
      return null;
    }

    return classification;
  } catch (error) {
    logger.error("OpenRouter error:", error.response?.status);
    return null;
  }
}

/**
 * Sarvam Classification
 */
async function classifyWithSarvam(description, imageUrl) {
  try {
    const prompt = generateClassificationPrompt(description, imageUrl);

    const response = await axios.post(
      "https://api.sarvam.ai/v1/chat/completions",
      {
        model: "sarvam-m",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 500,
      },
      {
        headers: {
          "api-subscription-key": SARVAM_API_KEY,
          "Content-Type": "application/json",
        },
        timeout: 30000,
      }
    );

    const raw = response.data?.choices?.[0]?.message?.content;
    if (!raw) return null;

    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    let classification = JSON.parse(jsonMatch[0]);

    classification = normalizeClassification(classification);

    if (!isValidClassification(classification)) {
      return null;
    }

    return classification;
  } catch (error) {
    logger.error("Sarvam error:", error.response?.status);
    return null;
  }
}

/**
 * Normalize enum keys → enum values
 */
function normalizeClassification(classification) {
  const category =
    ComplaintType[classification.category] ||
    classification.category ||
    ComplaintType.OTHER;

  const severity =
    ComplaintSeverity[classification.severity] ||
    classification.severity ||
    ComplaintSeverity.MEDIUM;

  const department =
    GovernmentDepartment[classification.department] ||
    classification.department ||
    GovernmentDepartment.OTHER;

  return { category, severity, department };
}

/**
 * Default fallback
 */
function getDefaultClassification() {
  return {
    category: ComplaintType.OTHER,
    severity: ComplaintSeverity.MEDIUM,
    department: GovernmentDepartment.OTHER,
  };
}

/**
 * Validation
 */
function isValidClassification(result) {
  return (
    Object.values(ComplaintType).includes(result.category) &&
    Object.values(ComplaintSeverity).includes(result.severity) &&
    Object.values(GovernmentDepartment).includes(result.department)
  );
}

function isDefaultClassification(result) {
  return (
    result.category === ComplaintType.OTHER &&
    result.severity === ComplaintSeverity.MEDIUM &&
    result.department === GovernmentDepartment.OTHER
  );
}
