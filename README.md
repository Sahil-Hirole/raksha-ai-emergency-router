# RakshaAI: Intelligent Emergency Response

A phone-first AI prototype that helps people reach the right hospital faster in a medical emergency.

> **Prototype notice:** All hospital data is simulated. AI output is assistance only, not a diagnosis. In a real emergency, call 112.

## Problem
People lose critical minutes in emergencies because they don't know which nearby hospital has capacity and the right specialty, ambulances and hospitals work in silos, and many users can't describe an emergency clearly, especially in regional languages.

## Features
- Voice and text emergency reporting in English, Hindi, Kannada and Telugu
- AI triage with severity, likely category and a structured medical summary (Gemini API)
- Hospital ranking by distance, specialty match and bed availability
- Map route to the recommended hospital (Leaflet + OpenStreetMap)
- Family alert via prefilled WhatsApp/SMS with location and ETA
- Curated first-aid guidance while help arrives
- Hospital dashboard that receives pre-alerts with summary and suggested equipment
- Phone-to-laptop workflow with iQOO Office Kit

## Tech Stack
React, Gemini API, Web Speech API, Geolocation API, Leaflet, OpenStreetMap

## Getting Started
1. Clone the repo
2. `npm install`
3. Add your Gemini API key to a `.env` file: `GEMINI_API_KEY=your_key_here`
4. `npm run dev`

## Deploy
Deploy the Express + Vite app on Render, Cloud Run, or any Node host:
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Required Environment Variables:**
  - `GEMINI_API_KEY` — your Google Gemini API key (server-side only)
  - `NODE_ENV=production`

> **Note on alert sync:** Pre-alerts streamed via SSE on the Express server are stored in memory on a single server instance and are lost on restart.

## Demo
(Add demo video link and screenshots here)

## Future Scope
Hospital load prediction, smartwatch-triggered alerts, ambulance IoT, real hospital API integration, government analytics heatmaps

## Team
(Add names)

## Disclaimer
Simulated data, prototype only. Not a medical device.
