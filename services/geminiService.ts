import { GoogleGenAI } from "@google/genai";
import { parseLrc, formatTime } from '../utils/lrcParser';
import { ScriptLine } from '../types';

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

export const generateVideoScript = async (lrcContent: string, styleDescription: string): Promise<ScriptLine[]> => {
  const ai = getClient();
  
  const prompt = `
    You are a world-class Music Video Director and AI Visual Artist.

    **INPUT DATA:**
    1. **Lyrics & Timestamps:**
    ${lrcContent}
    
    2. **Visual Style:** 
    "${styleDescription}"

    **TASK:**
    Write a sequence of AI Image Generation prompts to create a music video. 
    **THE PROBLEM:** Most AI videos look "same-y" and repetitive. 
    **THE SOLUTION:** You must create a **LINEAR VISUAL JOURNEY** that evolves drastically from start to finish.

    **DIRECTOR'S RULES FOR EVOLUTION:**
    
    1.  **The 3-Act Structure (Mandatory):**
        -   **Act 1 (The Setup):** Establish a specific protagonist and setting. Low energy.
            *Example: A detective in a rainy office.*
        -   **Act 2 (The Conflict):** The environment MUST physically change or distort. The lighting shifts colors.
            *Example: The office floods with water, lighting turns red.*
        -   **Act 3 (The Climax):** Surreal transformation. The laws of physics break. High intensity.
            *Example: The detective is floating in an ocean of neon data.*
            
    2.  **Camera & Cinematography (Do Not Repeat):**
        -   You MUST alternate shot types for every single prompt.
        -   **Sequence:** Wide Shot -> Close Up -> Low Angle -> Aerial/Bird's Eye -> Dutch Angle -> Macro Detail.
        -   *Never* describe just "a person". Describe "A silhouette framed by a doorway" or "Extreme close-up of an eye".

    3.  **Visual Anchors vs. Variation:**
        -   **Keep:** The main character (e.g., "The Robot", "The Girl in Red").
        -   **Change:** The background, the time of day, the weather, the camera angle.

    **PROMPT FORMAT:**
    \`[Specific Camera Angle] of [Subject] [Action], [Evolving Environment], [Lighting/Mood], [Style Keywords]\`

    **TIMING:**
    -   Generate a new prompt every **8-10 seconds** or when the song section changes (Verse to Chorus).
    -   Ensure the timestamps align with the lyrics.

    **OUTPUT:**
    Return ONLY a JSON array of objects: { "time": number, "prompt": string }.

    GENERATE JSON NOW:
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: { parts: [{ text: prompt }] },
    config: {
      responseMimeType: 'application/json'
    }
  });

  let rawPrompts: Array<{time: number, prompt: string}> = [];
  try {
    rawPrompts = JSON.parse(response.text || "[]");
  } catch (e) {
    console.error("Failed to parse script JSON", e);
    const match = response.text?.match(/\[[\s\S]*\]/);
    if (match) {
        try {
            rawPrompts = JSON.parse(match[0]);
        } catch (e2) {
            rawPrompts = [];
        }
    }
  }

  // --- INTELLIGENT MAPPING & INTERPOLATION LOGIC ---
  const lyrics = parseLrc(lrcContent);
  const script: ScriptLine[] = [];

  // Sort prompts by time to be safe
  rawPrompts.sort((a, b) => a.time - b.time);

  lyrics.forEach((line, idx) => {
    // Determine the best visual prompt for this specific lyric line.
    // We employ a "Lookahead" strategy:
    // If a new visual prompt starts *shortly after* this lyric begins,
    // we use that new prompt to "anticipate" the visual change.

    const LOOKAHEAD_WINDOW = 4.0; // Increased to 4 seconds for earlier transitions

    // 1. Find the strictly previous prompt (active based on start time)
    const pastPrompts = rawPrompts.filter(p => p.time <= line.time);
    const activePromptObj = pastPrompts[pastPrompts.length - 1];
    
    // 2. Find the strictly next prompt (upcoming)
    const nextPromptObj = rawPrompts.find(p => p.time > line.time);

    let selectedPrompt = "";

    // DECISION LOGIC:
    if (nextPromptObj && (nextPromptObj.time - line.time) < LOOKAHEAD_WINDOW) {
         // The next prompt is very close. Use it to anticipate the change.
         selectedPrompt = nextPromptObj.prompt;
    } else if (activePromptObj) {
         // Standard case: use the active prompt.
         selectedPrompt = activePromptObj.prompt;
    } else if (rawPrompts.length > 0) {
         // Fallback: use the first prompt if we are before the first timestamp
         selectedPrompt = rawPrompts[0].prompt;
    } else {
         selectedPrompt = "(No scene specified)";
    }

    script.push({
        id: `line-${idx}`,
        time: line.time,
        formattedTime: formatTime(line.time),
        lyric: line.text,
        visualPrompt: selectedPrompt
    });
  });

  return script;
};