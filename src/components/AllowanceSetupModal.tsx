import React, { useState } from 'react';
import { AllowanceConfig, AllowanceFrequency } from '../types/finance';
import { Settings2, Calendar, Banknote } from 'lucide-react';

interface AllowanceSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AllowanceConfig;
  onSaveConfig: (updated: AllowanceConfig) => void;
}

export const AllowanceSetupModal: React.FC<AllowanceSetupModalProps> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
}) => {
  const [amount, setAmount] = useState(config.amount.toString());
  const [frequency, setFrequency] = useState<AllowanceFrequency>(config.frequency);
  const [nextDate, setNextDate] = useState(config.nextDate);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0 || !nextDate) return;

    const preferredDay = parseInt(nextDate.split('-')[2], 10);

    onSaveConfig({
      ...config,
      amount: parsedAmount,
      frequency,
      nextDate,
      preferredDay,
      cycleStartDate: nextDate !== config.nextDate ? undefined : config.cycleStartDate,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#059669] flex items-center justify-center">
              <Settings2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Configure Allowance Cycle
              </h3>
              <p className="text-xs text-slate-500">
                Set how much family pocket money you plan around
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 text-lg rounded-lg"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          {/* Allowance Amount */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Planned Allowance Amount (BDT)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-black text-slate-400">
                ৳
              </span>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="8000"
                className="w-full h-12 pl-9 pr-3 text-xl font-black bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669] tnum"
                required
              />
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Budgeting benchmark used to estimate your daily spending pace.
            </span>
          </div>

          {/* Frequency Toggle */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">
              Cycle Frequency
            </label>
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setFrequency('weekly')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  frequency === 'weekly'
                    ? 'bg-white text-[#059669] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Weekly Allowance
              </button>
              <button
                type="button"
                onClick={() => setFrequency('monthly')}
                className={`py-2 text-xs font-bold rounded-lg transition-all ${
                  frequency === 'monthly'
                    ? 'bg-white text-[#059669] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly Allowance
              </button>
            </div>
          </div>

          {/* Next Expected Allowance Date */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Next Expected Allowance Date
            </label>
            <div className="relative">
              <input
                type="date"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                className="w-full h-11 px-3 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                required
              />
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              When you anticipate your next allowance will arrive.
            </span>
          </div>

          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857] shadow-sm shadow-[#059669]/25 transition-all"
            >
              Save Schedule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
