
import { GoogleGenAI, Type } from "@google/genai";
import { StockSummary } from "../types.ts";

export const getPortfolioAnalysis = async (summaries: StockSummary[]): Promise<{ summary: string; advice: string }> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const portfolioData = summaries.map(s => {
    const gain = ((s.currentPrice - s.weightedAvgPrice) / s.weightedAvgPrice) * 100;
    return {
      ticker: s.name,
      avgPe: s.avgPe.toFixed(2),
      avgPb: s.avgPb.toFixed(2),
      weightedAvgBuyPrice: s.weightedAvgPrice.toFixed(2),
      currentPrice: s.currentPrice.toFixed(2),
      totalGainPercent: gain.toFixed(2) + "%",
      sharesHeld: s.totalQuantity
    };
  });

  const prompt = `Analyze this stock purchase portfolio performance and valuation: ${JSON.stringify(portfolioData)}. 
  The user has tracked these metrics at the time of purchase and current market prices. 
  Provide a professional summary of the portfolio's valuation versus performance. 
  Is the user buying at good valuations? Provide one key piece of strategic advice.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: "A summary of the current portfolio metrics and performance" },
            advice: { type: Type.STRING, description: "Actionable strategy advice" }
          },
          required: ["summary", "advice"]
        }
      }
    });

    const result = JSON.parse(response.text || '{"summary": "No analysis available.", "advice": "Please add more stocks."}');
    return result;
  } catch (error) {
    console.error("AI Analysis failed:", error);
    return {
      summary: "Unable to generate analysis at this time.",
      advice: "Try again after adding more data points."
    };
  }
};
