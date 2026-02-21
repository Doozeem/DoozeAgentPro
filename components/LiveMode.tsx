
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { geminiService } from '../services/geminiService';
import { decode, decodeAudioData, createPcmBlob } from '../utils/audio';
import { LiveServerMessage } from '@google/genai';

interface LiveModeProps {
  onClose: () => void;
  dossier?: string;
}

export const LiveMode: React.FC<LiveModeProps> = ({ onClose, dossier }) => {
  const [status, setStatus] = useState<'connecting' | 'active' | 'error'>('connecting');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [volume, setVolume] = useState<number>(0);
  const [transcription, setTranscription] = useState<{user: string, bot: string}>({ user: '', bot: '' });
  
  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const streamRef = useRef<MediaStream | null>(null);
  const sessionPromiseRef = useRef<any>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const currentInputText = useRef('');
  const currentOutputText = useRef('');

  const cleanup = useCallback(() => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    
    sourcesRef.current.forEach(s => {
      try { s.stop(); } catch(e) {}
    });
    sourcesRef.current.clear();

    audioContextInRef.current?.close();
    audioContextOutRef.current?.close();
    
    if (sessionPromiseRef.current) {
      sessionPromiseRef.current.then((s: any) => {
        try { s.close(); } catch(e) {}
      });
    }
  }, []);

  const startLiveSession = useCallback(async () => {
    cleanup();
    setStatus('connecting');
    setErrorMessage('');
    setTranscription({ user: '', bot: '' });
    currentInputText.current = '';
    currentOutputText.current = '';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioIn = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const audioOut = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      audioContextInRef.current = audioIn;
      audioContextOutRef.current = audioOut;

      if (audioIn.state === 'suspended') await audioIn.resume();
      if (audioOut.state === 'suspended') await audioOut.resume();

      analyserRef.current = audioIn.createAnalyser();
      analyserRef.current.fftSize = 256;
      const sourceNode = audioIn.createMediaStreamSource(stream);
      sourceNode.connect(analyserRef.current);

      const updateVolume = () => {
        if (!analyserRef.current) return;
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setVolume(average);
        animationFrameRef.current = requestAnimationFrame(updateVolume);
      };
      updateVolume();

      sessionPromiseRef.current = geminiService.connectLive({
        onopen: () => {
          setStatus('active');
          const scriptProcessor = audioIn.createScriptProcessor(4096, 1, 1);
          
          scriptProcessor.onaudioprocess = (e) => {
            if (status === 'error') return;
            const inputData = e.inputBuffer.getChannelData(0);
            const pcmBlob = createPcmBlob(inputData);
            sessionPromiseRef.current.then((session: any) => {
              try {
                session.sendRealtimeInput({ media: pcmBlob });
              } catch (err) {
                console.error("Failed to send audio:", err);
              }
            });
          };

          sourceNode.connect(scriptProcessor);
          scriptProcessor.connect(audioIn.destination);
        },
        onmessage: async (message: LiveServerMessage) => {
          if (message.serverContent?.inputTranscription) {
            currentInputText.current += message.serverContent.inputTranscription.text;
            setTranscription(prev => ({ ...prev, user: currentInputText.current }));
          }

          if (message.serverContent?.outputTranscription) {
            currentOutputText.current += message.serverContent.outputTranscription.text;
            setTranscription(prev => ({ ...prev, bot: currentOutputText.current }));
          }

          if (message.serverContent?.turnComplete) {
            setTimeout(() => {
              currentInputText.current = '';
              currentOutputText.current = '';
            }, 3000);
          }

          const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
          if (base64Audio && audioContextOutRef.current) {
            const ctx = audioContextOutRef.current;
            if (ctx.state === 'suspended') await ctx.resume();
            
            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
            
            try {
              const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              source.addEventListener('ended', () => {
                sourcesRef.current.delete(source);
              });
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            } catch (e) {
              console.error("Audio decoding error:", e);
            }
          }

          if (message.serverContent?.interrupted) {
            sourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
            sourcesRef.current.clear();
            nextStartTimeRef.current = 0;
            setTranscription(prev => ({ ...prev, bot: '(Interrupted)' }));
          }
        },
        onerror: (e) => {
          setStatus('error');
          setErrorMessage('Jalur terputus. Internet lo mungkin gak stabil.');
        },
        onclose: (e) => {
          if (status !== 'connecting') {
            setStatus('error');
            setErrorMessage('Sesi berakhir.');
          }
        }
      }, dossier);
    } catch (err: any) {
      setStatus('error');
      setErrorMessage(err.message || 'Gagal akses mic.');
    }
  }, [cleanup, status, dossier]);

  useEffect(() => {
    startLiveSession();
    return () => cleanup();
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 bg-zinc-950/98 backdrop-blur-3xl animate-in fade-in duration-500 overflow-hidden">
      <button 
        onClick={onClose}
        className="absolute top-6 right-6 md:top-10 md:right-10 w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-all z-20 shadow-2xl"
      >
        <i className="fa-solid fa-xmark text-xl"></i>
      </button>

      <div className="relative flex flex-col items-center w-full max-w-2xl">
        <div className="absolute -top-40 w-full space-y-4 px-4 text-center min-h-[120px] flex flex-col justify-end">
            {transcription.user && (
                <div className="animate-in slide-in-from-bottom-2 fade-in duration-300">
                    <span className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest block mb-1">Lo Bilang:</span>
                    <p className="text-zinc-400 text-sm md:text-base italic line-clamp-2">"{transcription.user}"</p>
                </div>
            )}
            {transcription.bot && (
                <div className="animate-in slide-in-from-bottom-2 fade-in duration-500">
                    <span className="text-[10px] font-bold text-lime-600 uppercase tracking-widest block mb-1">Dooze Jawab:</span>
                    <p className="text-lime-100 text-base md:text-lg font-medium leading-relaxed line-clamp-3">"{transcription.bot}"</p>
                </div>
            )}
        </div>

        <div className="relative w-64 h-64 flex items-center justify-center">
          <div 
            className={`absolute inset-0 rounded-full blur-3xl transition-all duration-300 ${status === 'error' ? 'bg-red-500/20' : 'bg-lime-500/20'}`}
            style={{ transform: `scale(${1 + volume / 100})` }}
          ></div>
          
          <div className={`relative z-10 w-40 h-40 rounded-full flex items-center justify-center shadow-2xl border-4 transition-all duration-500 overflow-hidden ${
            status === 'active' ? 'bg-gradient-to-tr from-lime-600 to-green-600 border-white/10 shadow-lime-500/20' : 
            status === 'connecting' ? 'bg-zinc-800 border-zinc-700' : 'bg-zinc-900 border-red-900/50'
          }`}>
             <i className={`fa-solid ${
               status === 'active' ? 'fa-microphone' : 
               status === 'connecting' ? 'fa-spinner fa-spin' : 'fa-triangle-exclamation'
             } text-5xl text-white`}></i>
          </div>

          {status === 'active' && (
            <div className="absolute -bottom-10 flex items-center gap-1.5 h-12">
              {[...Array(12)].map((_, i) => (
                <div 
                  key={i} 
                  className="w-1.5 bg-lime-400 rounded-full transition-all duration-75"
                  style={{ 
                    height: `${Math.max(4, (volume / 2) * (Math.sin(i + Date.now()/100) + 1))}px`,
                    opacity: 0.5 + (i / 24)
                  }}
                ></div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-20 text-center space-y-4">
          <h2 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
            {status === 'connecting' && <span className="text-zinc-500 animate-pulse uppercase tracking-[0.2em] text-xs">Menghubungkan Jalur...</span>}
            {status === 'active' && <span className="bg-gradient-to-r from-lime-400 to-green-300 bg-clip-text text-transparent uppercase tracking-[0.2em] text-xs font-black">Neural Link Active</span>}
            {status === 'error' && <span className="text-red-400 uppercase tracking-[0.2em] text-xs">Jalur Terputus!</span>}
          </h2>
          {status === 'active' && dossier && (
             <p className="text-lime-500/50 text-[10px] uppercase font-bold tracking-widest bg-lime-500/5 px-3 py-1 rounded-full border border-lime-500/10">Dossier Context Loaded</p>
          )}

          {status === 'error' && (
            <button 
              onClick={startLiveSession}
              className="mt-4 px-8 py-3 bg-white text-black font-bold rounded-full hover:bg-lime-400 transition-all flex items-center gap-2 mx-auto"
            >
              <i className="fa-solid fa-rotate-right"></i>
              Hubungkan Ulang
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
