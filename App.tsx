
import React, { useState, useMemo, useEffect } from 'react';
import StockForm from './components/StockForm.tsx';
import SummaryCard from './components/SummaryCard.tsx';
import { StockPurchase, StockSummary, AIAnalysis } from './types.ts';
import { getPortfolioAnalysis } from './services/geminiService.ts';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { calculateXIRR } from './utils/finance.ts';

const App: React.FC = () => {
  const [purchases, setPurchases] = useState<StockPurchase[]>(() => {
    const saved = localStorage.getItem('equity_purchases_v2');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [currentPrices, setCurrentPrices] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('equity_prices');
    return saved ? JSON.parse(saved) : {};
  });

  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    localStorage.setItem('equity_purchases_v2', JSON.stringify(purchases));
  }, [purchases]);

  useEffect(() => {
    localStorage.setItem('equity_prices', JSON.stringify(currentPrices));
  }, [currentPrices]);

  useEffect(() => {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    });
  }, []);

  const addPurchase = (purchase: StockPurchase) => {
    setPurchases(prev => [...prev, purchase]);
    if (!currentPrices[purchase.name]) {
      setCurrentPrices(prev => ({ ...prev, [purchase.name]: purchase.price }));
    }
  };

  const removePurchase = (id: string) => {
    if (confirm('Delete this transaction record?')) {
      setPurchases(prev => prev.filter(p => p.id !== id));
    }
  };

  const updateCurrentPrice = (name: string, price: number) => {
    setCurrentPrices(prev => ({ ...prev, [name]: price }));
  };

  const exportData = () => {
    const data = JSON.stringify({ purchases, currentPrices }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equity_insight_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') setDeferredPrompt(null);
    } else {
      setShowHelp(true);
    }
  };

  const summaries = useMemo(() => {
    const groups: Record<string, StockPurchase[]> = {};
    purchases.forEach(p => {
      const name = p.name.trim().toUpperCase();
      if (!groups[name]) groups[name] = [];
      groups[name].push(p);
    });

    return Object.entries(groups).map(([name, items]) => {
      const count = items.length;
      const totalQuantity = items.reduce((sum, p) => sum + p.quantity, 0);
      const totalInvested = items.reduce((sum, p) => sum + (p.price * p.quantity), 0);
      const weightedAvgPrice = totalInvested / totalQuantity;
      
      const avgPe = items.reduce((sum, p) => sum + p.pe, 0) / count;
      const avgPb = items.reduce((sum, p) => sum + p.pb, 0) / count;
      const avgEps = items.reduce((sum, p) => sum + p.eps, 0) / count;
      
      const currentPrice = currentPrices[name] || 0;

      const flows = items.map(p => ({
        amount: -(p.price * p.quantity),
        date: new Date(p.purchaseDate)
      }));
      flows.push({
        amount: currentPrice * totalQuantity,
        date: new Date()
      });
      flows.sort((a, b) => a.date.getTime() - b.date.getTime());
      
      const xirr = calculateXIRR(flows);

      return { 
        name, 
        avgPe, 
        avgPb, 
        avgEps, 
        weightedAvgPrice, 
        totalQuantity, 
        totalInvested,
        currentPrice,
        count, 
        purchases: items,
        xirr
      };
    }).sort((a, b) => b.totalInvested - a.totalInvested);
  }, [purchases, currentPrices]);

  const existingTickers = useMemo(() => {
    return Array.from(new Set(purchases.map(p => p.name.toUpperCase())));
  }, [purchases]);

  const portfolioStats = useMemo(() => {
    const totalInvested = summaries.reduce((sum, s) => sum + s.totalInvested, 0);
    const totalCurrentValue = summaries.reduce((sum, s) => sum + (s.currentPrice * s.totalQuantity), 0);
    const totalGain = totalCurrentValue - totalInvested;
    const totalGainPercent = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

    const allFlows = purchases.map(p => ({
      amount: -(p.price * p.quantity),
      date: new Date(p.purchaseDate)
    }));
    summaries.forEach(s => {
      allFlows.push({
        amount: s.currentPrice * s.totalQuantity,
        date: new Date()
      });
    });
    allFlows.sort((a, b) => a.date.getTime() - b.date.getTime());
    
    const portfolioXirr = calculateXIRR(allFlows);

    return { totalInvested, totalCurrentValue, totalGain, totalGainPercent, portfolioXirr };
  }, [summaries, purchases]);

  const handleAIAnalysis = async () => {
    if (summaries.length === 0) return;
    setIsAnalyzing(true);
    const result = await getPortfolioAnalysis(summaries);
    setAiAnalysis(result);
    setIsAnalyzing(false);
  };

  const chartData = useMemo(() => {
    return purchases
      .sort((a, b) => new Date(a.purchaseDate).getTime() - new Date(b.purchaseDate).getTime())
      .map(p => ({
        date: p.purchaseDate,
        Price: p.price,
        EPS: p.eps,
        ticker: p.name
      }));
  }, [purchases]);

  return (
    <div className="min-h-screen bg-[#fcfcfd] text-slate-900 pb-20 selection:bg-indigo-100">
      <nav className="bg-white border-b border-slate-200 px-4 py-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2 rounded-xl shadow-lg shadow-indigo-100">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" viewBox="0 0 20 20" fill="currentColor">
                <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
              </svg>
            </div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight italic hidden sm:block">EQUITY<span className="text-indigo-600">INSIGHT</span></h1>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={exportData}
              title="Backup Data"
              className="p-2 text-slate-500 hover:bg-slate-50 rounded-full transition-all"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </button>
            <button 
              onClick={handleInstall}
              className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-bold rounded-full hover:bg-slate-50 transition-all flex items-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
              INSTALL APP
            </button>
            <button 
              onClick={handleAIAnalysis}
              disabled={isAnalyzing || summaries.length === 0}
              className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-full hover:bg-slate-800 disabled:bg-slate-200 transition-all flex items-center gap-2 shadow-md shadow-slate-200"
            >
              {isAnalyzing ? <span className="animate-pulse">Analyzing...</span> : "AI INSIGHT"}
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        {/* Help Modal */}
        {showHelp && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-[2rem] p-8 max-w-md w-full shadow-2xl animate-in fade-in zoom-in duration-200">
              <h2 className="text-2xl font-black text-slate-900 mb-4">How to use as an App</h2>
              <div className="space-y-4 text-slate-600">
                <div className="flex gap-4">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold flex-shrink-0">1</div>
                  <p>Open this URL in <b>Google Chrome</b> on your Android phone.</p>
                </div>
                <div className="flex gap-4">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold flex-shrink-0">2</div>
                  <p>Tap the <b>three dots (⋮)</b> in the top-right corner of Chrome.</p>
                </div>
                <div className="flex gap-4">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold flex-shrink-0">3</div>
                  <p>Select <b>"Add to Home Screen"</b> or "Install App".</p>
                </div>
                <div className="mt-6 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Advanced APK</p>
                  <p className="text-sm">To generate a real <b>.apk</b> file, visit <a href="https://www.pwabuilder.com" target="_blank" className="text-indigo-600 font-bold underline">PWABuilder.com</a> and enter this app's URL.</p>
                </div>
              </div>
              <button 
                onClick={() => setShowHelp(false)}
                className="w-full mt-8 py-4 bg-slate-900 text-white font-bold rounded-2xl"
              >
                Got it!
              </button>
            </div>
          </div>
        )}

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m.599-2.101a2.148 2.148 0 01-.599.101c-1.11 0-2.08-.402-2.599-1M12 16V15" />
              </svg>
            </div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Portfolio Value</p>
            <p className="text-3xl font-black text-slate-900">₹{portfolioStats.totalCurrentValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
            <p className="text-xs mt-2 text-slate-500">Invested: ₹{portfolioStats.totalInvested.toLocaleString()}</p>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Performance</p>
            <div className="flex items-baseline gap-2">
              <p className={`text-3xl font-black ${portfolioStats.totalGain >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {portfolioStats.totalGain >= 0 ? '+' : ''}{portfolioStats.totalGainPercent.toFixed(2)}%
              </p>
            </div>
            <p className="text-xs mt-2 font-medium text-slate-500 italic">
              Abs Gain: {portfolioStats.totalGain >= 0 ? '+' : ''}₹{portfolioStats.totalGain.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </p>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Portfolio XIRR</p>
            <p className={`text-3xl font-black ${portfolioStats.portfolioXirr >= 0 ? 'text-indigo-600' : 'text-orange-600'}`}>
              {portfolioStats.portfolioXirr.toFixed(2)}%
            </p>
            <p className="text-xs mt-2 text-slate-500">Time-Weighted Return</p>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Asset Allocation</p>
            <p className="text-3xl font-black text-slate-900">{summaries.length}</p>
            <p className="text-xs mt-2 text-slate-500">Unique Symbols</p>
          </div>
        </section>

        {aiAnalysis && (
          <div className="bg-slate-900 text-white p-8 rounded-[2rem] shadow-2xl relative">
            <button onClick={() => setAiAnalysis(null)} className="absolute top-6 right-6 text-slate-500 hover:text-white">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/20 text-indigo-400 rounded-full text-[10px] font-bold uppercase tracking-widest mb-4">
                Gemini Intelligence Report
              </div>
              <h2 className="text-2xl font-bold mb-4 leading-tight">{aiAnalysis.summary}</h2>
              <div className="p-4 bg-white/5 rounded-2xl border border-white/10 flex gap-3">
                <span className="text-indigo-400 font-black text-2xl leading-none">“</span>
                <p className="text-indigo-100 italic font-medium">{aiAnalysis.advice}</p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          <div className="xl:col-span-8 space-y-8">
            <StockForm onAdd={addPurchase} existingTickers={existingTickers} />
            
            <div className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-xl font-bold text-slate-900">Portfolio History</h3>
                <div className="flex gap-4">
                   <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 bg-indigo-500 rounded-full"></div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase">Buy Price</span>
                   </div>
                </div>
              </div>
              <div className="h-[400px]">
                {chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.1}/>
                          <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="date" fontSize={10} tickMargin={10} hide />
                      <YAxis fontSize={10} axisLine={false} tickLine={false} />
                      <Tooltip 
                        contentStyle={{ borderRadius: '24px', border: 'none', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.1)' }}
                        labelClassName="font-bold text-slate-800"
                        formatter={(value: number) => [`₹${value.toLocaleString()}`, 'Price']}
                      />
                      <Area type="monotone" dataKey="Price" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#colorPrice)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-400 italic">
                    Log more purchases to generate trends
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden">
               <div className="px-8 py-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                 <h3 className="font-bold text-slate-800 uppercase tracking-widest text-[11px]">Audit Trail</h3>
                 <span className="text-[10px] font-medium text-slate-400">{purchases.length} total entries</span>
               </div>
               <div className="overflow-x-auto">
                 <table className="w-full">
                    <thead className="bg-slate-50/80 text-slate-400 text-[10px] font-black uppercase tracking-widest">
                      <tr>
                        <th className="px-8 py-4 text-left">Asset</th>
                        <th className="px-8 py-4 text-left">Units</th>
                        <th className="px-8 py-4 text-left">Entry Price</th>
                        <th className="px-8 py-4 text-left">Valuation</th>
                        <th className="px-8 py-4 text-left">Note</th>
                        <th className="px-8 py-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {purchases.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-8 py-5">
                             <p className="font-bold text-slate-900">{p.name}</p>
                             <p className="text-[10px] text-slate-400">{p.purchaseDate}</p>
                          </td>
                          <td className="px-8 py-5 text-sm font-medium text-slate-600">
                            {p.quantity.toLocaleString()}
                          </td>
                          <td className="px-8 py-5">
                            <span className="font-bold text-slate-800">₹{p.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                          </td>
                          <td className="px-8 py-5">
                            <div className="flex flex-col">
                               <span className="text-sm font-bold text-indigo-600">{p.pe.toFixed(2)}x</span>
                               <span className="text-[9px] text-slate-400 font-bold uppercase">EPS: {p.eps.toFixed(2)}</span>
                            </div>
                          </td>
                          <td className="px-8 py-5">
                            <p className="text-xs text-slate-500 max-w-[150px] truncate" title={p.note}>
                              {p.note || '-'}
                            </p>
                          </td>
                          <td className="px-8 py-5 text-right">
                             <button onClick={() => removePurchase(p.id)} className="text-slate-300 hover:text-rose-500 transition-colors p-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                             </button>
                          </td>
                        </tr>
                      )).reverse()}
                    </tbody>
                 </table>
               </div>
            </div>
          </div>

          <aside className="xl:col-span-4 space-y-6 lg:sticky lg:top-28">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4 px-2">
              <div className="w-1.5 h-6 bg-indigo-500 rounded-full"></div>
              Asset Summaries
            </h2>
            <div className="space-y-4 max-h-[calc(100vh-250px)] overflow-y-auto pr-2 scrollbar-hide">
               {summaries.length === 0 ? (
                 <div className="p-12 border-2 border-dashed border-slate-200 rounded-[2rem] text-center text-slate-400 italic">
                    Log your first purchase to begin.
                 </div>
               ) : (
                 summaries.map(s => (
                   <SummaryCard 
                    key={s.name} 
                    summary={s} 
                    onUpdatePrice={updateCurrentPrice}
                  />
                 ))
               )}
            </div>
          </aside>
        </div>
      </main>

      <footer className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-slate-100 p-4 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest z-50">
        Standalone Web App &bull; Local Storage Vault Active &bull; v4.0 (PWA)
      </footer>
    </div>
  );
};

export default App;
