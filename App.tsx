import React, { useState, useEffect } from 'react';
import { 
    Upload, FileText, Image as ImageIcon, Copy, 
    CheckCircle2, AlertCircle, Loader2, Key, Download,
    Palette, Check, LayoutGrid
} from 'lucide-react';
import { parseLrc, formatTime } from './utils/lrcParser';
import { LyricLine, VisualPrompt, ScriptLine, ProcessingStep } from './types';
import { generateLrcFromAudio, generateVideoScript } from './services/geminiService';

// --- Constants ---
const CATEGORIES = ['All', 'Realistic', 'Artistic', '3D & Digital', 'Retro', 'Abstract'];

const VISUAL_STYLES = [
    // Realistic
    { id: 'cinematic', category: 'Realistic', label: 'Cinematic Realism', description: '8k resolution, photorealistic, dramatic lighting, anamorphic lens flares, high budget movie aesthetic, depth of field' },
    { id: 'noir', category: 'Realistic', label: 'Film Noir', description: 'Black and white film noir, high contrast, dramatic shadows, silhouette, smoke, mystery, vintage 1940s aesthetic' },
    { id: 'documentary', category: 'Realistic', label: 'Documentary', description: 'Handheld camera style, raw footage, natural lighting, slight grain, gritty realism, 4k news footage' },
    { id: 'studio', category: 'Realistic', label: 'Studio Photography', description: 'Professional studio lighting, clean background, sharp focus, high fashion photography style, rim lighting' },

    // Artistic
    { id: 'anime', category: 'Artistic', label: 'Anime Style', description: 'High quality anime art style, vibrant colors, detailed backgrounds, Studio Ghibli inspired, 2D animation aesthetic' },
    { id: 'watercolor', category: 'Artistic', label: 'Watercolor', description: 'Soft watercolor painting, bleeding colors, artistic brush strokes, paper texture, dreamy, pastel palette' },
    { id: 'oilpainting', category: 'Artistic', label: 'Oil Painting', description: 'Thick impasto brushstrokes, classical art style, textured canvas, van Gogh inspired, expressive motion' },
    { id: 'sketch', category: 'Artistic', label: 'Pencil Sketch', description: 'Charcoal or pencil sketch, rough lines, shading, monochrome, artistic sketchbook style, graphite texture' },
    { id: 'graffiti', category: 'Artistic', label: 'Graffiti Art', description: 'Street art style, spray paint textures, vibrant colors, urban wall aesthetic, bold lines, drips' },
    { id: 'gothic', category: 'Artistic', label: 'Gothic Horror', description: 'Dark Victorian atmosphere, fog, cathedral architecture, desaturated, moody, mysterious, intricate details' },
    { id: 'popart', category: 'Artistic', label: 'Pop Art', description: 'Andy Warhol style, bold primary colors, halftone dots, comic book aesthetic, high contrast, repetitive patterns' },
    { id: 'ukiyoe', category: 'Artistic', label: 'Ukiyo-e', description: 'Japanese woodblock print style, flat colors, outlines, Hokusai inspired, traditional textured paper aesthetic' },

    // 3D & Digital
    { id: 'cyberpunk', category: '3D & Digital', label: 'Cyberpunk', description: 'Futuristic cyberpunk city, neon lights, rain-slicked streets, high contrast, pink and blue hues, tech noir' },
    { id: '3d_cartoon', category: '3D & Digital', label: '3D Animation', description: 'Pixar-style 3D animation, soft lighting, expressive shapes, vibrant colors, high detail rendering, cute' },
    { id: 'unreal', category: '3D & Digital', label: 'Unreal Engine 5', description: 'Unreal Engine 5 render, ray tracing, hyper-realistic textures, volumetric fog, next-gen game graphics' },
    { id: 'claymation', category: '3D & Digital', label: 'Claymation', description: 'Plasticine texture, stop-motion aesthetic, fingerprints visible, soft lighting, Aardman style, playful' },
    { id: 'lowpoly', category: '3D & Digital', label: 'Low Poly', description: 'Geometric low polygon mesh, flat shading, angular shapes, minimalist, pastel colors, clean digital art' },
    { id: 'isometric', category: '3D & Digital', label: 'Isometric', description: 'Orthographic 3D view, miniature world, detailed, clean rendering, cozy atmosphere, toy-like diorama' },
    { id: 'voxel', category: '3D & Digital', label: 'Voxel Art', description: 'Voxel art, Minecraft aesthetic, blocky structures, 3D grid, digital lighting, retro-modern' },

    // Retro
    { id: 'retro', category: 'Retro', label: 'Synthwave 80s', description: '1980s synthwave aesthetic, neon grid, VHS glitch effect, sunset, retro-futurism, chrome textures' },
    { id: 'pixel', category: 'Retro', label: 'Pixel Art', description: '16-bit retro game aesthetic, jagged edges, limited color palette, isometric or side-scrolling view, nostalgic' },
    { id: 'vintage_cartoon', category: 'Retro', label: '1920s Cartoon', description: 'Rubber hose animation style, black and white, film grain, vintage Steamboat Willie aesthetic, bouncy' },
    { id: 'polaroid', category: 'Retro', label: 'Vintage Polaroid', description: 'Vintage Polaroid photo, flash photography, soft focus, color shift, vignette, nostalgia, film grain' },
    { id: 'vhs', category: 'Retro', label: 'VHS Glitch', description: 'VHS tape artifacting, scanlines, tracking errors, low fidelity, 90s home video style, distorted colors' },

    // Abstract
    { id: 'surreal', category: 'Abstract', label: 'Surrealism', description: 'Surrealist dreamscape, Salvador Dali inspired, melting shapes, floating objects, mysterious atmosphere, ethereal' },
    { id: 'neonline', category: 'Abstract', label: 'Neon Line Art', description: 'Minimalist vector art, black background, glowing neon contours, schematic, mathematical beauty' },
    { id: 'papercut', category: 'Abstract', label: 'Paper Cutout', description: 'Layered paper craft, depth shadows, collage aesthetic, textured paper, dimensional, handmade look' },
    { id: 'psychedelic', category: 'Abstract', label: 'Psychedelic', description: 'Trippy visuals, kaleidoscope patterns, vibrant neon colors, swirling shapes, dreamlike, fractals' },
    { id: 'glitch', category: 'Abstract', label: 'Digital Glitch', description: 'Digital glitch art, data moshing, broken pixels, rgb shift, chaotic, cyber aesthetic, corrupted data' },
];

