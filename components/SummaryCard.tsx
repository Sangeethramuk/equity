
import React from 'react';
import { StockSummary } from '../types';

interface SummaryCardProps {
  summary: StockSummary;
  onUpdatePrice: (name: string, price: number) => void;
}

const SummaryCard: React.FC<SummaryCardProps> = ({ summary, onUpdatePrice }) => {
  const gainValue = (summary.currentPrice - summary.weightedAvgPrice) * summary.totalQuantity;
  const gainPercent = ((summary.currentPrice - summary.weightedAvgPrice) / summary.weightedAvgPrice) * 100;
  const isProfit = summary.currentPrice >= summary.weightedAvgPrice;

  // Get the latest non-empty note from purchases
  const latestNote = summary.purchases
    .slice()
    .sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime())
    .find(p => p.note)?.note;

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-indigo-200 transition-all group">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h4 className="text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">{summary.name}</h4>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            {summary.totalQuantity.toLocaleString()} shares held
          </p>
        </div>
        <div className="flex flex-col items-end">
          <div className="flex gap-1 items-center">
            <div className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isProfit ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
              ABS: {isProfit ? '+' : ''}{gainPercent.toFixed(2)}%
            </div>
            <div className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${summary.xirr >= 0 ? 'bg-indigo-50 text-indigo-700' : 'bg-orange-50 text-orange-700'}`}>
              XIRR: {summary.xirr.toFixed(2)}%
            </div>
          </div>
          <p className={`text-sm font-bold mt-1 ${isProfit ? 'text-emerald-600' : 'text-rose-600'}`}>
            {isProfit ? '+' : ''}₹{gainValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
          <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Avg Buy Price</p>
          <p className="text-md font-bold text-slate-700">₹{summary.weightedAvgPrice.toFixed(2)}</p>
        </div>
        <div className="bg-indigo-50/30 p-3 rounded-xl border border-indigo-100/50">
          <p className="text-[9px] font-bold text-indigo-400 uppercase mb-1">Current Price</p>
          <div className="flex items-center">
            <span className="text-indigo-400 mr-1 text-sm">₹</span>
            <input 
              type="number"
              step="0.01"
              className="w-full bg-transparent text-md font-bold text-indigo-700 outline-none border-b border-indigo-200 focus:border-indigo-500"
              value={summary.currentPrice || ''}
              onChange={(e) => onUpdatePrice(summary.name, parseFloat(e.target.value) || 0)}
              placeholder="Set price..."
            />
          </div>
        </div>
      </div>

      {latestNote && (
        <div className="mb-4 p-2 bg-slate-50 rounded-lg border border-slate-100 italic text-[11px] text-slate-500">
          <span className="font-bold uppercase text-[9px] block text-slate-400 not-italic">Latest Note</span>
          "{latestNote}"
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 py-2 border-t border-slate-100">
        <div className="text-center">
          <p className="text-[8px] font-bold text-slate-400 uppercase">Avg P/E</p>
          <p className="text-xs font-bold text-slate-600">{summary.avgPe.toFixed(1)}</p>
        </div>
        <div className="text-center">
          <p className="text-[8px] font-bold text-slate-400 uppercase">Avg P/B</p>
          <p className="text-xs font-bold text-slate-600">{summary.avgPb.toFixed(1)}</p>
        </div>
        <div className="text-center">
          <p className="text-[8px] font-bold text-slate-400 uppercase">Avg EPS</p>
          <p className="text-xs font-bold text-slate-600">{summary.avgEps.toFixed(2)}</p>
        </div>
      </div>
    </div>
  );
};

export default SummaryCard;
