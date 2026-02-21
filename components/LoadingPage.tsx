
import React, { useState, useEffect } from 'react';

const DoozeLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <path d="M28 20V80" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <path d="M52 20H62C78.5685 20 92 33.4315 92 50C92 66.5685 78.5685 80 62 80H52" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
  </svg>
);

export const LoadingPage: React.FC = () => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const duration = 3000; // 3 detik biar gak kelamaan tapi dapet feel-nya
    const interval = 30;
    const step = 100 / (duration / interval);

    const timer = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(timer);
          return 100;
        }
        return prev + step;
      });
    }, interval);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-[200] bg-[#09090b] flex flex-col items-center justify-center overflow-hidden">
      {/* Subtle background glow */}
      <div className="absolute w-[400px] h-[400px] bg-lime-500/5 blur-[100px] rounded-full animate-pulse"></div>
      
      <div className="relative flex flex-col items-center">
        {/* Central Logo with Glint Effect */}
        <div className="relative group">
          <div className="absolute inset-0 bg-lime-500/20 blur-2xl rounded-full scale-75 group-hover:scale-100 transition-transform duration-1000"></div>
          
          <div className="relative w-20 h-20 text-lime-400 animate-[bounce_3s_infinite_ease-in-out]">
            <DoozeLogo className="w-full h-full drop-shadow-[0_0_15px_rgba(163,230,53,0.3)]" />
            
            {/* Shimmer overlay */}
            <div className="absolute inset-0 overflow-hidden rounded-xl opacity-30">
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white to-transparent -translate-x-full animate-[shimmer_2s_infinite]"></div>
            </div>
          </div>
        </div>

        {/* Minimalist Text */}
        <div className="mt-12 text-center">
          <h2 className="text-white text-sm font-bold tracking-[0.5em] uppercase opacity-80 mb-2">
            Dooze <span className="text-lime-500">Agent</span>
          </h2>
          <div className="flex items-center justify-center gap-2">
            <span className="w-1 h-1 bg-lime-500 rounded-full animate-ping"></span>
            <p className="text-[10px] font-mono text-zinc-500 tracking-[0.3em] uppercase">
              Establishing Neural Link...
            </p>
          </div>
        </div>

        {/* Ultra-thin Minimalist Progress Line */}
        <div className="absolute bottom-[-60px] w-48 h-[1px] bg-zinc-900 overflow-hidden">
          <div 
            className="h-full bg-lime-500 shadow-[0_0_8px_rgba(163,230,53,0.8)] transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
      </div>

      {/* Decorative corners */}
      <div className="absolute top-8 left-8 w-4 h-4 border-t border-l border-zinc-800"></div>
      <div className="absolute top-8 right-8 w-4 h-4 border-t border-r border-zinc-800"></div>
      <div className="absolute bottom-8 left-8 w-4 h-4 border-b border-l border-zinc-800"></div>
      <div className="absolute bottom-8 right-8 w-4 h-4 border-b border-r border-zinc-800"></div>

      <style>{`
        @keyframes shimmer {
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
};
