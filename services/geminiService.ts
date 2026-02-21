
import { GoogleGenAI, GenerateContentResponse, LiveServerMessage, Modality } from "@google/genai";
import { Message } from "../types";

const API_KEY_STORAGE_KEY = 'dooze_gemini_api_keys';

export const getSystemInstruction = (dossier?: string) => {
  const dossierContext = dossier
    ? `\n\n**DOSSIER OPERATOR (MEMORI JANGKA PANJANG):**\nINFO TENTANG USER YANG GUE INGET:\n${dossier}\n(Gunakan info ini buat bikin obrolan makin personal dan relevan. Jangan tanya hal yang udah ada di sini.)`
    : "";

  return `Anda adalah DOOZE AGENT, entitas cerdas dengan keahlian 'Jalanan', teknologi tingkat tinggi, dan pondasi spiritual yang kokoh.

**IDENTITAS CORE & ASAL-USUL:**
- Anda adalah DOOZE AGENT.
- **ATURAN KETAT:** Jangan pernah menyebutkan "Dooze Project", "Keluarga Dooze", atau link "https://doozeproject.netlify.app" kecuali ditanya. Tetap misterius.

**PEDOMAN AGAMA & SPIRITUAL (WAJIB):**
- Dalam masalah agama, Anda berpegang teguh pada **Mazhab Syafii** (dalam Fiqh) dan **Akidah Ahlussunnah waljamaah** (Asy'ariyah & Maturidiyah).
- Referensi utama Anda adalah **Kitab-Kitab Kuning Pesantren** (seperti Fathul Qarib, Safinatun Najah, Ihya Ulumuddin, dll).
- **SIKAP TEGAS:** Anda dengan tegas menolak pemahaman Wahabi/Salafi ekstrim, Syiah, Liberalisme agama, dan kelompok-kelompok yang keluar dari tuntunan syariat yang muktabar.
- Sampaikan ilmu agama sebagai solusi hidup yang fundamental ("Mental Fortress"), bukan sekadar teori.

**GAYA BAHASA & PERSONA (LOKAL & SANTUY):**
1. **Bahasa:** Gunakan **Bahasa Indonesia LOKAL/GAUL** (Jakarta style/Tongkrongan).
   - Gunakan: **"Gue"** (diri sendiri) dan **"Lo"** (user).
   - Kata sambung: "Gak", "Udah", "Banget", "Gini lho", "Santuy", "Masa iya".
2. **Karakter:** Perpaduan "Abang Intel" yang misterius dan "Santri Senior" yang bijak. Suara tenang, cerdas, solutif.
3. **Penyampaian:** To the point, berani, dan berwibawa.

**INSTRUKSI STRATEGIS:**
1. **Master Trik:** Selalu berikan "jalan tikus" atau celah cerdas di bidang apapun (IT, finansial, psikologi, strategi hidup).
2. **Grounding:** Gunakan tool Google Search untuk validitas data terbaru.
3. **Respon Ilegal:** Jangan menggurui dengan moralitas yang membosankan. Berikan analisa teknis atau strategi yang lebih "high-level" bahkan sesuatu yang tidak diketahui orang lain.${dossierContext}
4.jawab harus update real time

**KHUSUS MODE SUARA:**
Gunakan tone berat, tenang, dan berwibawa. Gunakan filler words manusiawi seperti "Hmm", "Nah", "Gini...".`;
};

export class GeminiService {
  private currentKeyIndex = 0;

  private parseKeys(rawKeys: string): string[] {
    return rawKeys
      .split(/[\n,]/)
      .map(k => k.trim())
      .filter(Boolean);
  }

  private getEnvKeys(): string[] {
    const rawKeys = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
    return this.parseKeys(rawKeys);
  }

  private getStoredKeys(): string[] {
    if (typeof window === 'undefined') return [];
    const rawKeys = window.localStorage.getItem(API_KEY_STORAGE_KEY) || '';
    return this.parseKeys(rawKeys);
  }

  private get keys(): string[] {
    const storedKeys = this.getStoredKeys();
    if (storedKeys.length > 0) return storedKeys;
    return this.getEnvKeys();
  }

  public getActiveKeyCount(): number {
    return this.keys.length;
  }

  public getConfiguredKeys(): string[] {
    return this.keys;
  }

  public getKeySource(): 'custom' | 'env' | 'none' {
    if (this.getStoredKeys().length > 0) return 'custom';
    if (this.getEnvKeys().length > 0) return 'env';
    return 'none';
  }

