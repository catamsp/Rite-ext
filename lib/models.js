const MODEL_CATEGORIES = {
  TEXT: "text",
  IMAGE: "image",
  VIDEO: "video",
  CODING: "coding",
  DEEP_RESEARCH: "deep-research"
};

const NAME_PATTERNS = {
  image: ["imagen", "-image", "-vision", "vision-", "-replicate-"],
  video: ["veo", "-video", "video-"],
  coding: ["-coder", "-code", "deepseek", "-70b", "-70b-instruct", "mixtral"],
  deepResearch: ["deep-research", "-research", "-reasoning", "-thinking"]
};

function formatTokenLimit(limit) {
  if (!limit) return "";
  if (limit >= 1000000) return (limit / 1000000).toFixed(0).replace(/\.0$/, "") + "M";
  if (limit >= 1000) return (limit / 1000).toFixed(0).replace(/\.0$/, "") + "K";
  return String(limit);
}

function getRelevantModels(category, models) {
  const relevant = new Set();

  for (const m of models) {
    const id = m.id.toLowerCase();
    const patterns = NAME_PATTERNS[category] || [];

    if (category === MODEL_CATEGORIES.TEXT) {
      relevant.add(m.id);
      continue;
    }

    for (const pat of patterns) {
      if (id.includes(pat)) {
        relevant.add(m.id);
        break;
      }
    }

    if (m.thinking && (category === MODEL_CATEGORIES.CODING || category === MODEL_CATEGORIES.DEEP_RESEARCH)) {
      relevant.add(m.id);
    }
  }

  return relevant;
}

function getModelRecommendations(category, models) {
  const ids = models.map(m => m.id.toLowerCase());
  const recommendations = [];

  if (category === MODEL_CATEGORIES.TEXT) {
    if (ids.includes("gemini-2.5-pro")) recommendations.push("gemini-2.5-pro");
    else if (ids.includes("gemini-3-pro-preview")) recommendations.push("gemini-3-pro-preview");
    if (ids.includes("gemini-2.5-flash")) recommendations.push("gemini-2.5-flash");
    if (ids.includes("llama-3.3-70b-versatile")) recommendations.push("llama-3.3-70b-versatile");
  } else if (category === MODEL_CATEGORIES.IMAGE) {
    if (ids.includes("imagen-4.0-ultra-generate-001")) recommendations.push("imagen-4.0-ultra-generate-001");
    else if (ids.includes("imagen-4.0-generate-001")) recommendations.push("imagen-4.0-generate-001");
    if (ids.includes("llama-3.2-11b-vision-preview")) recommendations.push("llama-3.2-11b-vision-preview");
  } else if (category === MODEL_CATEGORIES.VIDEO) {
    if (ids.includes("veo-3.1-generate-preview")) recommendations.push("veo-3.1-generate-preview");
    else if (ids.includes("veo-3.0-generate-001")) recommendations.push("veo-3.0-generate-001");
  } else if (category === MODEL_CATEGORIES.CODING) {
    if (ids.includes("gemini-2.5-pro")) recommendations.push("gemini-2.5-pro");
    else if (ids.includes("gemini-3-pro-preview")) recommendations.push("gemini-3-pro-preview");
    if (ids.includes("deepseek-coder-6.7b-instruct")) recommendations.push("deepseek-coder-6.7b-instruct");
    if (ids.includes("deepseek-r1-distill-llama-70b")) recommendations.push("deepseek-r1-distill-llama-70b");
  } else if (category === MODEL_CATEGORIES.DEEP_RESEARCH) {
    if (ids.includes("deep-research-max-preview-04-2026")) recommendations.push("deep-research-max-preview-04-2026");
    else if (ids.includes("deep-research-preview-04-2026")) recommendations.push("deep-research-preview-04-2026");
    if (ids.includes("deepseek-r1-distill-llama-70b")) recommendations.push("deepseek-r1-distill-llama-70b");
  }

  return recommendations;
}
