# AI News Assistant

A smart, personalized news experience with AI-powered interactions.

## 🚀 What is this product?

This product provides a **customized news feed** coupled with an **AI-based speech interactive/follow-up assistant**. Users can get summaries of the latest news and engage in voice-interactive conversations to dive deeper into stories.

![Customized News Feed](public/images/news_feed.png)
*Customized News Feed Interface*

![AI Real-time Speech Assistant](public/images/ai_assistant.png)
*AI Real-time Speech Assistant*

## 🚗 Why I Built This

I have a **1.5-hour commute** driving each way, 5 days a week. During this time, I can't safely read news from my phone, but listening and talking is easy.

I wanted a way to not just hear the news, but to **ask questions and follow up** on specific content. This app was born from that need: it listens to my questions, finds the answers, and speaks them out, making my commute both safe and productive.

## 📱 Current Status

The current **MVP** is a **web-based application**, which you can access here:
🔗 **[Live Demo](https://news-frontend-997996759702.us-west1.run.app/)**

> [!NOTE]
> We are actively working on an **iOS app**, which will be available in the next stage of development.

## 🔮 Future Plan

1. **Stage 1 - iOS App + Improved AI Interactions**: Bringing the AI News Assistant to mobile devices with enhanced conversational depth and responsiveness.
2. **Stage 2 - Support Customized News Feed**: Ability to add and manage your own news sources and customized URLs.
3. **Stage 3 - Enhanced Task Management**: Integrated todos and action items derived from news articles.

---

## 🏁 Getting Started

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

### Prerequisites

- Node.js 18+
- npm / yarn / pnpm / bun

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

### Running the Development Server

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `src/app/page.tsx`. The page auto-updates as you edit the file.

---

## 🛠 Configuration & Environment

The application automatically switches between local and production environments based on how it's started.

### Environment Modes

- **Development Mode**: Run `npm run dev`.
  - Sets `process.env.NODE_ENV` to `development`.
  - The `API_URL` points to your local backend at `http://localhost:8000/api`.
- **Production Mode**: Run `npm run build` followed by `npm run start` (or via Docker).
  - Sets `process.env.NODE_ENV` to `production`.
  - The `API_URL` points to the Cloud Run production backend.

This logic is managed in `src/lib/api.ts`.