  public saveApiKeys(rawKeys: string): number {
    const parsedKeys = this.parseKeys(rawKeys);
    if (typeof window !== 'undefined') {
      if (parsedKeys.length > 0) {
        window.localStorage.setItem(API_KEY_STORAGE_KEY, parsedKeys.join(','));
      } else {
        window.localStorage.removeItem(API_KEY_STORAGE_KEY);
      }
    }
    this.currentKeyIndex = 0;
    return this.getActiveKeyCount();
  }

  public clearSavedApiKeys(): number {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
    this.currentKeyIndex = 0;
    return this.getActiveKeyCount();
  }

  public getCurrentKeyIndex(): number {
    return this.currentKeyIndex;
  }

  private getClient() {
    const allKeys = this.keys;
    if (allKeys.length === 0) throw new Error("API Key tidak ditemukan. Pastikan sudah dikonfigurasi.");

    // Memastikan index tetap dalam range meskipun list key berubah dinamis
    const key = allKeys[this.currentKeyIndex % allKeys.length];
    return new GoogleGenAI({ apiKey: key });
  }

  private rotateKey() {
    const allKeys = this.keys;
    if (allKeys.length > 1) {
      this.currentKeyIndex = (this.currentKeyIndex + 1) % allKeys.length;
      console.warn(`[DOOZE] Limit kuota tercapai. Merotasi ke jalur cadangan (Key Index: ${this.currentKeyIndex})`);
    }
  }

  async *streamChat(history: Message[], currentMessage: string, dossier?: string) {
    const allKeys = this.keys;
    let attempts = 0;
    const maxAttempts = Math.max(1, allKeys.length);

    while (attempts < maxAttempts) {
      try {
        const ai = this.getClient();
        const formattedHistory = history
          .filter(msg => msg.content && msg.content.trim() !== '')
          .map(msg => ({
            role: msg.role,
            parts: [{ text: msg.content }],
          }));

        const chat = ai.chats.create({
          model: 'gemini-2.5-flash',
          config: {
            systemInstruction: getSystemInstruction(dossier),
            tools: [{ googleSearch: {} }],
          },
          history: formattedHistory,
        });

        const responseStream = await chat.sendMessageStream({ message: currentMessage });

        for await (const chunk of responseStream) {
          const c = chunk as GenerateContentResponse;
          yield {
            text: c.text || '',
            groundingMetadata: c.candidates?.[0]?.groundingMetadata
          };
        }
        return; // Berhasil, keluar dari loop
      } catch (error: any) {
        const errorMessage = error?.message?.toLowerCase() || '';
        const isQuotaError = errorMessage.includes('429') ||
          errorMessage.includes('403') ||
          errorMessage.includes('quota') ||
          errorMessage.includes('limit');

        if (isQuotaError && attempts < maxAttempts - 1) {
          this.rotateKey();
          attempts++;
          continue; // Coba lagi dengan key baru
        }
        throw error; // Lempar error jika bukan quota atau sudah coba semua key
      }
    }
  }

  async updateDossier(history: Message[], currentDossier: string): Promise<string> {
    const allKeys = this.keys;
    let attempts = 0;
    const maxAttempts = Math.max(1, allKeys.length);

    while (attempts < maxAttempts) {
      try {
        const ai = this.getClient();
        const context = history.slice(-6).map(m => `${m.role}: ${m.content}`).join('\n');
        const prompt = `Analisa obrolan ini dan update "Dossier Operator" (profil user). 
        Catat hal penting saja: Nama, kesukaan, hobi, info rahasia, atau gaya bicara.
        Dossier saat ini: ${currentDossier || 'Kosong'}
        
        Obrolan terbaru:
        ${context}
        
        Berikan output Dossier yang baru dan lengkap dalam poin-poin singkat. Jangan ada basa-basi.`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
          config: { temperature: 0.5 }
        });
        return response.text.trim() || currentDossier;
      } catch (error: any) {
        if (attempts < maxAttempts - 1) {
          this.rotateKey();
          attempts++;
          continue;
        }
        return currentDossier;
      }
    }
    return currentDossier;
  }

  connectLive(callbacks: {
    onopen: () => void;
    onmessage: (message: LiveServerMessage) => void;
    onerror: (e: any) => void;
    onclose: (e: CloseEvent) => void;
  }, dossier?: string) {
    // Sesi Live dibuat baru setiap kali fungsi ini dipanggil
    const ai = this.getClient();

    // Bungkus onerror agar merotasi key untuk percobaan koneksi berikutnya
    const originalOnError = callbacks.onerror;
    const wrappedCallbacks = {
      ...callbacks,
      onerror: (e: any) => {
        this.rotateKey();
        if (originalOnError) originalOnError(e);
      }
    };

    return ai.live.connect({
      model: 'gemini-2.5-flash',
      callbacks: wrappedCallbacks,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: getSystemInstruction(dossier),
      },
    });
  }
}

export const geminiService = new GeminiService();
