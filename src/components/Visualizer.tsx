'use client';

import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
    isActive: boolean;
    color?: string;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isActive, color = '#38bdf8' }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!isActive) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animationId: number;
        const bars = 20;

        const render = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = color;

            for (let i = 0; i < bars; i++) {
                const height = isActive ? Math.random() * canvas.height : 2;
                const x = (canvas.width / bars) * i;
                const width = (canvas.width / bars) - 2;
                ctx.fillRect(x, canvas.height - height, width, height);
            }
            animationId = requestAnimationFrame(render);
        };

        render();
        return () => cancelAnimationFrame(animationId);
    }, [isActive, color]);

    return (
        <canvas
            ref={canvasRef}
            width={120}
            height={30}
            className="opacity-80"
        />
    );
};
