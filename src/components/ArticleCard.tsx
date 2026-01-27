'use client';

import { useState } from 'react';
import { Play, Square, MessageCircle, X, Send } from 'lucide-react';
import { Article, chatWithArticle } from '@/lib/api';

interface ArticleCardProps {
    article: Article;
}

export default function ArticleCard({ article }: ArticleCardProps) {
    const [isPlaying, setIsPlaying] = useState(false);
    const [showChat, setShowChat] = useState(false);
    const [query, setQuery] = useState('');
    const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
    const [loadingChat, setLoadingChat] = useState(false);

    // Simple TTS - cancel any existing speech before starting
    const handleTTS = () => {
        if (isPlaying) {
            window.speechSynthesis.cancel();
            setIsPlaying(false);
        } else {
            // Cancel any existing speech first to ensure only one plays at a time
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(`${article.title}. ${article.summary}`);
            utterance.onend = () => setIsPlaying(false);
            window.speechSynthesis.speak(utterance);
            setIsPlaying(true);
        }
    };

    const handleChat = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!query.trim()) return;

        const userQ = query;
        setChatHistory((prev) => [...prev, { role: 'user', text: userQ }]);
        setQuery('');
        setLoadingChat(true);

        try {
            const res = await chatWithArticle(article.original_content, userQ);
            setChatHistory((prev) => [...prev, { role: 'assistant', text: res.answer }]);
        } catch (err) {
            setChatHistory((prev) => [...prev, { role: 'assistant', text: 'Error: Could not get response.' }]);
        } finally {
            setLoadingChat(false);
        }
    };

    return (
        <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg hover:shadow-xl transition-shadow duration-300 overflow-hidden border border-zinc-200 dark:border-zinc-800">
            <div className="p-6">
                <div className="flex justify-between items-start gap-4">
                    <a href={article.link} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600 transition-colors">
                        <h3 className="text-xl font-bold mb-2 text-zinc-900 dark:text-zinc-100">{article.title}</h3>
                    </a>
                    <span className="text-xs text-zinc-500 whitespace-nowrap">{new Date(article.published).toLocaleDateString()}</span>
                </div>

                <p className="text-zinc-600 dark:text-zinc-300 mb-4 leading-relaxed">{article.summary}</p>

                <div className="flex items-center gap-3">
                    <button
                        onClick={handleTTS}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${isPlaying
                            ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400'
                            : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400'
                            }`}
                    >
                        {isPlaying ? <Square size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                        {isPlaying ? 'Stop' : 'Listen'}
                    </button>

                    <button
                        onClick={() => setShowChat(!showChat)}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400 transition-colors"
                    >
                        <MessageCircle size={16} />
                        Ask Question
                    </button>
                </div>
            </div>

            {showChat && (
                <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-4">
                    <div className="flex justify-between items-center mb-4">
                        <h4 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Ask about this article</h4>
                        <button onClick={() => setShowChat(false)} className="text-zinc-400 hover:text-zinc-600">
                            <X size={16} />
                        </button>
                    </div>

                    <div className="space-y-3 mb-4 max-h-60 overflow-y-auto">
                        {chatHistory.map((msg, idx) => (
                            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${msg.role === 'user'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700'
                                    }`}>
                                    {msg.text}
                                </div>
                            </div>
                        ))}
                        {loadingChat && (
                            <div className="flex justify-start">
                                <div className="bg-zinc-200 dark:bg-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-500 animate-pulse">Thinking...</div>
                            </div>
                        )}
                    </div>

                    <form onSubmit={handleChat} className="flex gap-2">
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="e.g., What happened?"
                            className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <button
                            type="submit"
                            disabled={loadingChat || !query.trim()}
                            className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Send size={16} />
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}
