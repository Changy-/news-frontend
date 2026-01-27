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
    const [currentArticleIndex, setCurrentArticleIndex] = useState<number>(-1);
    const [voiceStatus, setVoiceStatus] = useState<string>("");

    // Ref for audio element
    const audioRef = useRef<HTMLAudioElement | null>(null);
    // Ref to prevent duplicate connection attempts (synchronous check)
    const isConnectingRef = useRef(false);

    const showStatus = (msg: string) => {
        setVoiceStatus(msg);
        setTimeout(() => setVoiceStatus(""), 3000);
    };

    const stopAllAudio = useCallback(() => {
        // Stop any audio element currently playing
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        // Also cancel any browser speech synthesis (used by ArticleCard)
        if (typeof window !== 'undefined' && window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }
        setIsSpeaking(false);
        setActiveStoryId(null);
    }, []);

    const connectToVoiceAssistant = async () => {
        console.log("DEBUG: connectToVoiceAssistant called");
        console.log("DEBUG: articles.length =", articles.length);

        // Guard: Prevent duplicate connection attempts (use ref for synchronous check)
        if (isConnectingRef.current) {
            console.log("DEBUG: Already connecting, ignoring duplicate call");
            return;
        }
        isConnectingRef.current = true;

        setStatus(ConnectionStatus.CONNECTING);

        try {
            // Trigger proactive greeting
            console.log("DEBUG: Calling /speak for greeting...");
            const response = await fetch(`${API_URL}/speak`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: "Hi! I'm your News Assistant. I've fetched the latest stories from TechCrunch. I'll start reading them now." })
            });

            console.log("DEBUG: /speak response status =", response.status);

            if (response.ok) {
                const blob = await response.blob();
                console.log("DEBUG: Got audio blob, size =", blob.size);
                const url = URL.createObjectURL(blob);
                const audio = new Audio(url);
                audioRef.current = audio;
                setIsSpeaking(true);

                audio.onerror = (e) => {
                    console.error("DEBUG: Audio playback error", e);
                };

                audio.onended = () => {
                    console.log("DEBUG: Greeting audio ended");
                    setIsSpeaking(false);
                    URL.revokeObjectURL(url);

                    // Auto-Start: Begin reading first article after greeting
                    console.log("DEBUG: Starting auto-play timer, articles.length =", articles.length);
                    setTimeout(() => {
                        console.log("DEBUG: Auto-play timer fired, articles.length =", articles.length);
                        if (articles.length > 0) {
                            console.log("DEBUG: Calling handleListenToStory for article 0");
                            handleListenToStory(articles[0], 0);
                        } else {
                            console.log("DEBUG: No articles available yet");
                        }
                    }, 2000);
                };

                console.log("DEBUG: Calling audio.play()");
                audio.play().catch(e => console.error("DEBUG: Play failed", e));
            } else {
                console.error("DEBUG: /speak failed with status", response.status);
            }
        } catch (e) {
            console.error("DEBUG: Greeting failed", e);
        }

        setTimeout(() => {
            setStatus(ConnectionStatus.CONNECTED);
        }, 800);
    };

    const handleListenToStory = async (article: Article, index: number) => {
        setLastSelectedArticle(article);
        setCurrentArticleIndex(index);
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

                // Auto-Next: Wait 3 seconds for potential follow-up, then move to next article
                setTimeout(() => {
                    const nextIndex = index + 1;
                    if (nextIndex < articles.length && status === ConnectionStatus.CONNECTED) {
                        // Small transition announcement - use audioRef to track it
                        setIsSpeaking(true);
                        fetch(`${API_URL}/speak`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ text: "Next story." })
                        }).then(res => res.blob()).then(blob => {
                            const transUrl = URL.createObjectURL(blob);
                            const transitionAudio = new Audio(transUrl);
                            audioRef.current = transitionAudio; // Track it so stopAllAudio can stop it
                            transitionAudio.onended = () => {
                                URL.revokeObjectURL(transUrl);
                                handleListenToStory(articles[nextIndex], nextIndex);
                            };
                            transitionAudio.play();
                        }).catch(err => {
                            console.error("Transition audio error:", err);
                            // Still try to play next story on error
                            handleListenToStory(articles[nextIndex], nextIndex);
                        });
                    }
                }, 3000);
            };

            audio.play();
        } catch (error) {
            console.error("Speech error:", error);
            setIsSpeaking(false);
            setActiveStoryId(null);
        }
    };

    // Speech Recognition setup - use refs to avoid stale closures
    const recognitionRef = useRef<any>(null);
    const statusRef = useRef(status);
    const articlesRef = useRef(articles);
    const currentArticleIndexRef = useRef(currentArticleIndex);
    const lastSelectedArticleRef = useRef(lastSelectedArticle);

    // Keep refs in sync
    useEffect(() => {
        statusRef.current = status;
    }, [status]);

    useEffect(() => {
        articlesRef.current = articles;
    }, [articles]);

    useEffect(() => {
        currentArticleIndexRef.current = currentArticleIndex;
    }, [currentArticleIndex]);

    useEffect(() => {
        lastSelectedArticleRef.current = lastSelectedArticle;
    }, [lastSelectedArticle]);

    // Initialize recognition once
    useEffect(() => {
        if (typeof window === 'undefined' || !(window as any).webkitSpeechRecognition) {
            console.log("DEBUG: Speech recognition not supported");
            return;
        }

        const SpeechRecognition = (window as any).webkitSpeechRecognition;
        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
            console.log("DEBUG: Recognition started");
        };

        recognition.onresult = async (event: any) => {
            const transcript = event.results[event.results.length - 1][0].transcript.toLowerCase();
            console.log("DEBUG: Heard:", transcript);
            console.log("DEBUG: Current status:", statusRef.current);
            console.log("DEBUG: lastSelectedArticle:", lastSelectedArticleRef.current?.title);
            console.log("DEBUG: currentArticleIndex:", currentArticleIndexRef.current);

            if (statusRef.current !== ConnectionStatus.CONNECTED) {
                console.log("DEBUG: Not connected, ignoring");
                return;
            }

            const arts = articlesRef.current;
            const idx = currentArticleIndexRef.current;

            // HOT COMMAND DETECTION (No LLM)

            // 1. "Start to read news" or "Begin" or "Yes" (if first time)
            if (transcript.includes("start") || transcript.includes("begin") || transcript.includes("read news") ||
                ((transcript.includes("yes") || transcript.includes("sure") || transcript.includes("yeah") || transcript.includes("ok")) && idx === -1)) {
                console.log("CMD: Start News");
                showStatus("Starting News Feed...");
                if (arts.length > 0) {
                    handleListenToStory(arts[0], 0);
                    return;
                }
            }

            // 2. "Next news" or "Skip"
            if (transcript.includes("next") || transcript.includes("skip") || transcript.includes("another")) {
                console.log("CMD: Next News, currentIndex:", idx);
                const nextIndex = idx + 1;
                if (nextIndex < arts.length) {
                    showStatus("Skipping to Next Story...");
                    handleListenToStory(arts[nextIndex], nextIndex);
                    return;
                } else {
                    showStatus("End of News reached.");
                    console.log("End of news reached");
                }
            }

            // 3. "Stop" or "Mute"
            if (transcript.includes("stop") || transcript.includes("mute") || transcript.includes("shut up") || transcript.includes("quiet")) {
                console.log("CMD: Stop");
                showStatus("Assistant Muted.");
                stopAllAudio();
                return;
            }

            // FALLBACK: LLM Chat for follow-up questions
            const article = lastSelectedArticleRef.current;
            if (article) {
                console.log("DEBUG: Sending to LLM for follow-up");
                // BARGE-IN: Stop current speech immediately when user starts talking
                stopAllAudio();

                try {
                    setIsSpeaking(true);
                    const response = await fetch(`${API_URL}/voice-chat`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            content: article.original_content,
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
            } else {
                console.log("DEBUG: No article selected, ignoring voice input");
            }
        };

        recognition.onerror = (event: any) => {
            console.error("Speech recognition error:", event.error);
            if (event.error === 'not-allowed') {
                setStatus(ConnectionStatus.ERROR);
            }
            // Try to restart on other errors
            if (event.error === 'no-speech' || event.error === 'audio-capture') {
                console.log("DEBUG: Restarting after error...");
                setTimeout(() => {
                    if (statusRef.current === ConnectionStatus.CONNECTED) {
                        try { recognition.start(); } catch (e) { }
                    }
                }, 1000);
            }
        };

        recognition.onend = () => {
            console.log("DEBUG: Recognition ended, status:", statusRef.current);
            if (statusRef.current === ConnectionStatus.CONNECTED) {
                console.log("DEBUG: Restarting recognition...");
                setTimeout(() => {
                    try {
                        recognition.start();
                    } catch (e) {
                        console.log("DEBUG: Failed to restart recognition:", e);
                    }
                }, 100);
            }
        };

        return () => {
            console.log("DEBUG: Stopping recognition on cleanup");
            recognition.stop();
        };
    }, []); // Only run once on mount

    // Start/stop recognition based on connection status
    useEffect(() => {
        const recognition = recognitionRef.current;
        if (!recognition) return;

        if (status === ConnectionStatus.CONNECTED) {
            console.log("DEBUG: Status changed to CONNECTED, starting recognition");
            try {
                recognition.start();
            } catch (e) {
                console.log("DEBUG: Recognition already started or failed:", e);
            }
        } else {
            console.log("DEBUG: Status changed to", status, ", stopping recognition");
            try {
                recognition.stop();
            } catch (e) { }
        }
    }, [status]);

    const toggleConnection = () => {
        if (status === ConnectionStatus.CONNECTED || status === ConnectionStatus.CONNECTING) {
            isConnectingRef.current = false; // Reset so user can reconnect later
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

            <main className="max-w-5xl mx-auto px-6 pt-10 relative">
                {/* Start Voice Mode Overlay (Before Connection) */}
                {status === ConnectionStatus.DISCONNECTED && (
                    <div className="fixed inset-0 z-40 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex flex-col items-center justify-center p-10">
                        <div className="max-w-2xl w-full text-center space-y-10">
                            <div className="space-y-6">
                                <div className="w-24 h-24 mx-auto bg-sky-500 rounded-3xl flex items-center justify-center shadow-[0_0_60px_rgba(56,189,248,0.4)]">
                                    <svg className="w-14 h-14 text-white" fill="currentColor" viewBox="0 0 20 20"><path d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4z" /><path d="M10 18a7 7 0 007-7h-2a5 5 0 01-10 0H3a7 7 0 007 7z" /></svg>
                                </div>
                                <h1 className="text-5xl md:text-7xl font-black text-white leading-tight">
                                    Ready for your<br />commute?
                                </h1>
                                <p className="text-slate-400 text-xl md:text-2xl font-medium max-w-xl mx-auto">
                                    Let me read today's tech news to you. Just tap the button below and I'll take care of the rest.
                                </p>
                            </div>

                            <button
                                onClick={connectToVoiceAssistant}
                                className="group relative mx-auto px-12 py-6 bg-sky-500 hover:bg-sky-400 text-white rounded-2xl text-xl font-black uppercase tracking-wider shadow-[0_20px_60px_rgba(56,189,248,0.4)] hover:shadow-[0_30px_80px_rgba(56,189,248,0.6)] transition-all duration-300 transform hover:scale-105 active:scale-95"
                            >
                                <span className="flex items-center gap-4">
                                    <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20"><path d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4z" /><path d="M10 18a7 7 0 007-7h-2a5 5 0 01-10 0H3a7 7 0 007 7z" /></svg>
                                    Start Voice Assistant
                                </span>
                            </button>

                            <div className="pt-10 space-y-4 opacity-60">
                                <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">What you can say</p>
                                <div className="flex flex-wrap justify-center gap-3">
                                    {['"Next story"', '"Tell me more"', '"Stop"'].map((cmd, i) => (
                                        <div key={i} className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-slate-300 font-medium">
                                            {cmd}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Floating Voice Assistant Panel (Connected State) */}
                {status === ConnectionStatus.CONNECTED && (
                    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 animate-in slide-in-from-bottom-8 duration-500">
                        <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.5)] px-6 py-4 flex items-center gap-5">
                            {/* Microphone Icon with Glow */}
                            <div className="relative">
                                <div className={`absolute -inset-2 bg-sky-500/30 rounded-full blur-lg transition-opacity ${isSpeaking ? 'opacity-100 animate-pulse' : 'opacity-50'}`}></div>
                                <div className="relative w-12 h-12 bg-sky-600 rounded-xl flex items-center justify-center">
                                    <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4z" />
                                        <path d="M10 18a7 7 0 007-7h-2a5 5 0 01-10 0H3a7 7 0 007 7z" />
                                    </svg>
                                </div>
                            </div>

                            {/* Status Text */}
                            <div className="flex-1 min-w-[200px]">
                                <h3 className="text-white font-bold text-sm uppercase tracking-wide">Voice Assistant</h3>
                                <p className="text-slate-400 text-sm">
                                    {isSpeaking
                                        ? `Playing: ${articles[currentArticleIndex]?.title?.slice(0, 40)}...`
                                        : voiceStatus || "Click a card to hear it read aloud"
                                    }
                                </p>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-2">
                                {/* Mute Button */}
                                <button
                                    onClick={() => {
                                        stopAllAudio();
                                        showStatus("Muted");
                                    }}
                                    className="p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors text-slate-400 hover:text-white"
                                    title="Mute"
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                                    </svg>
                                </button>
                                {/* Exit Button */}
                                <button
                                    onClick={() => {
                                        stopAllAudio();
                                        isConnectingRef.current = false; // Reset so user can reconnect later
                                        setStatus(ConnectionStatus.DISCONNECTED);
                                    }}
                                    className="p-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 transition-colors text-red-400 hover:text-red-300"
                                    title="Exit Voice Mode"
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        {/* Voice Commands Hint */}
                        <div className="mt-3 flex justify-center gap-2 opacity-60">
                            {['"Next"', '"Stop"', '"Tell me more"'].map((cmd, i) => (
                                <span key={i} className="text-xs text-slate-500 bg-slate-800/50 px-2 py-1 rounded">
                                    {cmd}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                <div className="pb-32">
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
                </div>
            </main>

        </div>
    );
}