const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

const App: React.FC = () => {
  // State
  const [hasApiKey, setHasApiKey] = useState(false);
  const [step, setStep] = useState<ProcessingStep>('upload');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [selectedStyleId, setSelectedStyleId] = useState<string>(VISUAL_STYLES[0].id);
  const [activeCategory, setActiveCategory] = useState<string>('All');

  // Data
  const [lrcContent, setLrcContent] = useState<string>("");
  const [script, setScript] = useState<ScriptLine[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const checkKey = async () => {
      if ((window as any).aistudio) {
        const hasKey = await (window as any).aistudio.hasSelectedApiKey();
        setHasApiKey(hasKey);
      } else {
        setHasApiKey(true);
      }
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    if ((window as any).aistudio) {
      try {
        await (window as any).aistudio.openSelectKey();
        setHasApiKey(true);
      } catch (e) {
        console.error("Failed to select key", e);
      }
    }
  };

  const processFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (file.size > 25 * 1024 * 1024) throw new Error("File too large (>25MB)");
      
      setStep('analyzing');
      setErrorMsg(null);
      
      // Get selected style details
      const styleObj = VISUAL_STYLES.find(s => s.id === selectedStyleId) || VISUAL_STYLES[0];

      // 1. Convert File
      setStatusMsg("Reading audio file...");
      const base64Full = await fileToBase64(file);
      const base64Data = base64Full.split(',')[1];

      // 2. Generate Lyrics
      setStatusMsg("Transcribing lyrics with Gemini...");
      const lrc = await generateLrcFromAudio(base64Data, file.type);
      setLrcContent(lrc);

      // 3. Generate Visual Prompts
      setStatusMsg(`Generating ${styleObj.label} visual direction...`);
      const prompts = await generateVideoScript(lrc, styleObj.description);
      
      // 4. Merge Data
      setStatusMsg("Finalizing script...");
      const parsedLyrics = parseLrc(lrc);
      
      const combined: ScriptLine[] = [];
      
      parsedLyrics.forEach((line, idx) => {
        // Find the most recent prompt that happened before or at this line's time
        let activePromptObj = prompts
            .filter(p => p.time <= line.time)
            .sort((a, b) => b.time - a.time)[0];
        
        // Fallback: If no prompt has started yet (e.g. lyrics start at 2s, prompt starts at 5s), 
        // use the FIRST available prompt so we don't get empty holes.
        if (!activePromptObj && prompts.length > 0) {
             activePromptObj = prompts[0];
        }

        const activePrompt = activePromptObj ? activePromptObj.prompt : "(No scene specified)";
        
        combined.push({
            id: `line-${idx}`,
            time: line.time,
            formattedTime: formatTime(line.time),
            lyric: line.text,
            visualPrompt: activePrompt
        });
      });

      setScript(combined);
      setStep('results');

    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "An unknown error occurred");
      setStep('upload');
    }
  };

  const copyToClipboard = (text: string, id?: string) => {
    navigator.clipboard.writeText(text);
    if (id) {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const downloadScript = () => {
    const headers = "Time,Lyric,Visual Prompt\n";
    const csvContent = script.map(s => `"${s.formattedTime}","${s.lyric.replace(/"/g, '""')}","${s.visualPrompt.replace(/"/g, '""')}"`).join("\n");
    const blob = new Blob([headers + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", "music_video_script.csv");
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
  };

  // Filter styles based on category
  const filteredStyles = activeCategory === 'All' 
    ? VISUAL_STYLES 
    : VISUAL_STYLES.filter(s => s.category === activeCategory);

  // --- Render ---

  if (!hasApiKey) return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-white p-6 text-center">
        <Key className="w-12 h-12 text-indigo-400 mb-6" />
        <h1 className="text-3xl font-bold mb-4">Access Required</h1>
        <button onClick={handleSelectKey} className="bg-indigo-600 px-8 py-3 rounded-lg font-bold hover:bg-indigo-500 transition-colors">
            Connect Google AI Studio
        </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans p-6 md:p-12">
        <div className="max-w-6xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-12">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tight flex items-center gap-3">
                        <FileText className="text-indigo-500" /> ScriptGenie
                    </h1>
                    <p className="text-slate-500 mt-1">Audio to Music Video Script Converter</p>
                </div>
                {step === 'results' && (
                    <button 
                        onClick={() => { setStep('upload'); setScript([]); setLrcContent(""); }}
                        className="text-sm font-medium text-slate-400 hover:text-white transition-colors"
                    >
                        Start New
                    </button>
                )}
            </div>

            {/* Error Banner */}
            {errorMsg && (
                <div className="bg-red-900/20 border border-red-900 text-red-200 px-6 py-4 rounded-xl mb-8 flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    {errorMsg}
                </div>
            )}

            {/* View: Upload */}
            {step === 'upload' && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-8">
                    
                    {/* Style Selection */}
                    <div className="bg-slate-900/50 p-6 rounded-3xl border border-slate-800">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                            <div className="flex items-center gap-2 text-slate-300 font-medium">
                                <Palette className="w-5 h-5 text-indigo-400" />
                                <span>Select Visual Style</span>
                            </div>
                            
                            {/* Tabs */}
                            <div className="flex overflow-x-auto gap-2 pb-2 md:pb-0 scrollbar-hide">
                                {CATEGORIES.map(cat => (
                                    <button
                                        key={cat}
                                        onClick={() => setActiveCategory(cat)}
                                        className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                                            activeCategory === cat
                                            ? 'bg-indigo-500 text-white'
                                            : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
                            {filteredStyles.map((style) => (
                                <button
                                    key={style.id}
                                    onClick={() => setSelectedStyleId(style.id)}
                                    className={`relative p-4 rounded-xl text-left border transition-all ${
                                        selectedStyleId === style.id 
                                        ? 'bg-indigo-600/20 border-indigo-500 text-white' 
                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                    <div className="text-sm font-bold mb-1">{style.label}</div>
                                    <div className="text-[10px] opacity-70 leading-tight line-clamp-3">{style.description}</div>
                                    {selectedStyleId === style.id && (
                                        <div className="absolute top-2 right-2 bg-indigo-500 rounded-full p-0.5">
                                            <Check className="w-3 h-3 text-white" />
                                        </div>
                                    )}
                                </button>
                            ))}
                        </div>
                    </div>

                    <label className="group block relative cursor-pointer w-full aspect-[4/1] rounded-3xl border-2 border-dashed border-slate-700 hover:border-indigo-500 hover:bg-slate-900/50 transition-all">
                        <input type="file" accept="audio/*" onChange={processFile} className="hidden" />
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                            <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Upload className="w-8 h-8 text-indigo-400" />
                            </div>
                            <div className="text-center">
                                <p className="text-xl font-medium text-white">Upload Song File</p>
                                <p className="text-slate-500 mt-2">WAV, MP3, OGG (Max 25MB)</p>
                            </div>
                        </div>
                    </label>
                </div>
            )}

            {/* View: Analyzing */}
            {step === 'analyzing' && (
                <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-500">
                    <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-6" />
                    <h2 className="text-2xl font-bold text-white mb-2">Analyzing Track</h2>
                    <p className="text-slate-400">{statusMsg}</p>
                </div>
            )}

            {/* View: Results */}
            {step === 'results' && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
                    
                    {/* Controls */}
                    <div className="flex gap-4">
                        <button 
                            onClick={downloadScript}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition-colors"
                        >
                            <Download className="w-4 h-4" /> Download CSV
                        </button>
                        <button 
                            onClick={() => copyToClipboard(lrcContent)}
                            className="bg-slate-800 hover:bg-slate-700 text-white px-6 py-3 rounded-lg font-bold flex items-center gap-2 transition-colors"
                        >
                            <Copy className="w-4 h-4" /> Copy Raw LRC
                        </button>
                    </div>

                    {/* Script Table */}
                    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-2xl">
                        <div className="grid grid-cols-[80px_1fr_1.5fr] bg-slate-950 border-b border-slate-800 text-xs font-bold text-slate-500 uppercase tracking-wider">
                            <div className="p-4">Time</div>
                            <div className="p-4 border-l border-slate-800">Lyrics</div>
                            <div className="p-4 border-l border-slate-800">Visual Prompt</div>
                        </div>
                        
                        <div className="divide-y divide-slate-800/50">
                            {script.map((row) => (
                                <div key={row.id} className="grid grid-cols-[80px_1fr_1.5fr] group hover:bg-slate-800/30 transition-colors">
                                    <div className="p-4 font-mono text-slate-400 text-sm flex items-center">
                                        {row.formattedTime}
                                    </div>
                                    <div className="p-4 border-l border-slate-800/50 text-slate-200 font-medium">
                                        {row.lyric}
                                    </div>
                                    <div className="p-4 border-l border-slate-800/50 relative">
                                        <div className="flex gap-3 text-indigo-200/90 text-sm leading-relaxed pr-8">
                                            <ImageIcon className="w-4 h-4 mt-0.5 flex-shrink-0 opacity-50" />
                                            {row.visualPrompt}
                                        </div>
                                        <button 
                                            onClick={() => copyToClipboard(row.visualPrompt, row.id)}
                                            className="absolute top-3 right-3 p-1.5 rounded hover:bg-slate-700 text-slate-500 hover:text-white transition-colors"
                                            title="Copy Prompt"
                                        >
                                            {copiedId === row.id ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Raw LRC Preview (Collapsed/Small) */}
                    <div className="mt-12 pt-12 border-t border-slate-800">
                        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4">Raw LRC Output</h3>
                        <pre className="bg-slate-950 p-6 rounded-lg text-slate-500 font-mono text-xs overflow-x-auto">
                            {lrcContent}
                        </pre>
                    </div>
                </div>
            )}
        </div>
    </div>
  );
};

export default App;