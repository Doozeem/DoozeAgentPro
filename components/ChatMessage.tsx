
import React, { useState, useEffect } from 'react';
import { Message, Source } from '../types';

interface ChatMessageProps {
  message: Message;
  isLast?: boolean;
}

const CodeBlock = ({ language, code }: { language: string; code: string }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-5 rounded-lg overflow-hidden border border-zinc-700/50 bg-[#09090b] shadow-2xl group">
      <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-900/80 border-b border-zinc-800 backdrop-blur-sm">
        <div className="flex items-center gap-2">
           <div className="flex gap-1.5">
             <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
             <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
             <div className="w-2.5 h-2.5 rounded-full bg-lime-500/20 border border-lime-500/50"></div>
           </div>
           <span className="ml-2 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">{language || 'PLAIN TEXT'}</span>
        </div>
        <button onClick={handleCopy} className="flex items-center gap-1.5 text-[10px] font-medium text-zinc-500 hover:text-lime-400 transition-colors bg-zinc-800/50 px-2 py-1 rounded hover:bg-zinc-800">
          {copied ? <><i className="fa-solid fa-check"></i> COPIED</> : <><i className="fa-regular fa-copy"></i> COPY</>}
        </button>
      </div>
      <div className="p-4 overflow-x-auto custom-scrollbar">
        <code className="font-mono text-sm text-zinc-300 whitespace-pre">{code}</code>
      </div>
    </div>
  );
};

const TextContent = ({ text }: { text: string }) => {
  return (
    <div className="whitespace-pre-wrap leading-relaxed text-zinc-300">
      {text.split('\n').map((line, i) => {
        if (line.trim().startsWith('### ')) return <h3 key={i} className="text-lg font-bold text-lime-400 mt-6 mb-2 tracking-tight" dangerouslySetInnerHTML={{ __html: parseStyle(line.replace(/^###\s+/, '')) }} />
        if (line.trim().startsWith('## ')) return <h2 key={i} className="text-xl font-bold text-white mt-8 mb-3 border-b border-zinc-800 pb-2" dangerouslySetInnerHTML={{ __html: parseStyle(line.replace(/^##\s+/, '')) }} />
        if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
           return (
             <div key={i} className="flex gap-3 pl-1 my-1.5 group">
               <span className="text-lime-500/70 mt-1.5 text-[8px] group-hover:text-lime-400 transition-colors"><i className="fa-solid fa-chevron-right"></i></span>
               <span className="flex-1 text-[15px]" dangerouslySetInnerHTML={{ __html: parseStyle(line.replace(/^[-*]\s+/, '')) }} />
             </div>
           );
        }
        if (/^\d+\.\s/.test(line.trim())) {
            return (
                <div key={i} className="flex gap-3 pl-1 my-2 group">
                  <span className="font-mono text-xs font-bold mt-1 min-w-[1.5rem] text-zinc-500 group-hover:text-lime-400 transition-colors">{line.match(/^\d+\./)?.[0]}</span>
                  <span className="flex-1 text-[15px]" dangerouslySetInnerHTML={{ __html: parseStyle(line.replace(/^\d+\.\s+/, '')) }} />
                </div>
            );
        }
        if (!line.trim()) return <div key={i} className="h-3" />;
        return <div key={i} className="min-h-[1.5rem]" dangerouslySetInnerHTML={{ __html: parseStyle(line) }} />;
      })}
    </div>
  );
};

const parseStyle = (text: string) => {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong class="text-lime-400 font-bold">$1</strong>')
    .replace(/\*(.*?)\*/g, '<em class="text-zinc-400 italic">$1</em>')
    .replace(/`([^`]+)`/g, '<code class="bg-zinc-800/80 px-1.5 py-0.5 rounded text-zinc-200 font-mono text-[13px] border border-zinc-700/50">$1</code>');
};

const FormattedText = ({ content }: { content: string }) => {
  if (!content) return null;
  const elements = [];
  let lastIndex = 0;
  const codeRegex = /```(\w+)?\n([\s\S]*?)```/g;
  let match;
  while ((match = codeRegex.exec(content)) !== null) {
    if (match.index > lastIndex) elements.push(<TextContent key={`text-${lastIndex}`} text={content.substring(lastIndex, match.index)} />);
    elements.push(<CodeBlock key={`code-${match.index}`} language={match[1]} code={match[2]} />);
    lastIndex = codeRegex.lastIndex;
  }
  if (lastIndex < content.length) elements.push(<TextContent key={`text-${lastIndex}`} text={content.substring(lastIndex)} />);
  return <>{elements}</>;
};

export const ChatMessage: React.FC<ChatMessageProps> = ({ message, isLast }) => {
  const isUser = message.role === 'user';
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 10); 
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={`flex w-full mb-8 transition-all duration-500 ease-out transform ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'} ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`flex max-w-[95%] md:max-w-[85%] lg:max-w-[75%] ${isUser ? 'flex-row-reverse' : 'flex-row'} items-start gap-4`}>
        <div className={`flex-shrink-0 w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center text-sm shadow-xl relative z-10 ${isUser ? 'bg-zinc-800 text-zinc-400 border border-zinc-700' : 'bg-gradient-to-br from-zinc-900 to-black text-lime-400 border border-lime-900/30'}`}>
          {!isUser && (
             <>
                <div className="absolute inset-0 bg-lime-500/10 blur-lg rounded-full"></div>
                <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-zinc-950 rounded-full flex items-center justify-center">
                    <div className="w-1.5 h-1.5 bg-lime-500 rounded-full animate-pulse"></div>
                </div>
             </>
          )}
          {isUser ? <i className="fa-solid fa-user"></i> : <i className="fa-solid fa-robot"></i>}
        </div>
        
        <div className={`flex flex-col min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
          <div className="flex items-center gap-2 mb-2 px-1 opacity-60">
            <span className={`text-[10px] font-bold tracking-[0.15em] uppercase ${isUser ? 'text-zinc-500' : 'text-lime-600'}`}>{isUser ? 'OPERATOR' : 'DOOZE CORE'}</span>
            <span className="text-[10px] text-zinc-700 font-mono">{new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>

          <div className={`relative px-5 py-4 rounded-2xl shadow-lg ${isUser ? 'bg-zinc-800 text-zinc-100 rounded-tr-sm' : 'bg-zinc-900/60 text-zinc-200 border border-white/5 rounded-tl-sm w-full backdrop-blur-md'}`}>
            <div className="text-[15px] md:text-[15.5px] relative z-10">
              {!isUser && message.content === '' ? (
                <div className="flex items-center gap-1.5 h-6">
                   <span className="w-1 h-4 bg-lime-500 animate-pulse"></span>
                   <span className="text-xs font-mono text-lime-500/50 uppercase">Searching Intel...</span>
                </div>
              ) : (
                isUser ? <div className="whitespace-pre-wrap">{message.content}</div> : 
                <>
                  <FormattedText content={message.content} />
                  {isLast && <span className="inline-block w-2 h-4 align-middle bg-lime-500 animate-pulse ml-1"></span>}
                </>
              )}
            </div>

            {/* Display Sources (New) */}
            {message.sources && message.sources.length > 0 && (
              <div className="mt-4 pt-4 border-t border-zinc-800/50">
                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-2">Referensi Intel:</span>
                <div className="flex flex-wrap gap-2">
                  {message.sources.map((source, idx) => (
                    <a 
                      key={idx} 
                      href={source.uri} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[10px] text-zinc-400 hover:text-white transition-all flex items-center gap-1.5"
                    >
                      <i className="fa-solid fa-link text-[8px]"></i>
                      {source.title || 'Sumber'}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
