const IS_PROD = process.env.NODE_ENV === 'production';
export const API_URL = IS_PROD
    ? 'https://news-backend-997996759702.us-west1.run.app/api'
    : 'http://localhost:8000/api';

export interface Article {
    title: string;
    link: string;
    published: string;
    summary: string;
    original_content: string;
}

export async function fetchNews(): Promise<Article[]> {
    const res = await fetch(`${API_URL}/news`);
    if (!res.ok) throw new Error('Failed to fetch news');
    return res.json();
}

export async function chatWithArticle(content: string, query: string): Promise<{ answer: string }> {
    const res = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, query }),
    });
    if (!res.ok) throw new Error('Failed to chat');
    return res.json();
}
