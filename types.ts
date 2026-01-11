export interface LyricLine {
  time: number; // Time in seconds
  text: string;
}

export interface VisualPrompt {
  time: number;
  prompt: string;
}

export interface ScriptLine {
  id: string;
  time: number;
  formattedTime: string;
  lyric: string;
  visualPrompt: string;
}

export type ProcessingStep = 'upload' | 'analyzing' | 'results';
