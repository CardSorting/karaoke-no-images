import { GoogleGenAI, Type } from "@google/genai";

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

// Fallback if we just have text
export const generateLrcFromText = async (rawText: string, songDuration: number): Promise<string> => {
    const ai = getClient();
    const prompt = `Convert these lyrics to LRC format for a ${Math.floor(songDuration)}s song. Distribute lines evenly. Return ONLY LRC content. Lyrics: ${rawText}`;
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [{ text: prompt }] },
    });
    return (response.text || "").replace(/```lrc/g, '').replace(/```/g, '').trim();
};
