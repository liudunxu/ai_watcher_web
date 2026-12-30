// 把新闻标题变成「搜索型短语」：读者真正会搜的实体词，而不是整句标题。
// 纯函数、不联网，便于自检；抽不出可信实体时返回空串，调用方退回「标题即话题」的旧行为。

// 已知 AI 产品/公司。长词排前面，避免 GPT 抢走 ChatGPT、Copilot 抢走 GitHub Copilot。
// 刻意不收 Nova / Phi / Ernie 这类歧义词，避免把无关标题硬绑到一个词上。
const ENTITIES = [
  'Claude Code', 'ChatGPT', 'GitHub Copilot', 'Microsoft Copilot', 'Apple Intelligence', 'Stable Diffusion',
  'Google AI', 'Meta AI', 'Command R', 'Hugging Face', 'Mistral Large',
  'OpenAI', 'Anthropic', 'DeepSeek', 'Midjourney', 'ElevenLabs', 'Perplexity', 'Moonshot',
  'SambaNova', 'Windsurf', 'Hunyuan', 'MiniMax', 'Cohere', 'Alibaba', 'Zhipu', 'Hailuo',
  'Claude', 'Gemini', 'Copilot', 'Llama', 'Mistral', 'Qwen', 'Kimi', 'Grok', 'xAI', 'Nvidia',
  'Sora', 'Runway', 'Cursor', 'Devin', 'Codex', 'Whisper', 'Gemma', 'Doubao', 'GLM',
  'Kling', 'Veo', 'Imagen', 'Baidu', 'Ollama', 'vLLM', 'LangChain', 'Dify', 'Coze', 'Suno', 'ComfyUI', 'GPT',
].sort((a, b) => b.length - a.length)

// 中英文 AI 实体与通用术语：热点标题初筛、搜索联想词过滤共用同一份正则，避免两处标准漂移。
export const AI_RELEVANCE_RE = /\bAI\b|artificial intelligence|\bLLM\b|\bRAG\b|GPT|ChatGPT|Claude|Gemini|DeepSeek|Llama|Copilot|\bagent(s|ic)?\b|chatbot|machine learning|neural|world model|\bGPU(s)?\b|Nvidia|OpenAI|Anthropic|Midjourney|Sora\b|Runway|ElevenLabs|Perplexity|Cursor\b|Windsurf|Qwen|Mistral|Grok\b|xAI\b|Hugging Face|\bollama\b|\bvLLM\b|ComfyUI|Stable Diffusion|Kling|Suno\b|robot|autonomous|self-driving|人工智能|大模型|世界模型|智能体|聊天机器人|机器学习|神经网络|具身智能|机器人|自动驾驶|算力|英伟达|混元|通义|千问|文心|豆包|3D生成/i

// 这些名称单独出现时可能是人物、体育、音乐或其他产品。趋势选题必须有第二个技术上下文，
// 避免 "Sora Ayame 摔跤受伤" 仅因名字命中 OpenAI Sora 就进入 AI 文章队列。
const AMBIGUOUS_AI_RE = /\b(?:Sora|Runway|Cursor|Kling|Suno)\b/i
const AMBIGUOUS_AI_GLOBAL_RE = /\b(?:Sora|Runway|Cursor|Kling|Suno)\b/gi
const AI_PRODUCT_CONTEXT_RE = /text[ -]to[ -](?:video|image|music)|video (?:generation|model)|music generation|image generation|generative (?:AI|video|music)|(?:code|coding) (?:editor|assistant)|\bGen-\d+\b/i

export function isAiRelatedText(value) {
  const text = String(value || '')
  if (!AMBIGUOUS_AI_RE.test(text)) return AI_RELEVANCE_RE.test(text)
  return AI_RELEVANCE_RE.test(text.replace(AMBIGUOUS_AI_GLOBAL_RE, ' ')) || AI_PRODUCT_CONTEXT_RE.test(text)
}

export const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/

export function containsCjk(text) {
  return CJK_RE.test(String(text || ''))
}

const CANONICAL = new Map(ENTITIES.map(name => [name.toLowerCase(), name]))

const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const ENTITY_RE = new RegExp('\\b(?:' + ENTITIES.map(escapeRe).join('|') + ')\\b', 'gi')
// 版本号：1-2 位主版本 + 可选小数（GPT-5.2 / Claude 4.5 / Gemini 3）；4 位年份不算版本号。
const VERSION_RE = /^[-\s]?(?:v?\d{1,2}(?:\.\d+)*|v\d+)(?:[a-z])?\b/i
const FAMILY_RE = /^(?:[\s-](?:pro|max|ultra|mini|turbo|plus|flash|sonnet|opus|haiku|thinking|codex|preview|beta))\b/i
// 没有已知实体时，兜底认「字母+数字」的产品名（HappyOyster1.5 / Seed3D）。
const PRODUCT_RE = /\b[A-Z][A-Za-z]{2,}\d+(?:\.\d+)*\b/

function clamp(phrase) {
  const clean = String(phrase || '').replace(/\s+/g, ' ').trim()
  return clean.length >= 2 && clean.length <= 40 ? clean : ''
}

// 从标题里抽搜索型短语。
// 优先级：带版本号的已知实体 > 已知实体 > 带数字的产品名 > 空串（抽不出就别硬凑）。
export function toSearchPhrase(headline) {
  const text = String(headline || '')
  if (!text) return ''
  let fallback = ''
  for (const match of text.matchAll(ENTITY_RE)) {
    const canonical = CANONICAL.get(match[0].toLowerCase()) || match[0]
    const rest = text.slice(match.index + match[0].length)
    const version = rest.match(VERSION_RE)?.[0] || ''
    const family = version ? rest.slice(version.length).match(FAMILY_RE)?.[0] || '' : ''
    const phrase = clamp(canonical + version + family)
    if (version && phrase) return phrase
    if (!fallback && phrase) fallback = phrase
  }
  if (fallback) return fallback
  return clamp(text.match(PRODUCT_RE)?.[0] || '')
}
