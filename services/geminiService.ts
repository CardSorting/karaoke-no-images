import { GoogleGenAI } from "@google/genai";

const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found");
  }
  return new GoogleGenAI({ apiKey });
};

export const generateLrcFromAudio = async (audioBase64: string, mimeType: string): Promise<string> => {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
            text: "Listen to this audio. Transcribe the lyrics and format them as a standard LRC file. Timestamps must be extremely accurate to the vocals [mm:ss.xx]. Return ONLY the LRC content, no code blocks."
        },
        {
          inlineData: {
            mimeType: mimeType,
            data: audioBase64
          }
        }
      ]
    },
  });

  let text = response.text || "";
  text = text.replace(/```lrc/g, '').replace(/```/g, '').trim();
  return text;
};

export const generateVideoScript = async (lrcContent: string, styleDescription: string): Promise<Array<{time: number, prompt: string}>> => {
  const ai = getClient();
  const prompt = `
    You are a creative director for a music video.
    Here is the LRC file for a song:
    ${lrcContent}

    VISUAL STYLE REQURIEMENT:
    ${styleDescription}

    Task:
    Create a sequence of visual image prompts that synchronize with these lyrics.
    You do not need a prompt for every single line, but you should have a new prompt roughly every 10-20 seconds or when the mood/theme changes significantly.
    Every prompt MUST strictly adhere to the VISUAL STYLE defined above.
    
    Output Format:
    Return a JSON array of objects. Each object must have:
    - "time": number (the start time in seconds for this visual. Start at 0 for the intro.)
    - "prompt": string (A highly detailed, artistic image generation prompt describing the scene, lighting, and specific elements. Do not include the lyric text in the prompt. Ensure the style keywords are woven into the prompt.)

    Ensure the timestamps roughly align with the provided lyrics timeline.
    RETURN JSON ONLY.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: { parts: [{ text: prompt }] },
    config: {
      responseMimeType: 'application/json'
    }
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (e) {
    console.error("Failed to parse script JSON", e);
    return [];
  }
};