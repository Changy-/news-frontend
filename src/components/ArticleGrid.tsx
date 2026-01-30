import React, { memo } from 'react';
import { Article } from '@/lib/api';

interface ArticleGridProps {
    articles: Article[];
    loading: boolean;
    activeStoryId: string | null;
    isSpeaking: boolean;
    onPlayStory: (article: Article, index: number) => void;
}

const ArticleGrid = memo(({ articles, loading, activeStoryId, isSpeaking, onPlayStory }: ArticleGridProps) => {
    if (loading) {
        return (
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
        );
    }

    return (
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
                        onClick={() => onPlayStory(item, index)}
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
    );
});

ArticleGrid.displayName = 'ArticleGrid';

export default ArticleGrid;
