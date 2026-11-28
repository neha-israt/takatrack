import React, { useState, useEffect } from 'react';
import { Wallet, WalletId, AllowanceConfig } from '../types/finance';
import { getTodayDateStr, AllowanceMetrics, formatReadableDate } from '../utils/allowanceUtils';
import { HandCoins, CheckCircle2 } from 'lucide-react';
import { formatTaka } from '../utils/formatters';

interface ReceiveAllowanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AllowanceConfig;
  metrics: AllowanceMetrics;
  wallets: Wallet[];
  onConfirmReceipt: (amount: number, walletId: WalletId, date: string, note: string) => void;
}

export const ReceiveAllowanceModal: React.FC<ReceiveAllowanceModalProps> = ({
  isOpen,
  onClose,
  config,
  metrics,
  wallets,
  onConfirmReceipt,
}) => {
  const [amount, setAmount] = useState(() =>
    metrics.amountStillExpected > 0 ? metrics.amountStillExpected.toString() : config.amount.toString()
  );
  const [walletId, setWalletId] = useState<WalletId>('bank');
  const [date, setDate] = useState(getTodayDateStr());
  const [note, setNote] = useState('Pocket allowance received from family');

  // Sync amount default when modal opens or metrics change
  useEffect(() => {
    if (isOpen) {
      if (metrics.amountStillExpected > 0) {
        setAmount(metrics.amountStillExpected.toString());
      } else {
        setAmount(config.amount.toString());
      }
      setDate(getTodayDateStr());
    }
  }, [isOpen, metrics.amountStillExpected, config.amount]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) return;

    onConfirmReceipt(parsedAmount, walletId, date, note.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#059669] flex items-center justify-center">
              <HandCoins className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Log Received Allowance
              </h3>
              <p className="text-xs text-slate-500">
                Record an instalment or full payment for this cycle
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

        {/* Current Cycle Progress Banner */}
        <div className="grid grid-cols-3 gap-2 mt-4 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-left">
          <div>
            <span className="text-[10px] text-slate-500 font-semibold block">
              Planned
            </span>
            <span className="text-xs font-bold text-slate-900 tnum block">
              {formatTaka(config.amount)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-semibold block">
              Received So Far
            </span>
            <span className="text-xs font-bold text-[#059669] tnum block">
              {formatTaka(metrics.totalReceived)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-semibold block">
              Still Expected
            </span>
            <span className="text-xs font-bold text-amber-700 tnum block">
              {formatTaka(metrics.amountStillExpected)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          {/* Amount to receive */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Instalment Amount in Taka (৳)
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
                placeholder="0"
                className="w-full h-12 pl-9 pr-3 text-2xl font-black bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669] tnum"
                required
              />
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              {metrics.amountStillExpected > 0
                ? `Default is ৳${metrics.amountStillExpected.toLocaleString('en-IN')} (remaining expected). Adjust for any instalment.`
                : `Enter any received instalment or bonus allowance.`}
            </span>
          </div>

          {/* Receiving Wallet */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Deposit Into Wallet / Account
            </label>
            <div className="grid grid-cols-2 gap-2">
              {wallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWalletId(w.id)}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-all ${
                    walletId === w.id
                      ? 'border-[#059669] bg-emerald-50/60 ring-2 ring-[#059669]/20 font-bold text-slate-900'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <span className="block font-bold truncate leading-tight">
                    {w.name}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    Balance: {formatTaka(w.balance)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Date Received */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Date Received
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
              required
            />
          </div>

          {/* Note */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Transaction Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Sent from Abba via bank / bKash (1st instalment)"
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            />
          </div>

          {/* Cycle Preservation Notice */}
          <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p>
                An Income transaction is recorded and the selected wallet is credited. Your active cycle (ending {formatReadableDate(config.nextDate)}) and planned budget remain intact.
              </p>
              {date < metrics.cycleStartDate && (
                <p className="text-[11px] font-semibold text-amber-800">
                  Early receipt dated before cycle start ({formatReadableDate(metrics.cycleStartDate)}). It will be counted toward this cycle without pulling in historical expenses.
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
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
              Confirm & Deposit
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
