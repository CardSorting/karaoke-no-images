export interface LyricLine {
  time: number; // Time in seconds
  text: string;
}

export interface VideoSettings {
  width: number;
  height: number;
  fps: number;
}

export enum RecorderState {
  IDLE = 'IDLE',
  RECORDING = 'RECORDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
}
