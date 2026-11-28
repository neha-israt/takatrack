import React, { useState } from 'react';
import { Wallet } from '../types/finance';
import { formatTaka } from '../utils/formatters';

interface EditBalanceModalProps {
  wallet: Wallet | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveBalance: (walletId: string, newBalance: number) => void;
}

export const EditBalanceModal: React.FC<EditBalanceModalProps> = ({
  wallet,
  isOpen,
  onClose,
  onSaveBalance,
}) => {
  const [balance, setBalance] = useState(wallet ? wallet.balance.toString() : '');

  if (!isOpen || !wallet) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(balance);
    if (isNaN(val)) return;
    onSaveBalance(wallet.id, Math.max(0, val));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 className="text-base font-bold text-slate-900">
            Adjust {wallet.name} Balance
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-lg p-1"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">
              Current Registered Balance: {formatTaka(wallet.balance)}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                ৳
              </span>
              <input
                type="number"
                step="any"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                placeholder="0"
                className="w-full h-11 pl-8 pr-3 text-lg font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669] tnum"
                required
              />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857]"
            >
              Update Balance
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
