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
    You are a Visionary Film Director and AI Prompt Engineer.

    **SOURCE MATERIAL:**
    1. **Lyrics & Timing:** 
    ${lrcContent}
    
    2. **Visual Style Identity:** 
    "${styleDescription}"

    **MISSION:**
    Craft a cohesive, cinematic visual narrative that evolves synchronously with the song. 
    Do not create random disconnected images. You are telling a story with a beginning, middle, and end.

    **STORYTELLING FRAMEWORK:**
    1.  **Define the Anchor:** Choose a consistent protagonist or central visual motif based on the style and lyrics. This subject must persist to ground the viewer.
    2.  **The Arc:**
        -   **Intro/Verse 1:** *Establish.* Wide shots, slower pacing, setting the mood/atmosphere.
        -   **Chorus/Climax:** *Intensify.* Dynamic camera movements (dolly zooms, tracking shots), dramatic lighting changes, heightened emotional expression.
        -   **Bridge/Shift:** *Transform.* Change the color palette, alter the environment (e.g., from day to night, or order to chaos), or switch to abstract macro details.
        -   **Outro:** *Resolve.* Return to stability or fade into the distance.

    **VISUAL TRANSLATION GUIDELINES:**
    -   **Metaphor over Literalism:** If lyrics say "I'm drowning in sorrow", DO NOT show a person literally drowning in water. Show them submerged in deep blue shadows, or standing in torrential rain. Interpret the *feeling*, not just the words.
    -   **Environmental Storytelling:** The background should change to reflect the song's energy.
    -   **Camera Syntax:** Use specific cinematic terms: "Low angle", "Over-the-shoulder", "Extreme Close-up", "Aerial view", "Silhouette".

    **PROMPT STRUCTURE (STRICT FORMULA):**
    Each prompt MUST follow this sequence:
    \`[Cinematic Shot Type] of [Subject + Narrative Action] in [Environment/Setting], [Lighting & Atmosphere], [Style specific details & render attributes]\`

    **IMPLICIT CONSTRAINTS:**
    -   **NO TEXT:** Do not describe text appearing on screen.
    -   **NO FRAMES:** No split screens or borders.
    -   **Consistency:** The style description "${styleDescription}" must be woven into every single prompt.

    **PACING:**
    -   Generate a new prompt approximately every 10-15 seconds, or at every distinct structural transition (Verse -> Chorus).
    -   Ensure timestamps align with the START of these musical sections.

    **OUTPUT FORMAT:**
    Return ONLY a pure JSON array (no markdown, no code blocks).
    
    Example:
    [
      {
        "time": 0,
        "prompt": "Wide establishing shot of a lone cyber-monk meditating on a neon rooftop, rain slicked surfaces, dystopian city background, cool teal lighting, atmospheric fog, cyberpunk aesthetic, 8k, Unreal Engine 5"
      },
      {
        "time": 15,
        "prompt": "Extreme close-up on the monk's cybernetic eye opening, red warning light reflecting in the iris, intense focus, dramatic rim lighting, high contrast, macro photography"
      }
    ]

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
    // If a new visual prompt starts *shortly after* this lyric begins (e.g., within 3 seconds),
    // we use that new prompt to "anticipate" the visual change. This creates a tighter edit 
    // where visuals hit slightly before or on the beat of the lyric block, rather than lagging.

    const LOOKAHEAD_WINDOW = 3.0; // seconds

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