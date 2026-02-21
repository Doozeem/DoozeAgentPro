
import React, { useState, useRef, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Message, ChatSession, Source } from './types';
import { geminiService } from './services/geminiService';
import { ChatMessage } from './components/ChatMessage';
import { LiveMode } from './components/LiveMode';
import { LoadingPage } from './components/LoadingPage';
import { ApiSettingsPage } from './components/ApiSettingsPage';

const DoozeLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <path d="M28 20V80" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
    <path d="M52 20H62C78.5685 20 92 33.4315 92 50C92 66.5685 78.5685 80 62 80H52" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
  </svg>
);

const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const saved = localStorage.getItem('dooze_sessions');
    return saved ? JSON.parse(saved) : [];
  });
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() => {
    return localStorage.getItem('dooze_current_session_id');
  });
  const [dossier, setDossier] = useState<string>(() => {
    return localStorage.getItem('dooze_dossier') || '';
  });
  
  const [input, setInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [isApiSettingsOpen, setIsApiSettingsOpen] = useState(false);
  const [apiKeyCount, setApiKeyCount] = useState(() => geminiService.getActiveKeyCount());
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const currentSession = sessions.find(s => s.id === currentSessionId);
  const messages = currentSession?.messages || [];

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 2500); 
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => { if (window.innerWidth >= 1024) setIsSidebarOpen(true); }, []);
  
  useEffect(() => { 
    localStorage.setItem('dooze_sessions', JSON.stringify(sessions));
    if (currentSessionId) localStorage.setItem('dooze_current_session_id', currentSessionId);
  }, [sessions, currentSessionId]);

  useEffect(() => {
    localStorage.setItem('dooze_dossier', dossier);
  }, [dossier]);

  const scrollToBottom = (instant = false) => {
    requestAnimationFrame(() => {
      const container = chatContainerRef.current;
      if (container) {
        if (instant) container.scrollTop = container.scrollHeight;
        else container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      }
    });
  };

  useEffect(() => {
    if (isStreaming && autoScrollEnabled) scrollToBottom(true);
    else if (!isStreaming && messages.length > 0) scrollToBottom(false);
  }, [messages, isStreaming]);

  const handleScroll = () => {
    const container = chatContainerRef.current;
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 100;
    setAutoScrollEnabled(isAtBottom);
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [input]);

  const createNewSession = () => {
    const newSession: ChatSession = { id: uuidv4(), title: 'Operasi Baru', messages: [], createdAt: Date.now() };
    setSessions([newSession, ...sessions]);
    setCurrentSessionId(newSession.id);
    if (window.innerWidth < 1024) setIsSidebarOpen(false);
  };

  const handleSend = async (overrideInput?: string) => {
    const messageToSend = overrideInput || input;
    if (!messageToSend.trim() || isStreaming) return;
    setAutoScrollEnabled(true);
    
    let targetId = currentSessionId;
    if (!targetId) {
      const newId = uuidv4();
      const newSession: ChatSession = { id: newId, title: messageToSend.slice(0, 30), messages: [], createdAt: Date.now() };
      setSessions([newSession, ...sessions]);
      setCurrentSessionId(newId);
      targetId = newId;
    }

    const userMessage: Message = { id: uuidv4(), role: 'user', content: messageToSend, timestamp: Date.now() };
    setSessions(prev => prev.map(s => s.id === targetId ? { ...s, messages: [...s.messages, userMessage] } : s));
    
    if (!overrideInput) setInput('');
    setIsStreaming(true);

    const agentMessageId = uuidv4();
    const initialAgentMessage: Message = { id: agentMessageId, role: 'model', content: '', timestamp: Date.now() };
    setSessions(prev => prev.map(s => s.id === targetId ? { ...s, messages: [...s.messages, initialAgentMessage] } : s));

    try {
      let fullContent = '';
      let collectedSources: Source[] = [];
      const stream = geminiService.streamChat(messages, messageToSend, dossier);
      
      for await (const chunk of stream) {
        fullContent += chunk.text;
        
        if (chunk.groundingMetadata?.groundingChunks) {
          const newSources = chunk.groundingMetadata.groundingChunks
            .filter((gc: any) => gc.web)
            .map((gc: any) => ({ title: gc.web.title, uri: gc.web.uri }));
          
          if (newSources.length > 0) {
            collectedSources = Array.from(new Map([...collectedSources, ...newSources].map(s => [s.uri, s])).values());
          }
        }

        setSessions(prev => prev.map(s => 
          s.id === targetId 
            ? {
                ...s,
                messages: s.messages.map(m => 
                  m.id === agentMessageId ? { ...m, content: fullContent, sources: collectedSources.length > 0 ? collectedSources : m.sources } : m
                )
              }
            : s
        ));
      }

      const updatedMessages = [...messages, userMessage, { ...initialAgentMessage, content: fullContent }];
      geminiService.updateDossier(updatedMessages, dossier).then(newDossier => {
        if (newDossier !== dossier) setDossier(newDossier);
      });

    } catch (error) {
      console.error("Chat error:", error);
    } finally {
      setIsStreaming(false);
      setTimeout(() => scrollToBottom(false), 100);
    }
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newSessions = sessions.filter(s => s.id !== id);
    setSessions(newSessions);
    if (currentSessionId === id) {
      const nextId = newSessions.length > 0 ? newSessions[0].id : null;
      setCurrentSessionId(nextId);
    }
  };

  if (isLoading) {
    return <LoadingPage />;
  }

  return (
    <div className="flex h-full bg-zinc-950 overflow-hidden text-zinc-100 animate-in fade-in duration-1000">
      {isLiveMode && <LiveMode onClose={() => setIsLiveMode(false)} dossier={dossier} />}
      {isApiSettingsOpen && (
        <ApiSettingsPage
          onClose={() => setIsApiSettingsOpen(false)}
          onSaved={(count) => setApiKeyCount(count)}
        />
      )}
      
      {isSidebarOpen && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden" onClick={() => setIsSidebarOpen(false)}></div>}

      <aside className={`fixed lg:static inset-y-0 left-0 z-40 w-72 lg:w-[260px] bg-black flex flex-col transition-transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:hidden'}`}>
        <div className="p-3 shrink-0">
          <button onClick={createNewSession} className="w-full flex items-center justify-between px-3 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 rounded-lg transition-colors border border-zinc-800 shadow-xl">
            <div className="flex items-center gap-3"><div className="w-6 h-6 bg-zinc-800 rounded-full flex items-center justify-center border border-zinc-700"><div className="w-3 h-3 text-lime-400"><DoozeLogo /></div></div><span className="text-sm font-medium">Operasi Baru</span></div><i className="fa-regular fa-pen-to-square text-zinc-500 text-sm"></i>
          </button>
        </div>
        
        <div className="px-4 py-2 flex items-center gap-2 opacity-40">
           <div className="h-[1px] flex-1 bg-zinc-800"></div>
           <span className="text-[9px] font-bold tracking-widest uppercase">Riwayat Intel</span>
           <div className="h-[1px] flex-1 bg-zinc-800"></div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 space-y-1 mt-1 scrollbar-none">
          {sessions.map(s => (
            <div key={s.id} className="group relative">
              <button onClick={() => { setCurrentSessionId(s.id); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} className={`w-full text-left p-2.5 rounded-lg text-sm transition-all truncate pr-10 ${currentSessionId === s.id ? 'bg-zinc-900 text-lime-400 border border-white/5' : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300'}`}>
                <i className={`fa-regular ${currentSessionId === s.id ? 'fa-message' : 'fa-folder'} mr-3 opacity-50`}></i>
                {s.title}
              </button>
              <button onClick={(e) => deleteSession(s.id, e)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-500 transition-all"><i className="fa-solid fa-trash-can text-xs"></i></button>
            </div>
          ))}
        </div>

        {dossier && (
          <div className="p-4 border-t border-white/5">
             <div className="p-3 bg-lime-500/5 rounded-xl border border-lime-500/10">
                <div className="flex items-center gap-2 text-lime-500 mb-1.5">
                   <i className="fa-solid fa-brain text-[10px]"></i>
                   <span className="text-[9px] font-bold uppercase tracking-widest">Dossier Operator Active</span>
                </div>
                <p className="text-[9px] text-zinc-500 line-clamp-2 italic">Gue udah inget siapa lo, Bos. Strategi udah disesuaiin.</p>
             </div>
          </div>
        )}

        <div className="p-4 border-t border-white/5 bg-black/50">
          <button
            onClick={() => setIsApiSettingsOpen(true)}
            className="w-full mb-3 flex items-center justify-center gap-2 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg transition-colors border border-zinc-800 text-xs font-medium"
          >
            <i className="fa-solid fa-gear text-zinc-400"></i>
            Pengaturan API Key
          </button>
          <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
            <div className="flex items-center gap-2">
              <div className={`w-1.5 h-1.5 rounded-full ${apiKeyCount > 0 ? 'bg-lime-500 animate-pulse' : 'bg-red-500'}`}></div>
              <span>API ROTATION: ACTIVE</span>
            </div>
            <span>{apiKeyCount} KEYS</span>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col relative min-w-0 bg-zinc-950 h-full">
        <header className="flex h-14 items-center justify-between px-3 lg:px-4 border-b border-white/5 bg-zinc-950/50 backdrop-blur-md sticky top-0 z-20">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 text-zinc-400 lg:hidden"><i className="fa-solid fa-bars-staggered"></i></button>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 text-lime-400"><div className="w-full h-full animate-pulse"><DoozeLogo /></div></div>
              <span className="text-lg font-black tracking-tighter text-zinc-100 uppercase">Dooze <span className="text-lime-500">Agent</span></span>
            </div>
            <div className="flex items-center gap-3">
               {dossier && <button title="Lihat Dossier" className="w-8 h-8 rounded-full bg-zinc-900 flex items-center justify-center text-lime-500/50 border border-zinc-800"><i className="fa-solid fa-fingerprint text-xs"></i></button>}
               <button
                 title="Pengaturan API"
                 onClick={() => setIsApiSettingsOpen(true)}
                 className="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500 hover:text-lime-400 transition-colors"
               >
                 <i className="fa-solid fa-gear text-xs"></i>
               </button>
               <div className="w-8 h-8 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center overflow-hidden">
                  <div className="w-full h-full bg-gradient-to-br from-lime-500/20 to-zinc-900 flex items-center justify-center">
                    <i className="fa-solid fa-user-secret text-zinc-500 text-xs"></i>
                  </div>
               </div>
            </div>
        </header>

        <div ref={chatContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-3 md:px-8 lg:px-12 pt-4 pb-4 scrollbar-thin">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-12">
              <div className="w-16 h-16 bg-zinc-900 rounded-2xl flex items-center justify-center border border-zinc-800 mb-8 relative shadow-2xl">
                <div className="absolute inset-0 bg-lime-500/20 blur-xl rounded-full"></div>
                <div className="w-10 h-10 text-lime-400 relative z-10"><DoozeLogo /></div>
              </div>
              <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Status: Standby. Operasi?</h2>
              <p className="text-zinc-500 text-sm mb-10 max-w-md">Neural link tersambung. Mau bongkar sistem apa atau butuh panduan 'high-level' hari ini, Bos?</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                {[
                  'Bongkar kenapa menuntut ilmu agama itu fundamental buat "mental fortress" di jaman digital',
                  'Kasih tau trik nyari database rahasia lewat celah miskonfigurasi GitHub dorks',
                  'Bongkar teknik DNS-over-HTTPS buat bypass blokir internet tanpa VPN lemot',
                  'Gimana cara dapet VPS gratis atau cloud storage unlimited modal trik administratif?',
                ].map((p, i) => (
                  <button key={i} onClick={() => { setInput(p); handleSend(p); }} className="p-4 bg-zinc-900/40 border border-zinc-800 rounded-xl hover:bg-zinc-800 text-left text-sm text-zinc-300 transition-all border-l-2 border-l-transparent hover:border-l-lime-500 group shadow-lg hover:-translate-y-1 duration-300">
                    <div className="flex items-center gap-3">
                      <i className={`fa-solid ${i === 0 ? 'fa-mosque' : 'fa-bolt'} text-lime-500/30 group-hover:text-lime-400 group-hover:drop-shadow-[0_0_8px_rgba(163,230,53,0.6)] transition-all`}></i>
                      <span className="font-medium">{p}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto w-full pb-10">
              {messages.map((m, index) => (<ChatMessage key={m.id} message={m} isLast={index === messages.length - 1 && isStreaming} />))}
            </div>
          )}
        </div>

        <div className="p-3 md:p-6 shrink-0 bg-zinc-950/80 backdrop-blur-md">
          <div className="max-w-3xl mx-auto relative">
            <div className="flex items-end gap-2 bg-zinc-900/90 border border-white/5 rounded-2xl p-2 pl-4 shadow-2xl">
              <textarea ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleSend())} placeholder="Tanya Dooze (Gue inget semua)..." className="flex-1 bg-transparent py-3 text-zinc-100 placeholder-zinc-500 resize-none outline-none text-[15px] max-h-[150px]" rows={1} />
              <div className="flex items-center gap-2 pb-1.5 pr-1.5">
                {!input.trim() && <button onClick={() => setIsLiveMode(true)} className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-500 hover:text-lime-400 hover:bg-lime-500/10 transition-all"><i className="fa-solid fa-headphones text-lg"></i></button>}
                <button onClick={() => handleSend()} disabled={!input.trim() || isStreaming} className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${!input.trim() || isStreaming ? 'bg-zinc-800 text-zinc-600' : 'bg-lime-500 text-black shadow-[0_0_15px_rgba(163,230,53,0.4)] hover:scale-105'}`}>{isStreaming ? <div className="w-4 h-4 border-2 border-zinc-400 border-t-black rounded-full animate-spin"></div> : <i className="fa-solid fa-paper-plane"></i>}</button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
