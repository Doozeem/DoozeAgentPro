import React, { useEffect, useMemo, useState } from 'react';
import { geminiService } from '../services/geminiService';

interface ApiSettingsPageProps {
  onClose: () => void;
  onSaved: (count: number) => void;
}

const parseKeys = (raw: string): string[] =>
  raw
    .split(/[\n,]/)
    .map((key) => key.trim())
    .filter(Boolean);

export const ApiSettingsPage: React.FC<ApiSettingsPageProps> = ({ onClose, onSaved }) => {
  const [keysInput, setKeysInput] = useState('');
  const [activeSource, setActiveSource] = useState<'custom' | 'env' | 'none'>('none');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setKeysInput(geminiService.getConfiguredKeys().join('\n'));
    setActiveSource(geminiService.getKeySource());
  }, []);

  const parsedCount = useMemo(() => parseKeys(keysInput).length, [keysInput]);

  const handleSave = () => {
    const count = geminiService.saveApiKeys(keysInput);
    setActiveSource(geminiService.getKeySource());
    setFeedback(`Tersimpan. ${count} key aktif untuk rotasi.`);
    onSaved(count);
  };

  const handleReset = () => {
    const count = geminiService.clearSavedApiKeys();
    setKeysInput(geminiService.getConfiguredKeys().join('\n'));
    const source = geminiService.getKeySource();
    setActiveSource(source);
    setFeedback(source === 'env' ? `Pengaturan custom dihapus. ${count} key aktif dari .env.` : 'Pengaturan custom dihapus. Belum ada key aktif.');
    onSaved(count);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-2xl bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Pengaturan API Key</h2>
            <p className="text-xs text-zinc-500 mt-1">Masukkan banyak key, dipisah koma atau baris baru.</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white"
            title="Tutup"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase tracking-wider">Sumber Aktif</p>
              <p className="text-lime-400 font-semibold mt-1">{activeSource === 'custom' ? 'Custom (Settings)' : activeSource === 'env' ? '.env' : 'Belum Ada'}</p>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase tracking-wider">Key Terdeteksi</p>
              <p className="text-white font-semibold mt-1">{geminiService.getActiveKeyCount()} key</p>
            </div>
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3">
              <p className="text-zinc-500 uppercase tracking-wider">Siap Disimpan</p>
              <p className="text-white font-semibold mt-1">{parsedCount} key</p>
            </div>
          </div>

          <textarea
            value={keysInput}
            onChange={(e) => {
              setKeysInput(e.target.value);
              setFeedback('');
            }}
            placeholder={`AIza...\nAIza...\nAIza...`}
            rows={8}
            className="w-full bg-zinc-900/80 border border-zinc-800 rounded-xl p-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-lime-500/50"
          />

          {feedback && <p className="text-xs text-lime-400">{feedback}</p>}

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-lime-500 text-black text-sm font-semibold hover:brightness-95"
            >
              Simpan Key Custom
            </button>
            <button
              onClick={handleReset}
              className="px-4 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 text-sm hover:bg-zinc-800"
            >
              Reset ke .env
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 text-sm hover:bg-zinc-800"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
