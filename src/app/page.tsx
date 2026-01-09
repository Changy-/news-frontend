'use client';

import React, { useCallback, useEffect, useState, useRef } from 'react';
import { fetchNews, Article, API_URL } from '@/lib/api';
import { Visualizer } from '@/components/Visualizer';

enum ConnectionStatus {
    DISCONNECTED = "Disconnected",
    CONNECTING = "Connecting",
    CONNECTED = "Connected",
    ERROR = "Error"
}

export default function Home() {
    const [articles, setArticles] = useState<Article[]>([]);
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
    const [lastSelectedArticle, setLastSelectedArticle] = useState<Article | null>(null);


    // Ref for audio element
    const audioRef = useRef<HTMLAudioElement | null>(null);

    // Browser speech synthesis effect removed


    // Voice selection helper removed

    const stopAllAudio = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        setIsSpeaking(false);
        setActiveStoryId(null);
    }, []);

    const connectToVoiceAssistant = async () => {
        // Simulate connection for the UI state
        setStatus(ConnectionStatus.CONNECTING);
        setTimeout(() => {
            setStatus(ConnectionStatus.CONNECTED);
        }, 1000);
    };

    const handleListenToStory = async (article: Article, index: number) => {
        setLastSelectedArticle(article);
        // Generate a pseudo-ID if not available, or use generic
        const storyId = `story-${index}`;


        if (activeStoryId === storyId && isSpeaking) {
            stopAllAudio();
            return;
        }

        stopAllAudio();
        setActiveStoryId(storyId);
        setIsSpeaking(true);

        try {
            const response = await fetch(`${API_URL}/speak`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: `${article.title}. ${article.summary}` })
            });

            if (!response.ok) throw new Error('Speech generation failed');

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audioRef.current = audio;

            audio.onended = () => {
                setIsSpeaking(false);
                setActiveStoryId(null);
                URL.revokeObjectURL(url);
            };

            audio.play();
        } catch (error) {
            console.error("Speech error:", error);
            setIsSpeaking(false);
            setActiveStoryId(null);
        }
    };

    // Speech Recognition setup
    useEffect(() => {
        if (typeof window !== 'undefined' && (window as any).webkitSpeechRecognition) {
            const SpeechRecognition = (window as any).webkitSpeechRecognition;
            const recognition = new SpeechRecognition();
            recognition.continuous = true;
            recognition.interimResults = false;
            recognition.lang = 'en-US';

            recognition.onresult = async (event: any) => {
                const transcript = event.results[event.results.length - 1][0].transcript;
                console.log("Heard:", transcript);

                if (status === ConnectionStatus.CONNECTED && lastSelectedArticle) {
                    // BARGE-IN: Stop current speech immediately when user starts talking
                    stopAllAudio();

                    try {
                        setIsSpeaking(true);
                        // Multimodal Voice Chat (One step for lower latency)
                        const response = await fetch(`${API_URL}/voice-chat`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                content: lastSelectedArticle.original_content,
                                query: transcript
                            })
                        });

                        if (!response.ok) throw new Error('Voice chat failed');

                        const blob = await response.blob();
                        const url = URL.createObjectURL(blob);
                        const audio = new Audio(url);
                        audioRef.current = audio;
                        audio.onended = () => {
                            setIsSpeaking(false);
                            URL.revokeObjectURL(url);
                        };
                        audio.play();
                    } catch (err) {
                        console.error("Chat error:", err);
                        setIsSpeaking(false);
                    }
                }
            };

            recognition.onerror = (event: any) => {
                console.error("Speech recognition error:", event.error);
                if (event.error === 'not-allowed') {
                    setStatus(ConnectionStatus.ERROR);
                }
            };

            recognition.onend = () => {
                // Restart recognition if we are still in CONNECTED status
                if (status === ConnectionStatus.CONNECTED) {
                    try {
                        recognition.start();
                    } catch (e) {
                        // Ignore if already started
                    }
                }
            };

            if (status === ConnectionStatus.CONNECTED) {
                try {
                    recognition.start();
                } catch (e) { }
            }

            return () => {
                recognition.stop();
            };
        }
    }, [status, lastSelectedArticle]);

    const toggleConnection = () => {
        if (status === ConnectionStatus.CONNECTED || status === ConnectionStatus.CONNECTING) {
            setStatus(ConnectionStatus.DISCONNECTED);
            stopAllAudio();
        } else {
            connectToVoiceAssistant();
        }
    };

    useEffect(() => {
        const init = async () => {
            try {
                const data = await fetchNews();
                setArticles(data);
            } catch (err) {
                console.error("Failed to load news", err);
            } finally {
                setLoading(false);
            }
        };
        init();

        return () => {
            stopAllAudio();
        }
    }, [stopAllAudio]);

    return (
        <div className="min-h-screen pb-24 text-slate-200">
            <header className="sticky top-0 z-50 glass px-6 py-4 flex justify-between items-center shadow-lg border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center font-black text-white text-xl shadow-green-500/20 shadow-lg">TC</div>
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-white">News Assistant</h1>
                        <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Powered by Gemini & OpenAI</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${status === ConnectionStatus.CONNECTED ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                        status === ConnectionStatus.CONNECTING ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 animate-pulse' :
                            'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}>
                        <span className={`w-2 h-2 rounded-full ${status === ConnectionStatus.CONNECTED ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' :
                            status === ConnectionStatus.CONNECTING ? 'bg-yellow-500' : 'bg-slate-600'
                            }`}></span>
                        {status}
                    </div>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-6 pt-10">
                <div className="mb-10 text-center md:text-left">
                    <h2 className="text-4xl font-extrabold mb-3 text-white">Daily Digest</h2>
                    <p className="text-slate-400 text-lg max-w-2xl">Fresh news from TechCrunch. Click any story to hear the summary and discuss it with AI.</p>
                </div>

                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {[...Array(6)].map((_, i) => (
                            <div key={i} className="glass rounded-3xl h-72 animate-pulse p-6">
                                <div className="h-4 bg-slate-700 rounded w-1/4 mb-4"></div>
                                <div className="h-8 bg-slate-700 rounded w-3/4 mb-6"></div>
                                <div className="h-4 bg-slate-700 rounded w-full mb-2"></div>
                                <div className="h-4 bg-slate-700 rounded w-2/3"></div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {articles.map((item, index) => {
                            const storyId = `story-${index}`;
                            return (
                                <button
                                    key={index}
                                    className={`group glass p-7 rounded-3xl news-card-hover transition-all text-left relative overflow-hidden flex flex-col h-full border-2 ${activeStoryId === storyId
                                        ? 'border-sky-500 bg-sky-500/5 ring-4 ring-sky-500/10'
                                        : 'border-white/5 hover:border-sky-500/30'
                                        }`}
                                    onClick={() => handleListenToStory(item, index)}
                                >
                                    <div className="flex justify-between items-center mb-5">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-sky-400 bg-sky-400/10 px-2.5 py-1 rounded-lg">TechCrunch</span>
                                        {activeStoryId === storyId && isSpeaking && (
                                            <div className="flex gap-0.5">
                                                <div className="w-1 h-3 bg-sky-400 animate-bounce"></div>
                                                <div className="w-1 h-4 bg-sky-400 animate-bounce [animation-delay:-0.2s]"></div>
                                                <div className="w-1 h-2 bg-sky-400 animate-bounce [animation-delay:-0.4s]"></div>
                                            </div>
                                        )}
                                    </div>
                                    <h3 className={`text-xl font-bold mb-4 leading-tight transition-colors ${activeStoryId === storyId ? 'text-sky-300' : 'text-white group-hover:text-sky-200'}`}>
                                        {item.title}
                                    </h3>
                                    <p className="text-slate-400 text-sm line-clamp-4 leading-relaxed flex-grow">
                                        {item.summary}
                                    </p>

                                    <div className="mt-6 pt-6 border-t border-white/5 flex items-center justify-between">
                                        <div className={`flex items-center gap-2 text-sm font-bold ${activeStoryId === storyId ? 'text-sky-400' : 'text-slate-500 group-hover:text-sky-400'}`}>
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${activeStoryId === storyId ? 'bg-sky-500 text-white shadow-lg shadow-sky-500/20' : 'bg-slate-800'}`}>
                                                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" /></svg>
                                            </div>
                                            {activeStoryId === storyId && isSpeaking ? 'Speaking...' : 'Listen Summary'}
                                        </div>
                                        <a
                                            href={item.link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                                        </a>
                                    </div>
                                </button>
                            )
                        })}
                    </div>
                )}
            </main>

            <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-full max-w-2xl px-6 z-50">
                <div className={`glass rounded-[2rem] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] transition-all border-2 ${status === ConnectionStatus.CONNECTED ? 'border-sky-500/50 bg-slate-900/95' : 'border-slate-700 bg-slate-900/80'
                    }`}>
                    <div className="flex items-center justify-between gap-6">
                        <div className="flex items-center gap-5 flex-1">
                            <div className="relative">
                                {(status === ConnectionStatus.CONNECTED) && (
                                    <div className="absolute -inset-2 bg-sky-500/20 rounded-full pulse-animation"></div>
                                )}
                                <button
                                    onClick={toggleConnection}
                                    className={`relative z-10 w-16 h-16 rounded-2xl flex items-center justify-center transition-all shadow-xl active:scale-95 ${status === ConnectionStatus.CONNECTED ? 'bg-sky-500 hover:bg-sky-600' : 'bg-slate-700 hover:bg-slate-600'
                                        }`}
                                >
                                    {status === ConnectionStatus.CONNECTED ? (
                                        <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                                    ) : (
                                        <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 20 20"><path d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4z" /><path d="M10 18a7 7 0 007-7h-2a5 5 0 01-10 0H3a7 7 0 007 7z" /></svg>
                                    )}
                                </button>
                            </div>

                            <div className="flex-1 overflow-hidden">
                                <div className="flex items-center gap-2 mb-1">
                                    <p className="text-sm font-black text-white uppercase tracking-wider">
                                        {status === ConnectionStatus.CONNECTED ? "Assistant Online" : "Voice Assistant"}
                                    </p>
                                    {status === ConnectionStatus.CONNECTED && (
                                        <span className="flex h-2 w-2 rounded-full bg-green-500 animate-pulse"></span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3">
                                    <Visualizer isActive={isSpeaking} color={isSpeaking ? '#22c55e' : '#38bdf8'} />
                                    <span className="text-xs text-slate-400 font-bold truncate">
                                        {isSpeaking ? "Broadcasting summary..." : status === ConnectionStatus.CONNECTED ? "Voice Mode Active" : "Click a card to hear it read aloud"}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {status === ConnectionStatus.CONNECTED && (
                            <button
                                onClick={stopAllAudio}
                                className="bg-slate-800 hover:bg-red-500/20 hover:text-red-400 text-slate-300 px-5 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all border border-slate-700 hover:border-red-500/30"
                            >
                                Mute
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
